use super::{err, Result};
use reqwest::Client;
use reqwest::Url;
use serde_json::{json, Value};
use std::time::{Duration, Instant};
use std::{
    net::{IpAddr, SocketAddr},
    sync::{Arc, LazyLock},
};
use tokio::sync::{OnceCell, Semaphore};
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

fn network_error(error: reqwest::Error) -> String {
    let kind = if error.is_timeout() {
        "Request timed out"
    } else if error.is_connect() {
        "Connection or TLS handshake failed"
    } else if error.is_body() {
        "Response body could not be read"
    } else {
        "Request failed"
    };
    let error = error.without_url();
    let cause = std::error::Error::source(&error).map(|first| {
        std::iter::successors(Some(first), |current| current.source())
            .last()
            .unwrap_or(first)
    });
    match cause {
        Some(cause) => format!("{kind}: {cause}"),
        None => format!("{kind}: {error}"),
    }
}

async fn get(client: &Client, url: &str, query: &[(&str, &str)]) -> Result<Value> {
    let _permit = REQUESTS.acquire().await.map_err(err)?;
    let mut response = client
        .get(url)
        .query(query)
        .send()
        .await
        .map_err(network_error)?
        .error_for_status()
        .map_err(err)?;
    let mut body = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(network_error)? {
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
    let queued = Instant::now();
    let _permit = REQUESTS.acquire().await.map_err(err)?;
    let queue_ms = queued.elapsed().as_millis();
    let started = Instant::now();
    let mut response = client
        .get(resolver.1)
        .header("accept", "application/dns-json")
        .query(&[("name", name), ("type", kind)])
        .send()
        .await
        .map_err(network_error)?
        .error_for_status()
        .map_err(err)?;
    let mut body = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(network_error)? {
        if body.len() + chunk.len() > 256_000 {
            return Err("DNS response exceeded the collection limit.".into());
        }
        body.extend_from_slice(&chunk);
    }
    let response = serde_json::from_slice(&body).map_err(err)?;
    let mut row = dns_observation(&response)?;
    row["raw_response"] = response;
    row["source"] = json!(resolver.0);
    row["method"] = json!("DNS over HTTPS");
    row["name"] = json!(name);
    row["type"] = json!(kind);
    row["queue_ms"] = json!(queue_ms);
    row["elapsed_ms"] = json!(started.elapsed().as_millis());
    row["at"] = json!(chrono::Utc::now().to_rfc3339());
    Ok(row)
}

fn dns_observation(data: &Value) -> Result<Value> {
    let rcode = data["Status"]
        .as_u64()
        .filter(|status| *status <= 4095)
        .ok_or("Resolver returned an invalid DNS response code.")?;
    let answers = match data.get("Answer") {
        None => Vec::new(),
        Some(value) => value
            .as_array()
            .cloned()
            .ok_or("Resolver returned malformed DNS answers.")?,
    };
    let outcome = match rcode {
        0 if answers.is_empty() => "no_data",
        0 => "answered",
        3 => "nxdomain",
        _ => "resolver_error",
    };
    Ok(
        json!({"rcode":rcode,"outcome":outcome,"authenticated":data["AD"],"truncated":data["TC"],"answers":answers}),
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
                |message| json!({"source":resolver.0,"method":"DNS over HTTPS","name":name,"type":kind,"outcome":"query_failed","at":chrono::Utc::now().to_rfc3339(),"message":message}),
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
                && !(a == 198 && [18, 19].contains(&b))
                && !(a == 198 && b == 51 && c == 100)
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
    for &resolver in RESOLVERS {
        let (a, aaaa) = tokio::join!(
            dns(client, resolver, name, "A"),
            dns(client, resolver, name, "AAAA")
        );
        let ips = public_answers([a, aaaa]);
        if !ips.is_empty() {
            return Ok(ips);
        }
    }
    Err("No public address was returned by the configured recursive resolvers.".into())
}

fn public_answers(rows: impl IntoIterator<Item = Result<Value>>) -> Vec<IpAddr> {
    let mut ips = Vec::new();
    for row in rows.into_iter().flatten().filter(|row| row["rcode"] == 0) {
        for answer in row["answers"]
            .as_array()
            .into_iter()
            .flatten()
            .filter(|answer| matches!(answer["type"].as_u64(), Some(1 | 28)))
        {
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
    ips.truncate(6);
    ips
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

async fn hosting(
    client: &Client,
    addresses: &[IpAddr],
    dataset: Option<&crate::geo_dataset::Dataset>,
) -> Result<Value> {
    let v4 = Arc::new(OnceCell::new());
    let v6 = Arc::new(OnceCell::new());
    let mut tasks = tokio::task::JoinSet::new();
    for &ip in addresses {
        let client = client.clone();
        let local_location = dataset.and_then(|dataset| dataset.lookup(ip));
        let cache = if ip.is_ipv4() { v4.clone() } else { v6.clone() };
        tasks.spawn(async move {
            let address = ip.to_string();
            let reverse = ptr(ip);
            let query = [("resource",address.as_str())];
            let allocation = async {
                let endpoint = if ip.is_ipv4() { "https://data.iana.org/rdap/ipv4.json" } else { "https://data.iana.org/rdap/ipv6.json" };
                let bootstrap = cache.get_or_init(|| get(&client, endpoint, &[])).await.as_ref().map_err(Clone::clone)?;
                let url = crate::intelligence::allocation_url(bootstrap, ip)
                    .ok_or("No supported registry covers this address.")?;
                get(&client, url.as_str(), &[]).await.map(|record| json!({"source":url.as_str(),"record":record}))
            };
            let location = async {
                match local_location { Some(location) => Ok(location), None => geo(&client,&address).await }
            };
            let (location, reverse, routing, allocation) = tokio::join!(location,
                dns(&client,RESOLVERS[0],&reverse,"PTR"),
                get(&client,"https://stat.ripe.net/data/network-info/data.json",&query), allocation);
            json!({"ip":address,"geo":outcome(location),"reverse":outcome(reverse),"routing":{"source":"RIPEstat","response":outcome(routing)},"allocation":outcome(allocation)})
        });
    }
    let mut records = Vec::new();
    while let Some(Ok(row)) = tasks.join_next().await {
        records.push(row);
    }
    records.sort_by_key(|row| row["ip"].as_str().unwrap_or_default().to_owned());
    Ok(json!({"source":"Public recursive DNS","records":records,"limit":6}))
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
    let dns_names: Vec<_> = cert
        .subject_alternative_name()
        .ok()
        .flatten()
        .into_iter()
        .flat_map(|extension| extension.value.general_names.iter())
        .filter_map(|name| match name {
            GeneralName::DNSName(value) => Some(*value),
            _ => None,
        })
        .take(250)
        .collect();
    Some(
        json!({"subject":cert.subject().to_string(),"issuer":cert.issuer().to_string(),
        "sha256":crate::unified::digest(der),"verification":"verified",
        "serial":cert.raw_serial_as_string(),"valid_from":cert.validity().not_before.to_rfc2822().ok(),
        "valid_until":cert.validity().not_after.to_rfc2822().ok(),"san":san,"dns_names":dns_names,
        "validity":if cert.validity().is_valid() {"valid"} else if cert.validity().not_after.timestamp() < chrono::Utc::now().timestamp() {"expired"} else {"not_yet_valid"},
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

fn technologies(references: &[Value]) -> Vec<Value> {
    let mut indicators = std::collections::BTreeMap::new();
    for reference in references {
        if !matches!(reference["type"].as_str(), Some("script" | "stylesheet")) {
            continue;
        }
        let Some(url) = reference["url"]
            .as_str()
            .and_then(|url| Url::parse(url).ok())
        else {
            continue;
        };
        let host = url.host_str().unwrap_or_default();
        let path = url.path();
        let product = match (host, path) {
            ("cdn.shopify.com", _) => "Shopify",
            ("www.googletagmanager.com" | "googletagmanager.com", _) => "Google tag",
            (_, path) if path.starts_with("/wp-content/") => "WordPress",
            (_, path) if path.starts_with("/_next/") => "Next.js",
            (_, path) if path.rsplit('/').next() == Some("jquery.min.js") => "jQuery",
            _ => continue,
        };
        indicators.entry(product).or_insert_with(
            || json!({"product":product,"evidence":url.as_str(),"confidence":"indicative"}),
        );
    }
    indicators.into_values().collect()
}

async fn request(client: &Client, name: &str, initial: Url) -> Result<Value> {
    let mut url = initial;
    let mut chain = Vec::new();
    for _ in 0..6 {
        let started = Instant::now();
        let mut response = match client.get(url.clone()).send().await {
            Ok(response) => response,
            Err(error) if chain.is_empty() => return Err(network_error(error)),
            Err(error) => return Ok(json!({"chain":chain,"followup_error":network_error(error)})),
        };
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
            "headers":headers,"header_ms":started.elapsed().as_millis(),"certificate":leaf,
            "at":chrono::Utc::now().to_rfc3339()});
        if matches!(status.as_u16(), 301 | 302 | 303 | 307 | 308) {
            row["redirect_url"] = json!(location
                .as_ref()
                .filter(|url| url.username().is_empty() && url.password().is_none())
                .map(Url::as_str));
            let next = location.filter(|u| {
                u.host_str() == Some(name)
                    && u.port().is_none()
                    && u.username().is_empty()
                    && u.password().is_none()
                    && matches!(u.scheme(), "http" | "https")
            });
            row["redirect"] = json!(if next.is_none() {
                "stopped_by_redirect_policy"
            } else if chain.len() == 5 {
                "request_limit"
            } else {
                "followed"
            });
            chain.push(row);
            if let Some(next) = next {
                url = next;
                continue;
            }
            break;
        }
        let mut body = Vec::new();
        let mut truncated = false;
        loop {
            let chunk = match response.chunk().await {
                Ok(Some(chunk)) => chunk,
                Ok(None) => break,
                Err(error) => {
                    row["body_error"] = json!(network_error(error));
                    truncated = true;
                    break;
                }
            };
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
        let mut indicators = Vec::new();
        if row["headers"]["content-type"]
            .as_array()
            .into_iter()
            .flatten()
            .any(|value| {
                value
                    .as_str()
                    .is_some_and(|value| value.trim().to_ascii_lowercase().starts_with("text/html"))
            })
        {
            let references = resources(&html, &url);
            indicators = technologies(&references);
            row["referenced_resources"] = json!(references);
            let doc = dom_query::Document::from(html.as_ref());
            let generators: Vec<_> = doc
                .select("meta[name='generator' i]")
                .nodes()
                .iter()
                .take(8)
                .filter_map(|node| node.attr("content"))
                .filter(|value| !value.is_empty() && value.len() <= 250)
                .map(|value| value.to_string())
                .collect();
            row["generators"] = json!(generators);
            indicators.extend(crate::fingerprints::generator_indicators(
                &row["generators"],
            ));
        }
        indicators.extend(crate::fingerprints::header_indicators(&row["headers"]));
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

async fn web(name: &str, addresses: &[IpAddr]) -> Result<Value> {
    let ips: Vec<_> = addresses
        .iter()
        .copied()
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

#[derive(Default)]
pub struct RunSources {
    addresses: OnceCell<Result<Vec<IpAddr>>>,
    dataset: Option<crate::geo_dataset::Dataset>,
}
impl RunSources {
    pub fn with_geo_dataset(dataset: Option<crate::geo_dataset::Dataset>) -> Self {
        Self {
            dataset,
            ..Self::default()
        }
    }
    pub async fn collect(&self, stage: &str, client: &Client, name: &str) -> Result<Value> {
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
                let records = [
                    ("", "MX"),
                    ("", "TXT"),
                    ("_dmarc.", "TXT"),
                    ("_mta-sts.", "TXT"),
                    ("_smtp._tls.", "TXT"),
                ];
                let jobs = |resolver| {
                    records
                        .map(|(prefix, kind)| (resolver, format!("{prefix}{name}"), kind))
                        .to_vec()
                };
                let mut observations = queries(client, jobs(RESOLVERS[0])).await;
                if observations.iter().all(|row| {
                    matches!(
                        row["outcome"].as_str(),
                        Some("query_failed" | "resolver_error")
                    )
                }) {
                    observations.extend(queries(client, jobs(RESOLVERS[1])).await);
                }
                Ok(
                    json!({"observations":observations,"limitation":"DKIM requires a known selector."}),
                )
            }
            "Registration" => rdap(client, name).await,
            "Hosting" | "Web" => {
                let public = self
                    .addresses
                    .get_or_init(|| addresses(client, name))
                    .await
                    .as_ref()
                    .map_err(Clone::clone)?;
                if stage == "Hosting" {
                    hosting(client, public, self.dataset.as_ref()).await
                } else {
                    web(name, public).await
                }
            }
            "Certificates" => {
                let data = get(
                    client,
                    "https://crt.sh/",
                    &[("q", &format!("%.{name}")), ("output", "json")],
                )
                .await?;
                crate::intelligence::certificate_names(name, &data)
            }
            _ => Err("Unknown collector".into()),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn dns_outcomes_and_answer_types_preserve_resolver_evidence() {
        let answers: Vec<_> = [1, 28, 5, 15, 2, 16, 6, 257, 12]
            .into_iter()
            .map(|kind| json!({"name":"example.com.","type":kind,"TTL":60,"data":"fixture"}))
            .collect();
        let result = dns_observation(&json!({"Status":0,"AD":false,"Answer":answers})).unwrap();
        assert_eq!(result["outcome"], "answered");
        assert_eq!(result["answers"], json!(answers));
        for (rcode, expected) in [
            (0, "no_data"),
            (2, "resolver_error"),
            (3, "nxdomain"),
            (5, "resolver_error"),
        ] {
            assert_eq!(
                dns_observation(&json!({"Status":rcode})).unwrap()["outcome"],
                expected
            );
        }
        assert!(dns_observation(&json!({"Answer":[]})).is_err());
        assert!(dns_observation(&json!({"Status":0,"Answer":{}})).is_err());
    }

    #[tokio::test]
    async fn http_records_blocked_redirect_and_distinguishes_timeout_and_connect_failure() {
        use std::{
            io::{Read, Write},
            net::TcpListener,
            thread,
        };
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = listener.local_addr().unwrap();
        let fixture = thread::spawn(move || {
            for index in 0..3 {
                let (mut socket, _) = listener.accept().unwrap();
                socket
                    .set_read_timeout(Some(Duration::from_secs(2)))
                    .unwrap();
                let _ = socket.read(&mut [0; 4096]).unwrap();
                if index == 0 {
                    socket.write_all(b"HTTP/1.1 302 Found\r\nLocation: https://example.com/\r\nContent-Length: 0\r\nConnection: close\r\n\r\n").unwrap();
                } else {
                    thread::sleep(Duration::from_millis(500));
                }
            }
        });
        let client = Client::builder()
            .no_proxy()
            .redirect(reqwest::redirect::Policy::none())
            .timeout(Duration::from_millis(250))
            .build()
            .unwrap();
        let url = Url::parse(&format!("http://{address}/")).unwrap();
        let redirect = request(&client, "127.0.0.1", url.clone()).await.unwrap();
        assert_eq!(redirect["chain"][0]["status"], 302);
        assert_eq!(
            redirect["chain"][0]["redirect"],
            "stopped_by_redirect_policy"
        );
        assert!(request(&client, "127.0.0.1", url.clone())
            .await
            .unwrap_err()
            .contains("Request timed out"));
        let tls = Url::parse(&format!("https://{address}/")).unwrap();
        assert!(request(&client, "127.0.0.1", tls)
            .await
            .unwrap_err()
            .contains("Request timed out"));
        fixture.join().unwrap();
        let connect_client = Client::builder()
            .no_proxy()
            .timeout(Duration::from_secs(4))
            .build()
            .unwrap();
        let error = request(&connect_client, "127.0.0.1", url)
            .await
            .unwrap_err();
        assert!(
            error.contains("Connection or TLS handshake failed"),
            "{error}"
        );
    }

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

    #[tokio::test]
    #[ignore = "requires the local self-signed HTTPS audit fixture"]
    async fn rejects_untrusted_tls_fixture() {
        let port: u16 = std::env::var("RSCOPE_TLS_FIXTURE_PORT")
            .unwrap()
            .parse()
            .unwrap();
        let url = Url::parse(&format!("https://127.0.0.1:{port}/")).unwrap();
        let client = Client::builder()
            .no_proxy()
            .timeout(Duration::from_secs(4))
            .build()
            .unwrap();
        let error = request(&client, "127.0.0.1", url).await.unwrap_err();
        assert!(
            error.contains("Connection or TLS handshake failed"),
            "{error}"
        );
        assert!(error.contains("UnknownIssuer"), "{error}");
    }

    #[test]
    fn technology_indicators_require_matching_asset_references() {
        let base = Url::parse("https://example.com/").unwrap();
        let refs = resources(
            r#"<!-- /wp-content/ --><a href="/_next/docs">Docs</a><script src="https://fake-cdn.shopify.com.example.com/app.js"></script><script src="/_next/static/app.js"></script>"#,
            &base,
        );
        let found = technologies(&refs);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0]["product"], "Next.js");
        assert_eq!(
            found[0]["evidence"],
            "https://example.com/_next/static/app.js"
        );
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
        assert!(!public("198.51.100.1".parse().unwrap()));
        assert!(public("198.51.101.1".parse().unwrap()));
        assert!(public("2606:4700::1".parse().unwrap()));
        assert_eq!(ptr("1.2.3.4".parse().unwrap()), "4.3.2.1.in-addr.arpa");
    }
}
