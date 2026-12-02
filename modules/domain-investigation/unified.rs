use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{collections::BTreeMap, net::IpAddr};
use url::Url;

pub fn digest(bytes: &[u8]) -> String {
    ring::digest::digest(&ring::digest::SHA256, bytes)
        .as_ref()
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

#[derive(Debug, Serialize, Deserialize)]
struct Entity {
    id: String,
    kind: String,
    key: String,
    attributes: Value,
}

#[derive(Debug, Serialize, Deserialize)]
struct Observation {
    id: String,
    entity_id: String,
    source_id: String,
    collector_id: String,
    kind: String,
    normalized: Value,
    collected_at: String,
    classification: String,
    provenance: String,
    confidence: f64,
    verification: String,
    evidence_ids: Vec<String>,
    metadata: Value,
}

#[derive(Debug, Serialize, Deserialize)]
struct Relationship {
    id: String,
    kind: String,
    from: String,
    to: String,
    observation_ids: Vec<String>,
    confidence: f64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
struct Evidence {
    id: String,
    source_id: String,
    captured_at: String,
    media_type: String,
    sha256: String,
    storage: String,
    blob_id: String,
}

#[derive(Default, Serialize, Deserialize)]
pub struct Fragment {
    entities: BTreeMap<String, Entity>,
    observations: Vec<Observation>,
    relationships: BTreeMap<String, Relationship>,
    evidence: Vec<Evidence>,
    sources: BTreeMap<String, Value>,
    errors: Vec<Value>,
}

impl Fragment {
    fn link_observed_web_services(&mut self) {
        let exchanges: Vec<_> = self
            .observations
            .iter()
            .filter_map(|observation| {
                if observation.kind != "http.response"
                    || !observation.normalized["status"]
                        .as_u64()
                        .is_some_and(|status| (100..=599).contains(&status))
                {
                    return None;
                }
                let url = Url::parse(text(&observation.normalized, "url")?).ok()?;
                if !matches!(url.scheme(), "http" | "https") {
                    return None;
                }
                let port = url.port_or_known_default()?;
                Some((
                    observation.entity_id.clone(),
                    observation.id.clone(),
                    url.origin().ascii_serialization(),
                    url.scheme().to_owned(),
                    port,
                ))
            })
            .collect();
        for (origin_id, observation, origin, protocol, port) in exchanges {
            let service = self.entity("service", &origin, json!({"protocol":protocol,"port":port,"transport":"tcp","coverage":"HTTP response observed"}));
            self.connect(
                "observed_web_service",
                &origin_id,
                &service,
                &observation,
                1.0,
            );
        }
    }
    fn entity(&mut self, kind: &str, key: &str, attributes: Value) -> String {
        let id = format!(
            "{}:{key}",
            if kind == "subdomain" { "domain" } else { kind }
        );
        self.entities.entry(id.clone()).or_insert_with(|| Entity {
            id: id.clone(),
            kind: kind.into(),
            key: key.into(),
            attributes,
        });
        id
    }

    fn connect(&mut self, kind: &str, from: &str, to: &str, observation: &str, confidence: f64) {
        debug_assert!(self.entities.contains_key(from) && self.entities.contains_key(to));
        let identity = json!([kind, from, to]);
        let id = digest(identity.to_string().as_bytes());
        let edge = self
            .relationships
            .entry(id.clone())
            .or_insert_with(|| Relationship {
                id,
                kind: kind.into(),
                from: from.into(),
                to: to.into(),
                observation_ids: Vec::new(),
                confidence,
            });
        edge.observation_ids.push(observation.into());
        edge.confidence = edge.confidence.max(confidence);
    }

    fn merge(&mut self, fragment: Self) {
        fn canonical(id: &str) -> String {
            id.strip_prefix("subdomain:")
                .map_or_else(|| id.into(), |name| format!("domain:{name}"))
        }
        for (_, mut entity) in fragment.entities {
            entity.id = canonical(&entity.id);
            let existing = self
                .entities
                .entry(entity.id.clone())
                .or_insert_with(|| Entity {
                    id: entity.id.clone(),
                    kind: entity.kind.clone(),
                    key: entity.key.clone(),
                    attributes: json!({}),
                });
            if entity.kind == "subdomain" {
                existing.kind = entity.kind;
            }
            if let (Some(target), Some(additions)) = (
                existing.attributes.as_object_mut(),
                entity.attributes.as_object_mut(),
            ) {
                target.append(additions);
            }
        }
        self.observations
            .extend(fragment.observations.into_iter().map(|mut observation| {
                observation.entity_id = canonical(&observation.entity_id);
                observation
            }));
        self.evidence.extend(fragment.evidence);
        self.sources.extend(fragment.sources);
        self.errors.extend(fragment.errors);
        for edge in fragment.relationships.into_values() {
            let from = canonical(&edge.from);
            let to = canonical(&edge.to);
            for observation in edge.observation_ids {
                self.connect(&edge.kind, &from, &to, &observation, edge.confidence);
            }
        }
    }
}

struct Projection<'a> {
    fragment: Fragment,
    sequence: u64,
    at: &'a str,
    collector: &'a str,
    target: String,
}

fn array(value: &Value) -> impl Iterator<Item = &Value> {
    value.as_array().into_iter().flatten()
}

fn text<'a>(value: &'a Value, key: &str) -> Option<&'a str> {
    value.get(key)?.as_str()
}

impl Projection<'_> {
    fn dns_owner(&mut self, name: &str) -> Option<String> {
        if let Ok(host) = super::domain(name) {
            return Some(self.named_entity(&host));
        }
        if self.collector != "Mail" {
            return None;
        }
        let root = self.target.strip_prefix("domain:")?;
        let policy = name.trim_end_matches('.').to_ascii_lowercase();
        let label = policy.strip_suffix(root)?.strip_suffix('.')?;
        if !matches!(label, "_dmarc" | "_mta-sts" | "_smtp._tls") {
            return None;
        }
        Some(
            self.fragment
                .entity("mail_policy", &policy, json!({"policy":label})),
        )
    }
    fn is_subdomain(&self, name: &str) -> bool {
        self.target.strip_prefix("domain:").is_some_and(|root| {
            name.strip_suffix(root)
                .is_some_and(|prefix| prefix.ends_with('.'))
        })
    }
    fn named_entity(&mut self, name: &str) -> String {
        let kind = if self.is_subdomain(name) {
            "subdomain"
        } else {
            "domain"
        };
        self.fragment.entity(kind, name, json!({}))
    }
    fn internet(&mut self, root: &str, data: &Value) {
        match self.collector {
            "Registration" if data["record"].is_object() => {
                let Some(name) =
                    text(data, "queried_domain").and_then(|name| super::domain(name).ok())
                else {
                    return;
                };
                let source = self.source(text(data, "source").unwrap_or("RDAP"), false);
                let id = self.fragment.entity("domain", &name, json!({}));
                let evidence = self.evidence(&source, "/record", &data["record"]);
                self.record(
                    &evidence,
                    &id,
                    "rdap.domain",
                    json!({"queried_domain":name,"status":data["record"]["status"]}),
                    "observed",
                    "verified",
                );
            }
            "Certificates" => {
                let Some(names) = data["names"].as_object() else {
                    return;
                };
                let source = self.source("crt.sh", false);
                let suffix = format!(".{root}");
                for (key, row) in names {
                    let Ok(name) = super::domain(key) else {
                        continue;
                    };
                    if !name.ends_with(&suffix) {
                        continue;
                    }
                    let id = self.fragment.entity("subdomain", &name, json!({}));
                    let evidence = self.evidence(&source, &format!("/names/{key}"), row);
                    let obs = self.record(
                        &evidence,
                        &id,
                        "ct.name",
                        row.clone(),
                        "observed",
                        "unverified",
                    );
                    if let Some(observation) = self.fragment.observations.last_mut() {
                        observation.provenance = "historical".into();
                    }
                    self.fragment
                        .connect("certificate_name_under", &id, &self.target, &obs, 0.0);
                }
            }
            "Hosting" => {
                for (index, row) in array(&data["records"]).enumerate() {
                    let Some(ip) = text(row, "ip").and_then(|ip| ip.parse::<IpAddr>().ok()) else {
                        continue;
                    };
                    let id = self.fragment.entity(
                        "ip",
                        &ip.to_string(),
                        json!({"family":if ip.is_ipv4() {4} else {6}}),
                    );
                    for (field, name, kind, classification) in [
                        ("reverse", "Google Public DNS", "dns.reverse", "observed"),
                        ("geo", "ipwho.is", "geoip.estimate", "estimated"),
                        ("routing", "RIPEstat", "bgp.origin", "observed"),
                        (
                            "allocation",
                            "RDAP IP registry",
                            "rdap.allocation",
                            "observed",
                        ),
                    ] {
                        let value = &row[field];
                        if !value.is_object() {
                            continue;
                        }
                        let source = self.source(text(value, "source").unwrap_or(name), false);
                        if let Some(message) =
                            text(value, "message").or_else(|| text(&value["response"], "message"))
                        {
                            self.error(Some(&source), "source_unavailable", message);
                            continue;
                        }
                        let evidence =
                            self.evidence(&source, &format!("/records/{index}/{field}"), value);
                        let obs = self.record(
                            &evidence,
                            &id,
                            kind,
                            value.clone(),
                            classification,
                            if field == "geo" {
                                "unverified"
                            } else {
                                "verified"
                            },
                        );
                        if let Some(prefix) = text(&value["response"]["data"], "prefix")
                            .and_then(|prefix| prefix.parse::<ipnet::IpNet>().ok())
                            .filter(|prefix| prefix.contains(&ip))
                        {
                            let network = self.fragment.entity(
                                "network",
                                &prefix.trunc().to_string(),
                                json!({}),
                            );
                            self.fragment
                                .connect("reported_in_prefix", &id, &network, &obs, 1.0);
                        }
                        for asn in
                            array(&value["response"]["data"]["asns"]).filter_map(Value::as_u64)
                        {
                            let asn = self.fragment.entity("asn", &format!("AS{asn}"), json!({}));
                            self.fragment
                                .connect("reported_origin_asn", &id, &asn, &obs, 1.0);
                        }
                    }
                }
            }
            _ => {}
        }
    }
    fn source(&mut self, name: &str, native: bool) -> String {
        let id = format!("{}:{name}", if native { "native" } else { "public" });
        self.fragment.sources.entry(id.clone()).or_insert_with(|| json!({
            "id":id,"name":name,"version":"rscope-adapter-v1","category":if native {"native"} else {"public"},
            "availability":"available","attribution":name
        }));
        id
    }

    fn record(
        &mut self,
        evidence: &Evidence,
        entity: &str,
        kind: &str,
        normalized: Value,
        classification: &str,
        verification: &str,
    ) -> String {
        let id = format!("{}:{}", self.sequence, self.fragment.observations.len());
        self.fragment.observations.push(Observation {
            id: id.clone(),
            entity_id: entity.into(),
            source_id: evidence.source_id.clone(),
            collector_id: self.collector.into(),
            kind: kind.into(),
            normalized,
            collected_at: evidence.captured_at.clone(),
            classification: classification.into(),
            provenance: match classification {
                "inferred" => "local_calculation",
                "measured" => "local_measurement",
                _ => "public_lookup",
            }
            .into(),
            confidence: if matches!(verification, "unverified" | "unavailable") {
                0.0
            } else {
                1.0
            },
            verification: verification.into(),
            evidence_ids: vec![evidence.id.clone()],
            metadata: json!({}),
        });
        id
    }

    fn evidence(&mut self, source: &str, pointer: &str, row: &Value) -> Evidence {
        let reference = format!("event:{}#{pointer}", self.sequence);
        let evidence = Evidence {
            id: reference.clone(),
            source_id: source.into(),
            captured_at: text(row, "at").unwrap_or(self.at).into(),
            media_type: "application/json".into(),
            sha256: digest(row.to_string().as_bytes()),
            storage: "referenced".into(),
            blob_id: reference,
        };
        self.fragment.evidence.push(evidence.clone());
        evidence
    }

    fn error(&mut self, source: Option<&str>, code: &str, message: &str) {
        let mut error = json!({"collector_id":self.collector,"code":code,"message":message,"at":self.at,"retryable":false});
        if let Some(source) = source {
            error["source_id"] = json!(source);
        }
        self.fragment.errors.push(error);
    }

    fn dns(&mut self, data: &Value) {
        for (index, query) in array(&data["observations"]).enumerate() {
            let Some(name) = text(query, "name") else {
                continue;
            };
            let Some(owner) = self.dns_owner(name) else {
                continue;
            };
            let source = self.source(
                text(query, "source").unwrap_or("DNS resolver unspecified"),
                false,
            );
            let evidence = self.evidence(&source, &format!("/observations/{index}"), query);
            let outcome = text(query, "outcome").unwrap_or("unknown");
            let failed = matches!(outcome, "query_failed" | "resolver_error");
            self.record(
                &evidence,
                &owner,
                "dns.query",
                json!({
                    "name":owner.split_once(':').map_or(name, |(_, key)| key),"type":query["type"],"outcome":outcome,"rcode":query["rcode"],
                    "truncated":query["truncated"],"authenticated":query["authenticated"]
                }),
                "observed",
                if failed { "unavailable" } else { "verified" },
            );
            if failed {
                let message = text(query, "message")
                    .unwrap_or("Recursive resolver returned an error response.");
                self.error(Some(&source), outcome, message);
            }
            if outcome != "answered" {
                continue;
            }
            for answer in array(&query["answers"]) {
                self.answer(&evidence, answer);
            }
        }
    }

    fn answer(&mut self, evidence: &Evidence, answer: &Value) {
        let Some(owner) = text(answer, "name").and_then(|name| self.dns_owner(name)) else {
            return;
        };
        let observation = self.record(
            evidence,
            &owner,
            "dns.answer",
            answer.clone(),
            "observed",
            "verified",
        );
        if owner.starts_with("mail_policy:")
            && answer["type"].as_u64() == Some(16)
            && answer["data"].is_string()
        {
            self.fragment.connect(
                "publishes_mail_policy",
                &self.target,
                &owner,
                &observation,
                1.0,
            );
        }
        let (Some(kind), Some(value)) = (answer["type"].as_u64(), text(answer, "data")) else {
            return;
        };
        let destination = match kind {
            1 | 28 => value
                .parse::<IpAddr>()
                .ok()
                .filter(|ip| ip.is_ipv4() == (kind == 1))
                .map(|ip| {
                    (
                        "resolves_to",
                        self.fragment.entity(
                            "ip",
                            &ip.to_string(),
                            json!({"family":if ip.is_ipv4() {4} else {6}}),
                        ),
                    )
                }),
            2 | 5 | 15 => {
                let host = if kind == 15 {
                    value.split_whitespace().nth(1).unwrap_or_default()
                } else {
                    value
                };
                super::domain(host).ok().map(|host| {
                    let relation = match kind {
                        2 => "name_server",
                        5 => "aliases",
                        _ => "mail_exchange",
                    };
                    (relation, self.named_entity(&host))
                })
            }
            _ => None,
        };
        if let Some((kind, destination)) = destination {
            self.fragment
                .connect(kind, &owner, &destination, &observation, 1.0);
        }
    }

    fn web(&mut self, data: &Value) {
        let source = self.source("Direct HTTP and TLS", true);
        for channel in ["http", "https", "robots"] {
            let chain = &data[channel];
            for field in ["message", "followup_error"] {
                if let Some(message) = text(chain, field) {
                    let target = self.target.clone();
                    let evidence =
                        self.evidence(&source, &format!("/{channel}/{field}"), &chain[field]);
                    self.record(
                        &evidence,
                        &target,
                        "web.request_error",
                        json!({"channel":channel,"phase":field,"message":message}),
                        "measured",
                        "unavailable",
                    );
                    self.error(Some(&source), field, message);
                }
            }
            for (index, row) in array(&chain["chain"]).enumerate() {
                self.response(&source, &format!("/{channel}/chain/{index}"), row);
            }
        }
    }

    fn response(&mut self, source: &str, pointer: &str, row: &Value) {
        let Some(mut url) = text(row, "source")
            .and_then(|value| Url::parse(value).ok())
            .filter(|url| matches!(url.scheme(), "http" | "https"))
        else {
            return;
        };
        let Some(host) = url.host_str().and_then(|host| super::domain(host).ok()) else {
            return;
        };
        url.set_fragment(None);
        let website = self.fragment.entity(
            "url",
            &url.origin().ascii_serialization(),
            json!({"role":"web_origin"}),
        );
        let owner = self.fragment.entity("domain", &host, json!({}));
        let evidence = self.evidence(source, pointer, row);
        let observed = self.record(&evidence, &website, "http.response", json!({
            "url":url.as_str(),"status":row["status"],"version":row["version"],"redirect":row["redirect"],
            "redirect_url":row["redirect_url"],
            "header_ms":row["header_ms"],"elapsed_ms":row["elapsed_ms"],"content_type":row["headers"]["content-type"],
            "server":row["headers"]["server"],"sample_bytes":row["sample_bytes"],"truncated":row["truncated"]
        }), "measured", "verified");
        self.fragment
            .connect("serves_web", &owner, &website, &observed, 1.0);
        if let Some(message) = text(row, "body_error") {
            self.error(Some(source), "body_error", message);
        }
        let certificate = &row["certificate"];
        if let Some(fingerprint) = text(certificate, "sha256")
            .filter(|value| value.len() == 64 && value.bytes().all(|byte| byte.is_ascii_hexdigit()))
        {
            let cert =
                self.fragment
                    .entity("certificate", &fingerprint.to_ascii_lowercase(), json!({}));
            let observation = self.record(
                &evidence,
                &cert,
                "tls.peer_leaf",
                certificate.clone(),
                "measured",
                if certificate["verification"] == "verified" {
                    "verified"
                } else {
                    "unverified"
                },
            );
            if certificate["verification"] == "verified" {
                self.fragment
                    .connect("presents_certificate", &website, &cert, &observation, 1.0);
                let mut names = std::collections::BTreeSet::new();
                for candidate in array(&certificate["dns_names"]).filter_map(Value::as_str) {
                    let Ok(name) = super::domain(candidate) else {
                        continue;
                    };
                    if self.is_subdomain(&name) && names.insert(name.clone()) {
                        let id = self.named_entity(&name);
                        let signal = self.record(
                            &evidence,
                            &id,
                            "tls.san_name",
                            json!({"name":name}),
                            "measured",
                            "verified",
                        );
                        self.fragment
                            .connect("listed_on_certificate", &id, &cert, &signal, 1.0);
                    }
                }
            }
        } else if certificate.is_object() {
            self.record(
                &evidence,
                &website,
                "tls.peer_leaf",
                certificate.clone(),
                "measured",
                "unverified",
            );
        }
        let advertised = crate::fingerprints::header_indicators(&row["headers"]);
        let generators = crate::fingerprints::generator_indicators(&row["generators"]);
        for indicator in array(&row["technology_indicators"]) {
            let inferred = match (text(indicator, "product"), text(indicator, "evidence")) {
                (Some(product), Some(asset))
                    if array(&row["referenced_resources"])
                        .any(|resource| resource["url"] == asset)
                        || advertised.contains(indicator)
                        || generators.contains(indicator) =>
                {
                    Some(product)
                }
                _ => None,
            };
            if let Some(product) = inferred {
                let technology = self.fragment.entity(
                    "technology",
                    &product.to_ascii_lowercase(),
                    json!({"label":product}),
                );
                let obs = self.record(
                    &evidence,
                    &website,
                    "technology.indicator",
                    indicator.clone(),
                    "inferred",
                    "unverified",
                );
                // Zero denotes no calibrated probability. The underlying asset observation is retained.
                self.fragment
                    .connect("indicates_technology", &website, &technology, &obs, 0.0);
            }
        }
    }
}

pub fn project(
    domain: &str,
    sequence: u64,
    stage: &str,
    status: &str,
    at: &str,
    data: &Value,
) -> Option<Fragment> {
    if !matches!(
        stage,
        "DNS" | "Mail" | "Web" | "Hosting" | "Registration" | "Certificates"
    ) || status == "started"
    {
        return None;
    }
    let mut fragment = Fragment::default();
    let target = fragment.entity("domain", domain, json!({}));
    let mut projection = Projection {
        fragment,
        sequence,
        at,
        collector: stage,
        target,
    };
    match stage {
        "DNS" | "Mail" => projection.dns(data),
        "Web" if data.get("method").is_some() => projection.web(data),
        _ => projection.internet(domain, data),
    }
    if let Some(message) = text(data, "message") {
        projection.error(None, status, message);
    }
    Some(projection.fragment)
}

/// Builds one deterministic referenced snapshot from a consistent storage read.
pub fn snapshot(run: &Value, rows: impl IntoIterator<Item = (Value, Option<Fragment>)>) -> Value {
    let mut combined = Fragment::default();
    let domain = run["domain"].as_str().unwrap_or_default();
    let start = run["started"].as_str().unwrap_or_default();
    let target = combined.entity("domain", domain, json!({}));
    let mut collectors = BTreeMap::<String, Value>::new();
    let mut events = Vec::new();
    let mut last = start.to_owned();
    let mut ended = None;
    let mut input = domain.to_owned();
    for (event, fragment) in rows {
        let (Some(stage), Some(status), Some(at), Some(sequence)) = (
            text(&event, "stage"),
            text(&event, "status"),
            text(&event, "at"),
            event["sequence"].as_u64(),
        ) else {
            continue;
        };
        last = at.into();
        let event_status = if status == "started" {
            "running"
        } else {
            status
        };
        let mut item = json!({"sequence":sequence,"at":at,"kind":format!("lifecycle.{status}"),"status":event_status});
        if stage == "Investigation" {
            if status == "started" {
                if let Some(original) = text(&event["data"], "input") {
                    input = original.into();
                }
            } else {
                ended = Some(last.clone());
                if let Some(message) = text(&event["data"], "message") {
                    combined
                        .errors
                        .push(json!({"code":status,"message":message,"at":at,"retryable":false}));
                }
            }
        } else {
            item["collector_id"] = json!(stage);
            item["attempt"] = json!(1);
            let collector = collectors.entry(stage.into()).or_insert_with(|| {
                json!({
                    "id":stage,"attempts":1,"source_ids":[],"observation_ids":[]
                })
            });
            collector["status"] = json!(event_status);
            if status == "started" {
                collector["started_at"] = json!(at);
            } else {
                collector["ended_at"] = json!(at);
            }
            if let Some(fragment) =
                fragment.or_else(|| project(domain, sequence, stage, status, at, &event["data"]))
            {
                let ids = json!(fragment
                    .observations
                    .iter()
                    .map(|obs| &obs.id)
                    .collect::<Vec<_>>());
                item["observation_ids"] = ids.clone();
                collector["observation_ids"] = ids;
                collector["source_ids"] = json!(fragment.sources.keys().collect::<Vec<_>>());
                combined.merge(fragment);
            } else if let Some(message) = text(&event["data"], "message") {
                combined.errors.push(json!({"collector_id":stage,"code":status,"message":message,"at":at,"retryable":false}));
            }
        }
        events.push(item);
    }
    let mut status = run["status"].as_str().unwrap_or("unavailable");
    if status == "interrupted" {
        for collector in collectors
            .values_mut()
            .filter(|collector| collector["status"] == "running")
        {
            collector["status"] = json!("interrupted");
        }
    }
    if status == "completed"
        && (!combined.errors.is_empty() || collectors.values().any(|c| c["status"] != "completed"))
    {
        status = "partial";
    }
    let mut timestamps = json!({"started_at":start,"exported_at":last});
    if let Some(ended) = ended {
        timestamps["ended_at"] = json!(ended);
    }

    combined.link_observed_web_services();

    // Track observation times without replacing differing source observations.
    let mut seen = BTreeMap::new();
    let mut update_seen = |id: &str, at: &str| {
        let (first, last) = seen
            .entry(id.to_owned())
            .or_insert_with(|| (at.to_owned(), at.to_owned()));
        let order = |stamp: &str| chrono::DateTime::parse_from_rfc3339(stamp).ok();
        if order(at) < order(first) {
            *first = at.into();
        }
        if order(at) > order(last) {
            *last = at.into();
        }
    };
    let times: BTreeMap<_, _> = combined
        .observations
        .iter()
        .map(|obs| (obs.id.as_str(), obs.collected_at.as_str()))
        .collect();
    for observation in &combined.observations {
        update_seen(&observation.entity_id, &observation.collected_at);
    }
    for edge in combined.relationships.values() {
        for evidence in &edge.observation_ids {
            if let Some(at) = times.get(evidence.as_str()) {
                update_seen(&edge.from, at);
                update_seen(&edge.to, at);
            }
        }
    }
    for (id, (first, last)) in seen {
        if let Some(entity) = combined.entities.get_mut(&id) {
            entity.attributes["first_seen"] = json!(first);
            entity.attributes["last_seen"] = json!(last);
        }
    }
    json!({
        "schema_version":"1.0","export_mode":"referenced",
        "investigation":{"id":run["id"],"status":status},
        "target":{"kind":"domain","input":input,"normalized":domain,"entity_id":target},
        "scope":{"mode":"bounded_measurement","policy_version":"legacy-public-domain-v1"},
        "summary":{"description":"Saved investigation evidence"},
        "entities":combined.entities.into_values().collect::<Vec<_>>(),
        "relationships":combined.relationships.into_values().collect::<Vec<_>>(),
        "observations":combined.observations,"evidence":combined.evidence,
        "sources":combined.sources.into_values().collect::<Vec<_>>(),
        "collector_results":collectors.into_values().collect::<Vec<_>>(),
        "events":events,"errors":combined.errors,"limitations":[
            "Normalized evidence covers DNS, Web, registration, CT names and hosting observations.",
            "Raw evidence references point to the local legacy event feed.",
            "Historical TLS leaves without fingerprints remain endpoint observations."
        ],"timestamps":timestamps
    })
}

#[cfg(test)]
mod tests;
