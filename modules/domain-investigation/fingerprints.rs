use serde_json::{json, Value};

const VERSION: &str = "1";
const HEADERS: &[(&str, &str, &str, &str)] = &[
    ("server", "nginx", "nginx", "Web server"),
    ("server", "apache", "Apache HTTP Server", "Web server"),
    ("server", "caddy", "Caddy", "Web server"),
    ("server", "microsoft-iis", "Microsoft IIS", "Web server"),
    ("server", "cloudflare", "Cloudflare", "CDN"),
    ("x-powered-by", "express", "Express", "Backend"),
    ("x-powered-by", "php", "PHP", "Backend"),
    ("x-powered-by", "asp.net", "ASP.NET", "Backend"),
];

pub fn header_indicators(headers: &Value) -> Vec<Value> {
    HEADERS
        .iter()
        .filter_map(|&(header, token, product, category)| {
            let values = headers[header].as_array()?;
            for raw in values.iter().filter_map(Value::as_str) {
                let Some(advertised) = raw.split_whitespace().next() else {
                    continue;
                };
                let (name, version) = advertised.split_once('/').unwrap_or((advertised, ""));
                if !name.eq_ignore_ascii_case(token) {
                    continue;
                }
                let version = (!version.is_empty()
                    && version.len() <= 24
                    && version.split('.').all(|part| {
                        !part.is_empty() && part.bytes().all(|byte| byte.is_ascii_digit())
                    }))
                .then_some(version);
                return Some(
                    json!({"product":product,"category":category,"header":header,"evidence":raw,
                "version":version,"confidence":"self-reported header","rules_version":VERSION}),
                );
            }
            None
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn header_matching_respects_token_boundaries_and_only_reports_literal_versions() {
        let signals = header_indicators(
            &json!({"server":["notnginx/1.2","NGINX/1.27.0"],"x-powered-by":["PHP/8.4-beta"]}),
        );
        assert_eq!(signals.len(), 2);
        assert_eq!(signals[0]["version"], "1.27.0");
        assert!(signals[1]["version"].is_null());
        assert!(header_indicators(&json!({"server":["nginx.example"]})).is_empty());
    }
}
