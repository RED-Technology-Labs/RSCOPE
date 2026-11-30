use super::{err, Result};
use reqwest::Client;
use reqwest::Url;
use serde_json::{json, Value};
use std::time::{Duration, Instant};
use std::{
    net::{IpAddr, SocketAddr},
    sync::LazyLock,
};
use tokio::sync::Semaphore;
use x509_parser::prelude::*;

pub const STAGES: &[&str] = &[
    "DNS",
    "Registration",
    "Mail",
    "Certificates",
    "Hosting",
    "Web",
];
static REQUESTS: LazyLock<Semaphore> = LazyLock::new(|| Semaphore::new(8));

async fn get(client: &Client, url: &str, query: &[(&str, &str)]) -> Result<Value> {
    let _permit = REQUESTS.acquire().await.map_err(err)?;
    let mut response = client
        .get(url)
        .query(query)
        .send()
        .await
        .map_err(err)?
        .error_for_status()
        .map_err(err)?;
    let mut body = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(err)? {
        if body.len() + chunk.len() > 4_000_000 {
            return Err("Source response exceeded the collection limit.".into());
        }
        body.extend_from_slice(&chunk);
    }
    serde_json::from_slice(&body).map_err(err)
}
const RESOLVERS: &[(&str, &str)] = &[
    ("Google Public DNS", "https://dns.google/resolve"),
    ("Cloudflare DNS", "https://cloudflare-dns.com/dns-query"),
];

async fn dns(client: &Client, resolver: (&str, &str), name: &str, kind: &str) -> Result<Value> {
    let started = Instant::now();
    let _permit = REQUESTS.acquire().await.map_err(err)?;
    let mut response = client
        .get(resolver.1)
        .header("accept", "application/dns-json")
        .query(&[("name", name), ("type", kind)])
        .send()
        .await
        .map_err(err)?
        .error_for_status()
        .map_err(err)?;
    let mut body = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(err)? {
        if body.len() + chunk.len() > 256_000 {
            return Err("DNS response exceeded the collection limit.".into());
        }
        body.extend_from_slice(&chunk);
    }
    let data: Value = serde_json::from_slice(&body).map_err(err)?;
    Ok(
        json!({"source":resolver.0,"method":"DNS over HTTPS","name":name,"type":kind,"elapsed_ms":started.elapsed().as_millis(),"at":chrono::Utc::now().to_rfc3339(),
        "rcode":data["Status"],"authenticated":data["AD"],"answers":data["Answer"].as_array().cloned().unwrap_or_default()}),
    )
}

async fn queries(
    client: &Client,
    items: Vec<((&'static str, &'static str), String, &'static str)>,
) -> Vec<Value> {
    let mut tasks = tokio::task::JoinSet::new();
    for (resolver, name, kind) in items {
        let client = client.clone();
        tasks.spawn(async move {
            dns(&client, resolver, &name, kind).await.unwrap_or_else(
                |message| json!({"source":resolver.0,"name":name,"type":kind,"message":message}),
            )
        });
    }
    let mut result = Vec::new();
    while let Some(Ok(row)) = tasks.join_next().await {
        result.push(row);
    }
    result.sort_by_key(|row| format!("{}{}{}", row["name"], row["type"], row["source"]));
    result
}

fn public(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(ip) => {
            let [a, b, c, _] = ip.octets();
            a > 0
                && a < 224
                && a != 10
                && a != 127
                && !(a == 100 && (64..128).contains(&b))
                && !(a == 169 && b == 254)
                && !(a == 172 && (16..32).contains(&b))
                && !(a == 192 && [0, 168].contains(&b))
                && !(a == 192 && b == 88 && c == 99)
                && !(a == 198 && [18, 19, 51].contains(&b))
                && !(a == 203 && b == 0 && c == 113)
        }
        IpAddr::V6(ip) => {
            let s = ip.segments();
            (s[0] & 0xe000) == 0x2000
                && s[0] != 0x2002
                && !(s[0] == 0x2001 && (s[1] < 0x200 || s[1] == 0xdb8))
                && s[0] != 0x3fff
        }
    }
}

async fn addresses(client: &Client, name: &str) -> Result<Vec<IpAddr>> {
    let (a, aaaa) = tokio::join!(
        dns(client, RESOLVERS[0], name, "A"),
        dns(client, RESOLVERS[0], name, "AAAA")
    );
    let mut ips = Vec::new();
    for row in [a, aaaa].into_iter().flatten() {
        for answer in row["answers"].as_array().into_iter().flatten() {
            if let Some(ip) = answer["data"]
                .as_str()
                .and_then(|s| s.parse().ok())
                .filter(|ip| public(*ip))
            {
                if !ips.contains(&ip) {
                    ips.push(ip);
                }
            }
        }
    }
    if ips.is_empty() {
        return Err("No public address was returned by Google Public DNS.".into());
    }
    ips.truncate(6);
    Ok(ips)
}

pub async fn geo(client: &Client, ip: &str) -> Result<Value> {
    let url = format!("https://ipwho.is/{ip}");
    let value = get(client, &url, &[]).await?;
    if value["success"] != true {
        return Err(value["message"]
            .as_str()
            .unwrap_or("GeoIP unavailable")
            .into());
    }
    Ok(
        json!({"source":"ipwho.is","method":"Approximate public-IP geolocation","at":chrono::Utc::now().to_rfc3339(),"record":value}),
    )
}

fn ptr(ip: IpAddr) -> String {
    match ip {
        IpAddr::V4(ip) => {
            ip.octets()
                .iter()
                .rev()
                .map(u8::to_string)
                .collect::<Vec<_>>()
                .join(".")
                + ".in-addr.arpa"
        }
        IpAddr::V6(ip) => {
            format!("{:032x}", u128::from(ip))
                .chars()
                .rev()
                .map(|x| x.to_string())
                .collect::<Vec<_>>()
                .join(".")
                + ".ip6.arpa"
        }
    }
}
fn outcome(result: Result<Value>) -> Value {
    result.unwrap_or_else(|message| json!({"message":message}))
}

async fn hosting(client: &Client, name: &str) -> Result<Value> {
    let mut tasks = tokio::task::JoinSet::new();
    for ip in addresses(client, name).await? {
        let client = client.clone();
        tasks.spawn(async move {
            let address = ip.to_string();
            let reverse = ptr(ip);
            let query = [("resource",address.as_str())];
            let (location, reverse, routing) = tokio::join!(geo(&client,&address),
                dns(&client,RESOLVERS[0],&reverse,"PTR"),
                get(&client,"https://stat.ripe.net/data/network-info/data.json",&query));
            json!({"ip":address,"geo":outcome(location),"reverse":outcome(reverse),"routing":{"source":"RIPEstat","response":outcome(routing)}})
        });
    }
    let mut records = Vec::new();
    while let Some(Ok(row)) = tasks.join_next().await {
        records.push(row);
    }
    records.sort_by_key(|row| row["ip"].as_str().unwrap_or_default().to_owned());
    Ok(json!({"source":"Google Public DNS","records":records,"limit":6}))
}

async fn rdap(client: &Client, name: &str) -> Result<Value> {
    let bootstrap = get(client, "https://data.iana.org/rdap/dns.json", &[]).await?;
    let tld = name.rsplit('.').next().unwrap_or("");
    let service = bootstrap["services"]
        .as_array()
        .into_iter()
        .flatten()
        .find(|s| s[0].as_array().is_some_and(|a| a.iter().any(|x| x == tld)));
    let endpoint = service
        .and_then(|s| s[1].as_array())
        .into_iter()
        .flatten()
        .filter_map(Value::as_str)
        .find(|s| s.starts_with("https://"))
        .ok_or("No HTTPS RDAP service in the IANA bootstrap.")?;
    let labels: Vec<_> = name.split('.').collect();
    let mut last = String::new();
    for offset in 0..labels.len().saturating_sub(1).min(5) {
        let candidate = labels[offset..].join(".");
        let url = format!("{}/domain/{candidate}", endpoint.trim_end_matches('/'));
        match get(client, &url, &[]).await {
            Ok(value) => {
                return Ok(json!({"source":url,"queried_domain":candidate,"record":value}))
            }
            Err(message) if message.contains("404") => last = message,
            Err(message) => return Err(message),
        }
    }
    Err(last)
}

fn certificate(der: &[u8]) -> Option<Value> {
    let (_, cert) = parse_x509_certificate(der).ok()?;
    let san: Vec<_> = cert
        .subject_alternative_name()
        .ok()
        .flatten()
        .into_iter()
        .flat_map(|s| s.value.general_names.iter().map(ToString::to_string))
        .collect();
    let key = cert.public_key();
    Some(
        json!({"subject":cert.subject().to_string(),"issuer":cert.issuer().to_string(),
        "serial":cert.raw_serial_as_string(),"valid_from":cert.validity().not_before.to_rfc2822().ok(),
        "valid_until":cert.validity().not_after.to_rfc2822().ok(),"san":san,
        "key_algorithm_oid":key.algorithm.algorithm.to_id_string(),
        "key_bits":key.parsed().ok().map(|k| k.key_size()),
        "signature_algorithm_oid":cert.signature_algorithm.algorithm.to_id_string()}),
    )
}

fn resources(html: &str, base: &Url) -> Vec<Value> {
    let doc = dom_query::Document::from(html);
    let mut output = Vec::new();
    let mut seen = std::collections::HashSet::new();
    for (selector, attribute, kind) in [
        ("link[rel~=canonical][href]", "href", "canonical"),
        ("link[rel~=icon][href]", "href", "favicon"),
        ("link[rel~=stylesheet][href]", "href", "stylesheet"),
        ("script[src]", "src", "script"),
        ("img[src]", "src", "image"),
        ("a[href]", "href", "link"),
    ] {
        for node in doc.select(selector).nodes().iter().take(32) {
            let Some(mut target) = node.attr(attribute).and_then(|raw| base.join(&raw).ok()) else {
                continue;
            };
            if !matches!(target.scheme(), "https" | "http")
                || !target.username().is_empty()
                || target.password().is_some()
            {
                continue;
            }
            target.set_fragment(None);
            target.set_query(None);
            if seen.insert((kind, target.to_string())) {
                output.push(json!({"type":kind,"url":target.as_str(),"same_origin":target.origin()==base.origin(),
                    "source":base.as_str(),"method":"Referenced by sampled HTML"}));
            }
        }
    }
    output
}

async fn request(client: &Client, name: &str, initial: Url) -> Result<Value> {
    let mut url = initial;
    let mut chain = Vec::new();
    for _ in 0..6 {
        let started = Instant::now();
        let mut response = client.get(url.clone()).send().await.map_err(err)?;
        let mut headers = std::collections::BTreeMap::<String, Vec<String>>::new();
        for (key, value) in response.headers() {
            if key == "set-cookie" {
                let name = value
                    .to_str()
                    .unwrap_or_default()
                    .split('=')
                    .next()
                    .unwrap_or_default();
                headers
                    .entry(key.to_string())
                    .or_default()
                    .push(format!("{name}=<redacted>"));
            } else {
                headers
                    .entry(key.to_string())
                    .or_default()
                    .push(value.to_str().unwrap_or_default().to_owned());
            }
        }
        let status = response.status();
        let location = response
            .headers()
            .get("location")
            .and_then(|v| v.to_str().ok())
            .and_then(|s| url.join(s).ok());
        let leaf = response
            .extensions()
            .get::<reqwest::tls::TlsInfo>()
            .and_then(|t| t.peer_certificate())
            .and_then(certificate);
        let mut row = json!({"source":url.as_str(),"status":status.as_u16(),"version":format!("{:?}",response.version()),
            "headers":headers,"header_ms":started.elapsed().as_millis(),"certificate":leaf});
        if status.is_redirection() {
            chain.push(row);
            if let Some(next) = location.filter(|u| {
                u.host_str() == Some(name)
                    && u.port().is_none()
                    && u.username().is_empty()
                    && u.password().is_none()
                    && matches!(u.scheme(), "http" | "https")
            }) {
                url = next;
                continue;
            }
            break;
        }
        let mut body = Vec::new();
        let mut truncated = false;
        while let Some(chunk) = response.chunk().await.map_err(err)? {
            let remain = 262_144 - body.len();
            body.extend_from_slice(&chunk[..chunk.len().min(remain)]);
            if chunk.len() > remain {
                truncated = true;
                break;
            }
        }
        row["sample_bytes"] = json!(body.len());
        row["truncated"] = json!(truncated);
        row["elapsed_ms"] = json!(started.elapsed().as_millis());
        let html = String::from_utf8_lossy(&body);
        if row["headers"]["content-type"]
            .as_array()
            .into_iter()
            .flatten()
            .any(|value| {
                value
                    .as_str()
                    .is_some_and(|value| value.starts_with("text/html"))
            })
        {
            row["referenced_resources"] = json!(resources(&html, &url));
        }
        let mut indicators = Vec::new();
        for (product, needle) in [
            ("WordPress", "/wp-content/"),
            ("Next.js", "/_next/"),
            ("Shopify", "cdn.shopify.com"),
            ("Google Analytics", "googletagmanager.com"),
            ("jQuery", "jquery.min.js"),
        ] {
            if html.contains(needle) {
                indicators
                    .push(json!({"product":product,"evidence":needle,"confidence":"indicative"}));
            }
        }
        for header in ["server", "x-powered-by", "via", "cf-ray", "x-vercel-id"] {
            if let Some(value) = row["headers"].get(header) {
                indicators
                    .push(json!({"header":header,"evidence":value,"confidence":"observed header"}));
            }
        }
        row["technology_indicators"] = json!(indicators);
        chain.push(row);
        break;
    }
    Ok(
        json!({"chain":chain,"policy":"At most six requests. Redirects stay on the original hostname and standard web ports."}),
    )
}

async fn web(client: &Client, name: &str) -> Result<Value> {
    let ips: Vec<_> = addresses(client, name)
        .await?
        .into_iter()
        .map(|ip| SocketAddr::new(ip, 0))
        .collect();
    let client = Client::builder()
        .timeout(Duration::from_secs(10))
        .connect_timeout(Duration::from_secs(4))
        .no_proxy()
        .resolve_to_addrs(name, &ips)
        .tls_info(true)
        .redirect(reqwest::redirect::Policy::none())
        .user_agent("RSCOPE/0.1")
        .build()
        .map_err(err)?;
    let https_url = Url::parse(&format!("https://{name}/")).map_err(err)?;
    let http_url = Url::parse(&format!("http://{name}/")).map_err(err)?;
    let (https, http) = tokio::join!(
        request(&client, name, https_url),
        request(&client, name, http_url)
    );
    let robots = Url::parse(&format!("https://{name}/robots.txt")).map_err(err)?;
    Ok(
        json!({"source":name,"method":"Direct HTTP with DNS-pinned public addresses","https":outcome(https),"http":outcome(http),"robots":outcome(request(&client,name,robots).await)}),
    )
}

pub async fn collect(stage: &str, client: &Client, name: &str) -> Result<Value> {
    match stage {
        "DNS" => {
            let jobs = RESOLVERS
                .iter()
                .flat_map(|r| {
                    ["A", "AAAA", "CNAME", "MX", "NS", "TXT", "SOA", "CAA"]
                        .map(|k| (*r, name.to_owned(), k))
                })
                .collect();
            Ok(
                json!({"observations":queries(client,jobs).await,"limitation":"Two recursive resolver perspectives. Cached answers may differ."}),
            )
        }
        "Mail" => {
            let jobs = [
                ("", "MX"),
                ("", "TXT"),
                ("_dmarc.", "TXT"),
                ("_mta-sts.", "TXT"),
                ("_smtp._tls.", "TXT"),
            ]
            .map(|(prefix, k)| (RESOLVERS[0], format!("{prefix}{name}"), k))
            .to_vec();
            Ok(
                json!({"observations":queries(client,jobs).await,"limitation":"DKIM requires a known selector."}),
            )
        }
        "Registration" => rdap(client, name).await,
        "Hosting" => hosting(client, name).await,
        "Web" => web(client, name).await,
        "Certificates" => {
            let data = get(
                client,
                "https://crt.sh/",
                &[("q", &format!("%.{name}")), ("output", "json")],
            )
            .await?;
            let suffix = format!(".{name}");
            let mut entries = std::collections::BTreeMap::new();
            for item in data.as_array().ok_or("Unexpected CT response.")? {
                for host in item["name_value"].as_str().unwrap_or_default().lines() {
                    let host = host.to_ascii_lowercase();
                    if host.ends_with(&suffix) && super::domain(&host).is_ok() {
                        entries.entry(host).or_insert_with(||json!({"certificate_id":item["id"],"issuer":item["issuer_name"],"logged_at":item["entry_timestamp"]}));
                    }
                }
            }
            let names: std::collections::BTreeMap<_, _> = entries.into_iter().take(250).collect();
            let jobs = names
                .keys()
                .take(8)
                .flat_map(|name| ["A", "AAAA"].map(|kind| (RESOLVERS[0], name.clone(), kind)))
                .collect();
            let resolution = queries(client, jobs).await;
            Ok(
                json!({"source":"crt.sh","method":"Certificate Transparency search","names":names,
                "resolution":resolution,"limitation":"Up to 250 names, with DNS resolution attempted for the first eight names."}),
            )
        }
        _ => Err("Unknown collector".into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn extracts_only_public_web_references() {
        let base = Url::parse("https://example.com/page").unwrap();
        let html = r#"<link rel="canonical" href="/original"><a href="/other?q=private#tag">Page</a><img src="javascript:alert(1)"><script src="https://static.example.org/main.js"></script>"#;
        let result = resources(html, &base);
        assert_eq!(result.len(), 3);
        assert!(result.iter().any(
            |item| item["type"] == "canonical" && item["url"] == "https://example.com/original"
        ));
        assert!(result
            .iter()
            .any(|item| item["type"] == "link" && item["url"] == "https://example.com/other"));
        assert!(result
            .iter()
            .any(|item| item["type"] == "script" && item["same_origin"] == false));
    }

    #[test]
    fn addresses_and_reverse_dns() {
        for ip in [
            "127.0.0.1",
            "10.0.0.1",
            "169.254.169.254",
            "::1",
            "::ffff:8.8.8.8",
            "2001:db8::1",
        ] {
            assert!(!public(ip.parse().unwrap()), "{ip}");
        }
        assert!(public("8.8.8.8".parse().unwrap()));
        assert!(public("2606:4700::1".parse().unwrap()));
        assert_eq!(ptr("1.2.3.4".parse().unwrap()), "4.3.2.1.in-addr.arpa");
    }
}
