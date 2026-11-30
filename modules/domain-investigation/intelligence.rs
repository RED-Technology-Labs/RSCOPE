use serde_json::{json, Value};
use std::collections::BTreeMap;

pub fn allocation_url(bootstrap: &Value, address: std::net::IpAddr) -> Option<url::Url> {
    let endpoint = bootstrap["services"]
        .as_array()?
        .iter()
        .filter_map(|service| {
            let length = service[0]
                .as_array()?
                .iter()
                .filter_map(|value| value.as_str()?.parse::<ipnet::IpNet>().ok())
                .filter(|prefix| prefix.contains(&address))
                .map(|prefix| prefix.prefix_len())
                .max()?;
            let url = service[1]
                .as_array()?
                .iter()
                .filter_map(|value| url::Url::parse(value.as_str()?).ok())
                .find(|url| {
                    url.scheme() == "https"
                        && url.username().is_empty()
                        && url.password().is_none()
                        && url.port().is_none()
                        && matches!(
                            url.host_str(),
                            Some(
                                "rdap.arin.net"
                                    | "rdap.apnic.net"
                                    | "rdap.db.ripe.net"
                                    | "rdap.lacnic.net"
                                    | "rdap.afrinic.net"
                            )
                        )
                })?;
            Some((length, url))
        })
        .max_by_key(|(length, _)| *length)?
        .1;
    url::Url::parse(&format!(
        "{}/ip/{address}",
        endpoint.as_str().trim_end_matches('/')
    ))
    .ok()
}

pub fn certificate_names(root: &str, response: &Value) -> crate::Result<Value> {
    let suffix = format!(".{root}");
    let mut names = BTreeMap::new();
    let mut wildcard_patterns = 0;
    let rows = response.as_array().ok_or("Unexpected CT response.")?;
    for row in rows {
        for candidate in row["name_value"].as_str().unwrap_or_default().lines() {
            if let Some(pattern) = candidate.strip_prefix("*.") {
                if crate::domain(pattern).is_ok_and(|name| name == root || name.ends_with(&suffix))
                {
                    wildcard_patterns += 1;
                }
                continue;
            }
            let Ok(host) = crate::domain(candidate) else {
                continue;
            };
            if !host.ends_with(&suffix) || (!names.contains_key(&host) && names.len() >= 250) {
                continue;
            }
            let entry = names.entry(host).or_insert_with(|| json!({
                "certificate_id":row["id"],"issuer":row["issuer_name"],"logged_at":row["entry_timestamp"],
                "certificates":[],"dns_status":"not_measured"
            }));
            let records = entry["certificates"]
                .as_array_mut()
                .expect("CT entry initialized with array");
            if !row["id"].is_null()
                && records.len() < 12
                && !records.iter().any(|known| known["id"] == row["id"])
            {
                records.push(json!({"id":row["id"],"issuer":row["issuer_name"],"logged_at":row["entry_timestamp"],
                    "valid_from":row["not_before"],"valid_until":row["not_after"]}));
            }
        }
    }
    Ok(
        json!({"source":"crt.sh","method":"Certificate Transparency search","names":names,
        "wildcard_patterns":wildcard_patterns,"resolution":[],
        "limitation":"Up to 250 names and 12 certificate references per name. Passive index evidence does not establish current DNS or wildcard DNS behavior."}),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn selects_the_most_specific_approved_rir() {
        let bootstrap = json!({"services":[
            [["192.0.0.0/8"],["https://rdap.arin.net/registry/"]],
            [["192.0.2.0/24"],["http://rdap.apnic.net/","https://rdap.apnic.net/"]],
            [["192.0.2.0/25"],["https://rdap.arin.net.example.com/"]]
        ]});
        let url = allocation_url(&bootstrap, "192.0.2.5".parse().unwrap()).unwrap();
        assert_eq!(url.as_str(), "https://rdap.apnic.net/ip/192.0.2.5");
        assert!(allocation_url(&bootstrap, "2001:db8::1".parse().unwrap()).is_none());
    }
    #[test]
    fn deduplicates_ct_entries_and_keeps_wildcards_separate() {
        let row = json!({"id":42,"name_value":"WWW.Example.com.\nwww.example.com\notherexample.com\n*.example.com\n*.outside.com\nbücher.example.com"});
        let data = certificate_names("example.com", &json!([row.clone(), row])).unwrap();
        assert_eq!(data["names"].as_object().unwrap().len(), 2);
        assert_eq!(
            data["names"]["www.example.com"]["certificates"]
                .as_array()
                .unwrap()
                .len(),
            1
        );
        assert_eq!(
            data["names"]["xn--bcher-kva.example.com"]["dns_status"],
            "not_measured"
        );
        assert_eq!(data["wildcard_patterns"], 2);
        assert_eq!(data["resolution"], json!([]));
    }
}
