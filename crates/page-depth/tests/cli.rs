//! The gate as it is run: a small built site, judged, reported and refused through the binary.
use std::{env, fs, path::PathBuf, process::Command};

const POLICY: &str = "fn floors(kind) { #{ words: 2 } } fn exempt() { #{} }";

struct Site(PathBuf);

impl Site {
    /// A site of `/` and `/a/`, whose second page has the given text.
    fn new(name: &str, text: &str) -> Self {
        let dir = env::temp_dir().join(format!("page-depth-{name}-{}", std::process::id()));
        fs::create_dir_all(dir.join("a")).unwrap();
        fs::write(dir.join("sitemap.xml"), "<urlset><url><loc>https://a.test/a/</loc></url><url><loc>https://a.test/</loc></url></urlset>").unwrap();
        for (path, text) in [("", "the first page"), ("a/", text)] {
            let html = format!("<html lang=\"en\"><main>{text}<i data-colophon data-cite=\"https://a.test/{path}\"></i></main></html>");
            fs::write(dir.join(path).join("index.html"), html).unwrap();
        }
        fs::write(dir.join("policy.rhai"), POLICY).unwrap();
        Self(dir)
    }

    fn run(&self, args: &[&str]) -> (Option<i32>, String, String) {
        let policy = self.0.join("policy.rhai");
        let out = Command::new(env!("CARGO_BIN_EXE_page-depth")).arg(&self.0).args(["--policy", policy.to_str().unwrap()]).args(args).output().unwrap();
        (out.status.code(), String::from_utf8(out.stdout).unwrap(), String::from_utf8(out.stderr).unwrap())
    }
}

impl Drop for Site {
    fn drop(&mut self) {
        fs::remove_dir_all(&self.0).unwrap();
    }
}

#[test]
fn a_site_that_meets_its_floors_passes_and_is_reported() {
    let site = Site::new("pass", "two words");
    let (json, own) = (site.0.join("kinds.json"), site.0.join("own.json"));
    let (code, out, _) = site.run(&["--json", json.to_str().unwrap(), "--own", own.to_str().unwrap()]);
    assert_eq!(code, Some(0));
    assert!(out.contains("depth: 2 pages, 0 finding(s), PASS"), "{out}");
    assert!(fs::read_to_string(&json).unwrap().contains("\"least\": 2"));
    let list = json.to_str().unwrap();
    assert_eq!(site.run(&["--check", list]).0, Some(0));
    fs::write(&json, "{\"a\": {\"floors\": {\"words\": 1}}}").unwrap();
    assert!(site.run(&["--check", list]).2.contains("lists other kinds or floors"));
    fs::write(&json, "{").unwrap();
    assert_eq!(site.run(&["--check", list]).0, Some(2));
    assert_eq!(fs::read_to_string(own).unwrap(), "{\"/\":0,\"/a/\":0}");
}

#[test]
fn a_stub_is_refused_by_name_and_only_reported_before_the_gate() {
    let site = Site::new("stub", "one");
    let (code, out, err) = site.run(&[]);
    assert_eq!((code, err.as_str()), (Some(1), "✗ /a/: 1 words, at least 2\n"));
    assert!(out.contains("1 finding(s), FAIL"));
    let (code, out, err) = site.run(&["--report-only"]);
    assert_eq!((code, out.as_str(), err.as_str()), (Some(0), "depth: 2 pages measured\n", ""));
}

#[test]
fn what_it_cannot_judge_ends_with_two() {
    let site = Site::new("cannot", "two words");
    for (args, said) in [(vec!["--nope"], "unknown flag --nope"), (vec!["b"], "unexpected b"), (vec!["--own"], "usage:"), (vec!["--json"], "usage:"), (vec!["--policy"], "usage:"), (vec!["--check"], "usage:"), (vec!["--check", "/no/file"], "/no/file: "),
        (vec!["--policy", "/no/policy"], "/no/policy: "), (vec!["--json", "/no/file"], "/no/file: "), (vec!["--own", "/no/file"], "/no/file: ")] {
        let (code, _, err) = site.run(&args);
        assert_eq!(code, Some(2), "{args:?}");
        assert!(err.contains(said), "{args:?}: {err}");
    }
    assert_eq!(site.run(&["--help"]).0, Some(0));
    let refused = |said: &str| { let (code, _, err) = site.run(&[]); assert_eq!(code, Some(2)); assert!(err.contains(said), "{err}"); };
    fs::write(site.0.join("a/index.html"), "<html><main></main></html>").unwrap();
    refused("/a/ states no language");
    fs::remove_file(site.0.join("a/index.html")).unwrap();
    refused("a/index.html: ");
    fs::write(site.0.join("sitemap.xml"), "<loc>https://a.test/</loc><loc>https://elsewhere.test/b/</loc>").unwrap();
    refused("is not under https://a.test");
    fs::write(site.0.join("sitemap.xml"), "").unwrap();
    refused("the sitemap lists no page");
    fs::remove_file(site.0.join("sitemap.xml")).unwrap();
    refused("sitemap.xml: ");
}
