mod sources;
pub use sources::{collect, geo, STAGES};
type Result<T> = std::result::Result<T, String>;
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
pub fn domain(input: &str) -> Result<String> {
    let input = input.trim();
    let name = input.strip_suffix('.').unwrap_or(input);
    if name.contains(['/', ':', '@', '#', '?', '\\', '%']) {
        return Err("Enter a domain name without a URL or port.".into());
    }
    let host = match url::Host::parse(name) {
        Ok(url::Host::Domain(d)) => d.to_ascii_lowercase(),
        _ => return Err("Enter a public domain name.".into()),
    };
    if host.len() > 253
        || !host.contains('.')
        || host.split('.').any(|l| {
            l.is_empty()
                || l.len() > 63
                || l.starts_with('-')
                || l.ends_with('-')
                || !l.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
        })
        || [
            "local",
            "localhost",
            "internal",
            "test",
            "invalid",
            "example",
            "onion",
            "home",
            "lan",
        ]
        .contains(&host.rsplit('.').next().unwrap_or(""))
    {
        return Err("Enter a valid public domain name.".into());
    }
    Ok(host)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn domain_validation() {
        assert_eq!(domain(" EXAMPLE.COM. ").unwrap(), "example.com");
        assert_eq!(domain("b\u{00fc}cher.de").unwrap(), "xn--bcher-kva.de");
        for input in [
            "https://example.com",
            "127.0.0.1",
            "a.local",
            "a..com",
            "a.com:443",
            "a.com%2f",
            "a-.com",
        ] {
            assert!(domain(input).is_err(), "{input}");
        }
    }
}
