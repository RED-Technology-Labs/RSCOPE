use chrono::{DateTime, Utc};
use ipnet::IpNet;
use serde::Deserialize;
use serde_json::{json, Value};
use std::net::IpAddr;

pub const MAX_BYTES: usize = 4 * 1024 * 1024;

#[derive(Deserialize)]
pub struct Dataset {
    provider: String,
    version: String,
    license: String,
    expires_at: DateTime<Utc>,
    records: Vec<Record>,
}

#[derive(Deserialize)]
struct Record {
    prefix: IpNet,
    latitude: f64,
    longitude: f64,
    country: Option<String>,
    region: Option<String>,
    accuracy_km: Option<f64>,
}

impl Dataset {
    pub fn load(document: &str, sha256: &str) -> crate::Result<Self> {
        if document.len() > MAX_BYTES
            || !crate::unified::digest(document.as_bytes()).eq_ignore_ascii_case(sha256)
        {
            return Err("Dataset exceeded the size limit or failed SHA-256 verification.".into());
        }
        let mut dataset: Self = serde_json::from_str(document).map_err(crate::err)?;
        if [&dataset.provider, &dataset.version, &dataset.license]
            .iter()
            .any(|value| value.trim().is_empty() || value.len() > 250)
            || dataset.records.is_empty()
            || dataset.records.len() > 40_000
        {
            return Err("Invalid dataset metadata or record count.".into());
        }
        let mut prefixes = std::collections::HashSet::new();
        for record in &dataset.records {
            if record.prefix != record.prefix.trunc()
                || !prefixes.insert(record.prefix)
                || record.latitude.abs() > 90.0
                || record.longitude.abs() > 180.0
                || record.accuracy_km.is_some_and(|radius| radius < 0.0)
            {
                return Err("Dataset contains a duplicate or invalid network record.".into());
            }
        }
        dataset
            .records
            .sort_by_key(|record| std::cmp::Reverse(record.prefix.prefix_len()));
        Ok(dataset)
    }

    pub fn status(&self) -> Value {
        json!({"state":if self.expires_at <= Utc::now() {"expired"} else {"ready"},
            "provider":self.provider,"version":self.version,"license":self.license,
            "expires_at":self.expires_at,"records":self.records.len()})
    }

    pub fn lookup(&self, address: IpAddr) -> Option<Value> {
        if self.expires_at <= Utc::now() {
            return None;
        }
        let record = self
            .records
            .iter()
            .find(|record| record.prefix.contains(&address))?;
        Some(
            json!({"source":self.provider,"dataset_version":self.version,"license":self.license,
            "expires_at":self.expires_at,"method":"Local dataset prefix estimate",
            "record":{"prefix":record.prefix.to_string(),"latitude":record.latitude,"longitude":record.longitude,
                "country":record.country,"region":record.region,"accuracy_km":record.accuracy_km}}),
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn checks_bytes_and_uses_longest_ipv4_or_ipv6_prefix() {
        let fixture = r#"{"provider":"Fixture","version":"1","license":"Test fixture","expires_at":"2099-01-01T00:00:00Z","records":[
            {"prefix":"192.0.2.0/24","latitude":1,"longitude":1},
            {"prefix":"192.0.2.128/25","latitude":2,"longitude":2,"accuracy_km":8},
            {"prefix":"2001:db8::/32","latitude":3,"longitude":3}]}"#;
        let hash = crate::unified::digest(fixture.as_bytes());
        assert!(Dataset::load(&fixture.replace("Fixture", "Corrupt"), &hash).is_err());
        let dataset = Dataset::load(fixture, &hash).unwrap();
        assert_eq!(
            dataset.lookup("192.0.2.130".parse().unwrap()).unwrap()["record"]["accuracy_km"],
            8.0
        );
        assert_eq!(
            dataset.lookup("2001:db8::1".parse().unwrap()).unwrap()["record"]["latitude"],
            3.0
        );
        assert!(dataset.lookup("198.51.100.1".parse().unwrap()).is_none());
        let expired = fixture.replace("2099", "2000");
        let dataset = Dataset::load(&expired, &crate::unified::digest(expired.as_bytes())).unwrap();
        assert_eq!(dataset.status()["state"], "expired");
        assert!(dataset.lookup("192.0.2.130".parse().unwrap()).is_none());
    }
}
