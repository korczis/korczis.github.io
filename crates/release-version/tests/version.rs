//! The version as `lean/ReleaseVersion.lean` states it, over generated ones; the site's own policy;
//! and every refusal, through the library and the binary.
use proptest::prelude::*;
use release_version::{next, Level, Version};
use std::{io::Write, process::{Command, Stdio}};

const POLICY: &str = include_str!("../../../data/release-version.rhai");

fn ask(tags: &[&str], commits: &[&str]) -> (String, String) {
    let answer = next(&serde_json::json!({ "tags": tags, "commits": commits }).to_string(), POLICY).unwrap();
    (answer["level"].as_str().unwrap().into(), answer["version"].as_str().unwrap().into())
}

proptest! {
    #[test]
    fn a_level_raises_and_a_higher_one_raises_more(a in 0u32..99, b in 0u32..99, c in 0u32..99) {
        let base = Version(a, b, c);
        let raised: Vec<Version> = Level::ALL.iter().map(|(_, l)| base.raised(*l)).collect();
        prop_assert_eq!(raised[0], base);
        prop_assert!(raised.windows(2).all(|w| w[0] < w[1]));
        prop_assert_eq!(Version::of_tag(&format!("v{base}")), Some(base));
    }
}

#[test]
fn the_sites_policy_reads_the_commits() {
    for (commits, level, version) in [
        (&[][..], "none", "1.9.0"),
        (&["chore(data): refresh", "Merge pull request #1 from a/b\n\nfeat(x): y"], "none", "1.9.0"),
        (&["chore(data): refresh", "fix(a): b"], "patch", "1.9.1"),
        (&["chore(deps): b"], "patch", "1.9.1"),
        (&["no convention at all"], "patch", "1.9.1"),
        (&["Note: feat is only a word"], "patch", "1.9.1"),
        (&["fix(a): b", "feat: c", "docs: d"], "minor", "1.10.0"),
        (&["feat: c", "fix(a)!: b"], "major", "2.0.0"),
        (&["fix(a): b\n\nBREAKING CHANGE: c"], "major", "2.0.0"),
    ] {
        assert_eq!(ask(&["v1.2.0", "v1.9.0"], commits), (level.into(), version.into()), "{commits:?}");
    }
}

#[test]
fn the_highest_version_is_the_base_by_number_and_other_tags_are_no_release() {
    assert_eq!(ask(&["v1.10.0", "v1.9.0", "v2.0", "v1.10.0-rc1", "v01.99.0", "1.99.0", "v1.10.0.1"], &["fix: a"]).1, "1.10.1");
}

#[test]
fn what_cannot_be_told_is_refused_with_its_reason() {
    let one = r#"{"tags":["v1.0.0"],"commits":["fix: a"]}"#;
    for (history, policy, why) in [
        ("{", POLICY, "history: "),
        (r#"{"tags":[1],"commits":[]}"#, POLICY, "history: tags is no list"),
        (r#"{"tags":["v1.0.0"]}"#, POLICY, "history: commits is no list"),
        (r#"{"tags":[],"commits":[]}"#, POLICY, "history: no tag names a version"),
        (one, "fn (", "policy: "),
        (one, "fn other(c) { 1 }", "policy: level: "),
        (one, "fn level(c) { \"huge\" }", "policy: level answers \"huge\""),
        (one, "fn level(c) { loop {} }", "policy: level: "),
    ] {
        let error = next(history, policy).unwrap_err();
        assert!(error.starts_with(why), "{error}");
    }
}

fn run(args: &[&str], stdin: &str) -> (i32, String, String) {
    let mut child = Command::new(env!("CARGO_BIN_EXE_release-version")).args(args).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn().unwrap();
    // A run that refuses its arguments ends before it reads.
    let _ = child.stdin.take().unwrap().write_all(stdin.as_bytes());
    let out = child.wait_with_output().unwrap();
    (out.status.code().unwrap(), String::from_utf8(out.stdout).unwrap(), String::from_utf8(out.stderr).unwrap())
}

#[test]
fn the_binary_prints_the_version_its_time_or_the_reason_it_refuses() {
    let policy = concat!(env!("CARGO_MANIFEST_DIR"), "/../../data/release-version.rhai");
    let history = r#"{"tags":["v1.9.0"],"commits":["feat: a"]}"#;
    let (code, out, _) = run(&[policy], history);
    assert_eq!((code, out.contains("\"version\": \"1.10.0\"")), (0, true));
    let (code, out, _) = run(&[policy, "3"], history);
    assert!(code == 0 && out.trim().parse::<f64>().unwrap() >= 0.0);
    for (args, stdin, why) in [
        (&[][..], "", "usage"),
        (&["/nowhere.rhai"], "", "/nowhere.rhai"),
        (&[policy], "{", "history"),
        (&[policy, "many"], history, "rounds"),
    ] {
        let (code, _, err) = run(args, stdin);
        assert!(code == 2 && err.contains(why), "{err}");
    }
}
