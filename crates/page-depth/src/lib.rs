//! How deep each page of a built site is (rule `project.pages-are-papers`): the parts a paper has,
//! counted where a reader finds them, and judged by a policy in Rhai.
//!
//! Repeated text cannot raise a page: a word is its own only when no run of [`RUN`] words over it
//! stands on more than [`SHARED`] pages of the language. `lean/PageDepth.lean` proves of this
//! definition that a word of a repeated run is never counted, whatever stands around it, and that
//! another page added to the site never raises one that was there.
pub mod html;
pub mod policy;
pub mod wasm;

use std::collections::{HashMap, HashSet};

pub const RUN: usize = 5;
pub const SHARED: usize = 2;

/// One page of the built site: its path (`/cs/blog/x/`), its language and its HTML.
pub struct Page<'a> {
    pub path: &'a str,
    pub lang: &'a str,
    pub html: &'a str,
}

/// What the policy judges.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Depth {
    pub path: String,
    pub lang: String,
    pub kind: String,
    pub words: usize,
    pub own: usize,
    pub sections: usize,
    pub sources: usize,
    pub figures: usize,
    pub cited: bool,
}

/// The kind of a page: the first part of its path after the language, `home` for the first page.
pub fn kind_of(path: &str, lang: &str) -> String {
    let mut parts = path.split('/').filter(|p| !p.is_empty()).peekable();
    parts.next_if_eq(&lang);
    parts.next().unwrap_or("home").to_string()
}

/// Every run of [`RUN`] words as one number, exactly: each distinct run gets its own.
fn number<'w>(words: &'w [String], seen: &mut HashMap<&'w [String], u32>) -> Vec<u32> {
    words
        .windows(RUN)
        .map(|run| {
            let next = seen.len() as u32;
            *seen.entry(run).or_insert(next)
        })
        .collect()
}

/// Measures every page against the others of its language. `site` is the address the site has.
pub fn measure(pages: &[Page], site: &str) -> Vec<Depth> {
    let read: Vec<html::Parts> = pages.iter().map(|p| html::read(p.html)).collect();
    let mut numbers: HashMap<&str, HashMap<&[String], u32>> = HashMap::new();
    let runs: Vec<Vec<u32>> =
        pages.iter().zip(&read).map(|(p, r)| number(&r.words, numbers.entry(p.lang).or_default())).collect();
    let mut on: HashMap<(&str, u32), usize> = HashMap::new();
    for (page, runs) in pages.iter().zip(&runs) {
        for run in runs.iter().collect::<HashSet<_>>() {
            *on.entry((page.lang, *run)).or_default() += 1;
        }
    }
    let site = format!("{}/", site.trim_end_matches('/'));
    pages
        .iter()
        .zip(&read)
        .zip(&runs)
        .map(|((page, parts), runs)| {
            // Every word, less those a repeated run covers; a page shorter than one run has none.
            let mut own = if runs.is_empty() { 0 } else { parts.words.len() };
            let mut covered = 0; // the first word no repeated run has taken yet
            for (i, run) in runs.iter().enumerate() {
                if on[&(page.lang, *run)] > SHARED {
                    own -= i + RUN - covered.max(i);
                    covered = i + RUN;
                }
            }
            let outside = |l: &&String| (l.starts_with("https://") || l.starts_with("http://")) && !l.starts_with(&site);
            Depth {
                path: page.path.to_string(),
                lang: page.lang.to_string(),
                kind: kind_of(page.path, page.lang),
                words: parts.words.len(),
                own,
                sections: parts.sections,
                sources: parts.links.iter().filter(outside).count(),
                figures: parts.figures,
                cited: parts.cite.as_deref() == Some(&format!("{site}{}", page.path.trim_start_matches('/'))),
            }
        })
        .collect()
}
