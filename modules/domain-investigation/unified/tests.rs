use super::*;

#[test]
fn mail_and_observed_web_exposure_keep_independent_evidence() {
    let rows = [
        (
            "Mail",
            "completed",
            json!({"observations":[
                {"name":"_dmarc.example.com","source":"Resolver","outcome":"answered",
                "answers":[{"name":"_dmarc.example.com.","type":16,"data":"v=DMARC1; p=none"}]},
                {"name":"_mta-sts.example.com","source":"Resolver","outcome":"nxdomain","rcode":3},
                {"name":"_smtp._tls.example.com","source":"Resolver","outcome":"query_failed","message":"timeout"}
            ]}),
        ),
        (
            "Web",
            "completed",
            json!({"method":"Direct HTTP","https":{"chain":[{"source":"https://example.com/","status":403}]},
            "http":{"message":"connection refused"}}),
        ),
    ];
    let snapshot = build("completed", &rows, true);
    assert_eq!(snapshot, build("completed", &rows, false));
    let services: Vec<_> = array(&snapshot["entities"])
        .filter(|entity| entity["kind"] == "service")
        .collect();
    assert_eq!(services.len(), 1);
    assert_eq!(services[0]["attributes"]["port"], 443);
    for (target, kind) in [
        ("mail_policy:_dmarc.example.com", "publishes_mail_policy"),
        ("service:https://example.com", "observed_web_service"),
    ] {
        assert!(
            array(&snapshot["relationships"]).any(|edge| edge["to"] == target
                && edge["kind"] == kind
                && !edge["observation_ids"][0].is_null())
        );
    }
    assert!(!array(&snapshot["relationships"])
        .any(|edge| edge["to"] == "mail_policy:_mta-sts.example.com"));
    assert!(array(&snapshot["errors"]).any(|error| error["collector_id"] == "Mail"));
}

#[test]
fn canonical_name_merges_tls_dns_and_ct_into_one_entity() {
    let data = [
        (
            "Certificates",
            "completed",
            json!({"names":{"www.example.com":{"certificate_id":42}}}),
        ),
        (
            "DNS",
            "completed",
            json!({"observations":[{"name":"example.com","source":"Fixture resolver","outcome":"answered","answers":[{"name":"example.com","type":5,"data":"www.example.com."},{"name":"www.example.com","type":28,"data":"2001:db8:0:0::1"}]}]}),
        ),
        (
            "Web",
            "completed",
            json!({"method":"Direct HTTP","https":{"chain":[{"source":"https://example.com","status":200,"certificate":{"sha256":"a".repeat(64),"verification":"verified","dns_names":["www.example.com","*.example.com","outside.com"]}}]}}),
        ),
    ];
    let snapshot = build("completed", &data, true);
    assert_eq!(snapshot, build("completed", &data, false));
    let id = "domain:www.example.com";
    assert_eq!(
        array(&snapshot["entities"])
            .filter(|entity| entity["id"] == id)
            .count(),
        1
    );
    assert!(array(&snapshot["observations"])
        .any(|item| item["entity_id"] == id && item["kind"] == "ct.name"));
    assert!(array(&snapshot["observations"])
        .any(|item| item["entity_id"] == id && item["kind"] == "tls.san_name"));
    assert!(array(&snapshot["relationships"])
        .any(|edge| edge["from"] == id && edge["to"] == "ip:2001:db8::1"));
    assert!(!array(&snapshot["entities"]).any(|entity| entity["key"] == "outside.com"));
}

#[test]
fn internet_snapshot_keeps_public_sources_and_distinguishes_history() {
    let data = [
        (
            "Certificates",
            "completed",
            json!({"names":{"www.example.com":{"certificate_id":42},"outside.com":{"certificate_id":7}}}),
        ),
        (
            "Registration",
            "completed",
            json!({"source":"https://registry.example.com","queried_domain":"example.com","record":{"status":["active"]}}),
        ),
        (
            "Hosting",
            "completed",
            json!({"records":[{"ip":"2001:db8::1","routing":{"response":{"data":{"asns":[64496]}}},"geo":{"record":{"latitude":1}}}]}),
        ),
    ];
    let snapshot = build("completed", &data, true);
    assert_eq!(snapshot, build("completed", &data, false));
    assert!(array(&snapshot["entities"]).any(|entity| entity["id"] == "asn:AS64496"));
    assert!(!array(&snapshot["entities"]).any(|entity| entity["key"] == "outside.com"));
    assert!(array(&snapshot["observations"])
        .any(|obs| obs["kind"] == "ct.name" && obs["provenance"] == "historical"));
    assert!(array(&snapshot["observations"]).any(|obs| obs["classification"] == "estimated"));
}

const AT: &str = "2026-11-30T12:00:00Z";

fn dns_fixture() -> Value {
    let records = json!([
        {"name":"EXAMPLE.COM.","type":1,"TTL":120,"data":"192.0.2.1"},
        {"name":"example.com.","type":1,"TTL":180,"data":"192.0.2.2"},
        {"name":"example.com.","type":28,"TTL":60,"data":"2001:0db8:0:0::1"},
        {"name":"www.example.com.","type":5,"TTL":120,"data":"EXAMPLE.COM."},
        {"name":"example.com.","type":15,"TTL":300,"data":"10 mail.example.com."},
        {"name":"example.com.","type":2,"TTL":300,"data":"ns.example.com."},
        {"name":"example.com.","type":16,"TTL":300,"data":"v=spf1 -all"},
        {"name":"example.com.","type":6,"TTL":300,"data":"ns.example.com. help.example.com. 1 2 3 4 5"}
    ]);
    json!({"observations":[
        {"name":"example.com","type":"A","outcome":"answered","source":"First resolver","at":AT,"answers":records,"raw_response":{"Status":0,"Answer":records}},
        {"name":"EXAMPLE.COM.","type":"A","outcome":"answered","source":"Second resolver","answers":[
            {"name":"example.com","type":1,"TTL":15,"data":"192.0.2.1"}
        ]},
        {"name":"example.com","type":"CAA","outcome":"nxdomain","rcode":3,"source":"Second resolver"},
        {"name":"example.com","type":"MX","outcome":"resolver_error","rcode":2,"source":"Second resolver"},
        {"name":"example.com","type":"AAAA","outcome":"query_failed","message":"request timed out","source":"Second resolver"}
    ]})
}

fn web_fixture() -> Value {
    json!({"method":"Direct HTTP","http":{"chain":[{"source":"http://example.com/","status":301,"redirect":"followed","redirect_url":"https://example.com/"}],
        "followup_error":"TLS connection timed out"},
        "https":{"chain":[{
            "source":"https://example.com/","status":200,"at":AT,"header_ms":30,
            "headers":{"content-type":["text/html"],"server":["example-server"]},
            "certificate":{"sha256":"a".repeat(64),"verification":"verified","san":["example.com"],"issuer":"fixture","subject":"example.com"},
            "referenced_resources":[{"url":"https://example.com/wp-content/script.js","type":"script"}],
            "technology_indicators":[{"product":"WordPress","evidence":"https://example.com/wp-content/script.js","confidence":"indicative"},
                {"product":"Unsupported","evidence":"missing"}]
        }]},
        "robots":{"message":"TLS trust error: certificate rejected"}
    })
}

fn build(status: &str, collector_rows: &[(&str, &str, Value)], dual: bool) -> Value {
    let run = json!({"id":"test-run","domain":"example.com","started":AT,"status":status});
    let mut rows = vec![(
        json!({"sequence":1,"stage":"Investigation","status":"started","at":AT,"data":{"input":"Example.COM."}}),
        None,
    )];
    for (stage, state, data) in collector_rows {
        let sequence = rows.len() as u64 + 1;
        let mut event =
            json!({"sequence":sequence,"stage":stage,"status":state,"at":AT,"data":data});
        let fragment = if dual {
            project("example.com", sequence, stage, state, AT, data).map(|fragment| {
                event.as_object_mut().unwrap().remove("data");
                serde_json::from_value(serde_json::to_value(fragment).unwrap()).unwrap()
            })
        } else {
            None
        };
        rows.push((event, fragment));
    }
    rows.push((
        json!({"sequence":rows.len()+1,"stage":"Investigation","status":status,"at":AT}),
        None,
    ));
    snapshot(&run, rows)
}

#[test]
fn dual_write_parity_preserves_dns_conflicts_http_tls_and_asset_evidence() {
    let fixtures = [
        ("DNS", "completed", dns_fixture()),
        ("Web", "completed", web_fixture()),
    ];
    let stored = build("completed", &fixtures, true);
    assert_eq!(
        stored.to_string(),
        build("completed", &fixtures, false).to_string()
    );
    assert_eq!(stored["target"]["input"], "Example.COM.");
    assert_eq!(stored["investigation"]["status"], "partial");
    let ids: Vec<_> = array(&stored["entities"])
        .map(|e| e["id"].as_str().unwrap())
        .collect();
    for id in [
        "domain:example.com",
        "ip:2001:db8::1",
        "ip:192.0.2.2",
        "technology:wordpress",
    ] {
        assert!(ids.contains(&id));
    }
    let edge = array(&stored["relationships"])
        .find(|edge| edge["to"] == "ip:192.0.2.1")
        .unwrap();
    let supporting: Vec<_> = array(&edge["observation_ids"]).collect();
    assert_eq!(supporting.len(), 2);
    let records: Vec<_> = array(&stored["observations"])
        .filter(|obs| supporting.contains(&&obs["id"]))
        .collect();
    assert_eq!(records[0]["normalized"]["TTL"], 120);
    assert_eq!(records[1]["normalized"]["TTL"], 15);
    assert_ne!(records[0]["source_id"], records[1]["source_id"]);
    assert_eq!(records[0]["collected_at"], AT);
    for kind in [
        "resolves_to",
        "aliases",
        "mail_exchange",
        "name_server",
        "serves_web",
        "presents_certificate",
        "indicates_technology",
    ] {
        assert!(array(&stored["relationships"]).any(|edge| edge["kind"] == kind));
    }
    assert!(array(&stored["observations"]).any(|obs| obs["normalized"]["outcome"] == "nxdomain"));
    assert!(array(&stored["observations"]).any(|obs| obs["normalized"]["redirect"] == "followed"));
    assert!(array(&stored["observations"])
        .any(|obs| obs["kind"] == "tls.peer_leaf" && obs["verification"] == "verified"));
    assert!(array(&stored["observations"])
        .any(|obs| obs["kind"] == "technology.indicator" && obs["classification"] == "inferred"));
    assert!(!ids.contains(&"technology:unsupported"));
    for edge in array(&stored["relationships"]) {
        assert!(
            ids.contains(&edge["from"].as_str().unwrap())
                && ids.contains(&edge["to"].as_str().unwrap())
        );
        for id in array(&edge["observation_ids"]) {
            assert!(array(&stored["observations"]).any(|observation| observation["id"] == *id));
        }
    }
    let fixture = dns_fixture();
    let evidence = array(&stored["evidence"])
        .find(|record| record["id"] == "event:2#/observations/0")
        .unwrap();
    assert_eq!(
        evidence["sha256"],
        digest(fixture["observations"][0].to_string().as_bytes())
    );
}

#[test]
fn lifecycle_retains_completed_siblings_and_cancellation() {
    let good_dns =
        json!({"observations":[{"name":"example.com","source":"resolver","outcome":"no_data"}]});
    let good_web = json!({"method":"Direct HTTP","http":{"chain":[{"source":"http://example.com/","status":200}]}});
    let failed = json!({"message":"fixture timeout"});
    let all_completed: Vec<_> = crate::STAGES
        .iter()
        .map(|&stage| {
            let data = match stage {
                "DNS" => good_dns.clone(),
                "Web" => good_web.clone(),
                _ => json!({}),
            };
            (stage, "completed", data)
        })
        .collect();
    let complete = build("completed", &all_completed, true);
    assert_eq!(complete["investigation"]["status"], "completed");
    assert_eq!(
        array(&complete["collector_results"]).count(),
        crate::STAGES.len()
    );
    for (dns_status, dns_data, web_status, web_data, run_status, expected, evidence_count) in [
        (
            "completed",
            &good_dns,
            "completed",
            &good_web,
            "completed",
            "completed",
            2,
        ),
        (
            "completed",
            &good_dns,
            "unavailable",
            &failed,
            "completed",
            "partial",
            1,
        ),
        (
            "unavailable",
            &failed,
            "completed",
            &good_web,
            "completed",
            "partial",
            1,
        ),
        (
            "completed",
            &good_dns,
            "cancelled",
            &failed,
            "cancelled",
            "cancelled",
            1,
        ),
    ] {
        let snapshot = build(
            run_status,
            &[
                ("DNS", dns_status, dns_data.clone()),
                ("Web", web_status, web_data.clone()),
            ],
            true,
        );
        assert_eq!(snapshot["investigation"]["status"], expected);
        assert_eq!(array(&snapshot["observations"]).count(), evidence_count);
    }
}
