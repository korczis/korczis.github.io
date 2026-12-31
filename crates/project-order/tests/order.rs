//! The order as `lean/ProjectOrder.lean` states it, over generated lists; the site's own policy; and
//! every refusal, through the library and the binary.
use project_order::{arrange, order};
use proptest::prelude::*;
use std::{io::Write, process::{Command, Stdio}};

const POLICY: &str = "fn points(p) { p.n } fn last() { #{ \"z\": \"it divides readers\" } }";

fn names(facts: &str, policy: &str) -> Vec<String> {
    arrange(facts, policy).unwrap()["projects"].as_array().unwrap().iter().map(|p| p["name"].as_str().unwrap().into()).collect()
}

proptest! {
    #[test]
    fn the_last_ones_end_the_list_and_points_never_rise(rows in prop::collection::vec((any::<bool>(), 0u8..9), 0..40)) {
        let given: Vec<(usize, bool, u8)> = rows.iter().enumerate().map(|(i, (l, p))| (i, *l, *p)).collect();
        let out = order(given.clone(), |r| r.1, |r| f64::from(r.2));
        for w in out.windows(2) {
            prop_assert!(!w[0].1 || w[1].1, "one that is not last stands after a last one");
            prop_assert!(w[0].1 != w[1].1 || w[0].2 > w[1].2 || (w[0].2 == w[1].2 && w[0].0 < w[1].0));
        }
        let mut back = out;
        back.sort_unstable();
        prop_assert_eq!(back, given);
    }
}

#[test]
fn more_points_stand_first_and_a_last_one_after_all() {
    let facts = r#"[{"name":"a","n":1},{"name":"z","n":99},{"name":"b","n":2.5},{"name":"c","n":1}]"#;
    assert_eq!(names(facts, POLICY), ["b", "a", "c", "z"]);
}

#[test]
fn the_sites_policy_puts_finished_work_first_and_what_divides_readers_last() {
    let policy = include_str!("../../../data/project-order.rhai");
    let project = |name: &str, on: bool, n: u8| format!(r#"{{"name":"{name}","featured":{on},"live":{on},"verified":{on},"selected":{on},"spotlight":{on},"supervised":{on},"confident":{on},"highlights":{n},"posts":{n}}}"#);
    let facts = format!("[{},{},{}]", project("weaponized", true, 9), project("a-sketch", false, 0), project("finished", true, 9));
    assert_eq!(names(&facts, policy), ["finished", "a-sketch", "weaponized"]);
}

#[test]
fn what_cannot_be_ordered_is_refused_with_its_reason() {
    for (facts, policy, why) in [
        ("[]", "fn (", "policy: "),
        ("[]", "fn points(p) { 1 }", "policy: last: "),
        ("[]", "fn last() { 1 }", "policy: last answers another type"),
        ("[]", "fn last() { #{ a: \" \" } }", "policy: last: a has no reason"),
        ("{", POLICY, "facts: "),
        ("[{}]", POLICY, "facts: a project without a name"),
        (r#"[{"name":"a","n":"x"}]"#, POLICY, "policy: points of a are no number"),
        (r#"[{"name":"a"}]"#, "fn last() { #{} } fn points(p) { while true {} }", "policy: points: "),
        (r#"[{"name":"a"}]"#, "fn last() { #{} } fn points(p) { import \"x\" as x; 1 }", "policy: points: "),
    ] {
        let e = arrange(facts, policy).unwrap_err();
        assert!(e.starts_with(why), "{policy}: {e}");
    }
}

fn binary(args: &[&str], facts: &[u8]) -> (Option<i32>, String, String) {
    let mut child = Command::new(env!("CARGO_BIN_EXE_project-order"))
        .args(args).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn().unwrap();
    // A run refused before it reads closes the pipe.
    let _ = child.stdin.take().unwrap().write_all(facts);
    let out = child.wait_with_output().unwrap();
    (out.status.code(), String::from_utf8(out.stdout).unwrap(), String::from_utf8(out.stderr).unwrap())
}

#[test]
fn the_binary_orders_times_and_refuses() {
    let policy = concat!(env!("CARGO_MANIFEST_DIR"), "/../../data/project-order.rhai");
    let (code, out, _) = binary(&[policy], b"[]");
    assert_eq!(code, Some(0));
    assert!(out.contains("\"projects\": []"), "{out}");
    let (code, out, _) = binary(&[policy, "3"], b"[]");
    assert_eq!(code, Some(0));
    assert!(out.trim().parse::<f64>().unwrap() > 0.0);
    for (args, facts, why) in [
        (&[][..], &b""[..], "usage"), (&["/nowhere.rhai"], b"", "/nowhere.rhai"), (&[policy], b"\xff", "facts: "),
        (&[policy], b"{", "facts: "), (&[policy, "x"], b"[]", "rounds: "),
    ] {
        let (code, _, err) = binary(args, facts);
        assert_eq!(code, Some(2));
        assert!(err.contains(why), "{err}");
    }
}
