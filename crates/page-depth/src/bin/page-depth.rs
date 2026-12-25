//! The gate `depth`: every page the built sitemap lists meets the floors of its kind.
//!
//! usage: page-depth <built site> [--policy <rhai>] [--json <file>] [--check <file>] [--own <file>] [--report-only]
//!   --policy  the floors and exemptions (default data/page-depth.rhai)
//!   --json    also write what each kind of page has: how many, the least and the median of each part
//!   --check   the file --json wrote lists the kinds and floors of this build
//!   --own     also write the own text of every page (path -> words), which the browser cannot count
//!   --report-only  print and write, but judge nothing: the build, before the gate
//! Exit 0: every page meets them; 1: findings, one a line; 2: it could not judge.
use page_depth::{measure, policy::Policy, policy::PARTS, Depth, Page};
use serde_json::{json, Map, Value};
use std::{collections::BTreeMap, env, fs, path::Path, process::ExitCode};

const USAGE: &str = "usage: page-depth <built site> [--policy <rhai>] [--json <file>] [--check <file>] [--own <file>] [--report-only]";

/// The pages of the sitemap: (path, language, HTML). The language is the page's own `lang`.
fn read_site(dir: &Path) -> Result<(String, Vec<(String, String, String)>), String> {
    let file = dir.join("sitemap.xml");
    let sitemap = fs::read_to_string(&file).map_err(|e| format!("{}: {e}", file.display()))?;
    let locs: Vec<&str> = sitemap.split("<loc>").skip(1).filter_map(|s| s.split("</loc>").next()).collect();
    let first = locs.iter().min_by_key(|l| l.len()).ok_or("the sitemap lists no page")?;
    let site = first.trim_end_matches('/').to_string();
    let pages = locs.iter().map(|loc| {
        let path = loc.strip_prefix(&site).ok_or(format!("{loc} is not under {site}"))?;
        let file = dir.join(path.trim_matches('/')).join("index.html");
        let html = fs::read_to_string(&file).map_err(|e| format!("{}: {e}", file.display()))?;
        let lang = html.split_once("<html lang=\"").and_then(|(_, r)| r.split_once('"')).map(|(l, _)| l.to_string());
        Ok((path.to_string(), lang.ok_or(format!("{path} states no language"))?, html))
    });
    Ok((site.clone(), pages.collect::<Result<_, String>>()?))
}

fn summary(rows: &[Depth], policy: &Policy) -> Result<Value, String> {
    let mut kinds: BTreeMap<&str, Vec<&Depth>> = BTreeMap::new();
    for row in rows {
        kinds.entry(&row.kind).or_default().push(row);
    }
    let mut out = Map::new();
    for (kind, rows) in kinds {
        let mut parts = Map::new();
        for part in PARTS {
            let mut values: Vec<usize> = rows.iter().map(|r| match part {
                "words" => r.words, "own" => r.own, "sections" => r.sections, "sources" => r.sources, _ => r.figures,
            }).collect();
            values.sort_unstable();
            parts.insert(part.into(), json!({ "least": values[0], "median": values[values.len() / 2] }));
        }
        out.insert(kind.into(), json!({ "pages": rows.len(), "parts": parts, "floors": policy.floors(kind)? }));
    }
    Ok(Value::Object(out))
}

/// The kinds of a summary with their floors: what a page showing it must not have wrong.
fn floors_of(summary: &Value) -> Vec<(&String, &Value)> {
    summary.as_object().into_iter().flatten().map(|(kind, of)| (kind, &of["floors"])).collect()
}

fn run() -> Result<bool, String> {
    let (mut dir, mut policy, mut json, mut check, mut own) = (None, "data/page-depth.rhai".to_string(), None, None, None);
    let mut report_only = false;
    let mut args = env::args().skip(1);
    while let Some(arg) = args.next() {
        match arg.as_str() {
            "--help" | "-h" => { println!("{USAGE}"); return Ok(true); }
            "--report-only" => report_only = true,
            "--own" => own = Some(args.next().ok_or(USAGE)?),
            "--policy" => policy = args.next().ok_or(USAGE)?,
            "--check" => check = Some(args.next().ok_or(USAGE)?),
            "--json" => json = Some(args.next().ok_or(USAGE)?),
            flag if flag.starts_with('-') => return Err(format!("unknown flag {flag}\n{USAGE}")),
            _ if dir.is_none() => dir = Some(arg),
            _ => return Err(format!("unexpected {arg}\n{USAGE}")),
        }
    }
    let (site, files) = read_site(Path::new(&dir.ok_or(USAGE)?))?;
    let script = fs::read_to_string(&policy).map_err(|e| format!("{policy}: {e}"))?;
    let policy = Policy::new(&script)?;
    let pages: Vec<Page> = files.iter().map(|(path, lang, html)| Page { path, lang, html }).collect();
    let rows = measure(&pages, &site);
    let kinds = summary(&rows, &policy)?;
    if let Some(file) = json {
        fs::write(&file, format!("{kinds:#}\n")).map_err(|e| format!("{file}: {e}"))?;
    }
    if let Some(file) = own {
        let map: Map<String, Value> = rows.iter().map(|r| (r.path.clone(), r.own.into())).collect();
        fs::write(&file, Value::Object(map).to_string()).map_err(|e| format!("{file}: {e}"))?;
    }
    if report_only {
        println!("depth: {} pages measured", rows.len());
        return Ok(true);
    }
    let mut findings = policy.judge(&rows)?;
    if let Some(file) = check {
        let text = fs::read_to_string(&file).map_err(|e| format!("{file}: {e}"))?;
        let shown: Value = serde_json::from_str(&text).map_err(|e| format!("{file}: {e}"))?;
        if floors_of(&shown) != floors_of(&kinds) {
            findings.push(format!("{file}: lists other kinds or floors than this build; run npm run depth"));
        }
    }
    for finding in &findings {
        eprintln!("✗ {finding}");
    }
    for (kind, of) in kinds.as_object().into_iter().flatten() {
        let least: Vec<String> = PARTS.iter().map(|p| format!("{} {p}", of["parts"][*p]["least"])).collect();
        println!("  {kind:<13} {:>4} pages, at least {}", of["pages"], least.join(", "));
    }
    println!("depth: {} pages, {} finding(s), {}", rows.len(), findings.len(), if findings.is_empty() { "PASS" } else { "FAIL" });
    Ok(findings.is_empty())
}

fn main() -> ExitCode {
    match run() {
        Ok(true) => ExitCode::SUCCESS,
        Ok(false) => ExitCode::from(1),
        Err(error) => { eprintln!("page-depth: {error}"); ExitCode::from(2) }
    }
}
