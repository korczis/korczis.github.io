//! What a reader finds in one built page: a single pass over its HTML, inside `<main>` only.
use std::collections::BTreeSet;

/// The parts of one page, before it is compared with the others.
#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub struct Parts {
    pub words: Vec<String>,
    pub sections: usize,
    pub figures: usize,
    pub links: BTreeSet<String>,
    pub cite: Option<String>,
}

/// Elements whose content is not text a reader reads.
const UNREAD: [&str; 2] = ["template", "svg"];
/// Elements whose content is no markup: only their own closing tag ends them.
const RAW: [&str; 2] = ["script", "style"];

fn is_name(b: u8) -> bool {
    b.is_ascii_alphanumeric() || b == b'-' || b == b':'
}

/// The end of a tag that starts at `from`: the first `>` outside a quoted value.
fn tag_end(html: &str, from: usize) -> usize {
    let mut quote = None;
    for (i, b) in html.bytes().enumerate().skip(from) {
        match (quote, b) {
            (None, b'>') => return i,
            (None, b'"' | b'\'') => quote = Some(b),
            (Some(q), b) if q == b => quote = None,
            _ => {}
        }
    }
    html.len()
}

/// The attributes of a tag as (name, raw value).
fn attributes(tag: &str) -> Vec<(&str, &str)> {
    let bytes = tag.as_bytes();
    let mut out = Vec::new();
    let mut i = 0;
    while i < bytes.len() {
        if !(is_name(bytes[i]) || bytes[i] == b'@' || bytes[i] == b'_') {
            i += 1;
            continue;
        }
        let start = i;
        while i < bytes.len() && !matches!(bytes[i], b'=' | b' ' | b'\n' | b'\t' | b'\r' | b'/') {
            i += 1;
        }
        let name = &tag[start..i];
        let mut value = "";
        if bytes.get(i) == Some(&b'=') {
            i += 1;
            if let Some(&q @ (b'"' | b'\'')) = bytes.get(i) {
                let from = i + 1;
                i = bytes[from..].iter().position(|&b| b == q).map_or(bytes.len(), |n| from + n);
                value = &tag[from..i];
                i += 1;
            } else {
                let from = i;
                while i < bytes.len() && !bytes[i].is_ascii_whitespace() {
                    i += 1;
                }
                value = &tag[from..i];
            }
        }
        out.push((name, value));
    }
    out
}

/// Character references: the named ones HTML output uses, and any number.
pub fn decode(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(at) = rest.find('&') {
        out.push_str(&rest[..at]);
        rest = &rest[at..];
        let end = rest.bytes().take(12).position(|b| b == b';');
        let read = end.and_then(|end| {
            let name = &rest[1..end];
            let c = match name {
                "amp" => '&',
                "lt" => '<',
                "gt" => '>',
                "quot" => '"',
                "apos" => '\'',
                "nbsp" => ' ',
                _ => {
                    let digits = name.strip_prefix('#')?;
                    let hex = digits.strip_prefix(['x', 'X']);
                    char::from_u32(match hex {
                        Some(h) => u32::from_str_radix(h, 16).ok()?,
                        None => digits.parse().ok()?,
                    })?
                }
            };
            Some((c, end + 1))
        });
        let (c, skip) = read.unwrap_or(('&', 1));
        out.push(c);
        rest = &rest[skip..];
    }
    out.push_str(rest);
    out
}

fn push_words(text: &str, words: &mut Vec<String>) {
    let text = decode(text);
    words.extend(text.split(|c: char| !c.is_alphanumeric()).filter(|w| !w.is_empty()).map(str::to_lowercase));
}

/// Reads one page. The citation card (`data-colophon`) stands on every page, so nothing in it
/// counts; only the address it cites is kept.
pub fn read(html: &str) -> Parts {
    let mut parts = Parts::default();
    let mut inside = false;
    // An element being left out: its name and how many of that name are open in it.
    let mut out: Option<(String, usize)> = None;
    let mut i = 0;
    while i < html.len() {
        let Some(at) = html[i..].find('<').map(|n| i + n) else {
            if inside && out.is_none() {
                push_words(&html[i..], &mut parts.words);
            }
            break;
        };
        if inside && out.is_none() {
            push_words(&html[i..at], &mut parts.words);
        }
        if html[at..].starts_with("<!--") {
            i = html[at..].find("-->").map_or(html.len(), |n| at + n + 3);
            continue;
        }
        let closing = html[at + 1..].starts_with('/');
        let from = at + 1 + usize::from(closing);
        let len = html.as_bytes()[from..].iter().take_while(|&&b| is_name(b)).count();
        if len == 0 {
            i = at + 1; // a bare "<" in the text
            continue;
        }
        let name = html[from..from + len].to_ascii_lowercase();
        let end = tag_end(html, from + len);
        let tag = &html[from + len..end];
        i = (end + 1).min(html.len());
        if RAW.contains(&name.as_str()) && !closing {
            let close = format!("</{name}");
            let mut rest = html.as_bytes()[i..].windows(close.len());
            i = rest.position(|w| w.eq_ignore_ascii_case(close.as_bytes())).map_or(html.len(), |n| i + n);
            continue;
        }
        if let Some((skipped, depth)) = &mut out {
            if *skipped == name {
                *depth = if closing { *depth - 1 } else { *depth + 1 };
                if *depth == 0 {
                    out = None;
                }
            }
            continue;
        }
        if name == "main" {
            if closing && inside {
                break;
            }
            inside = !closing;
            continue;
        }
        if !inside || closing {
            continue;
        }
        let attrs = attributes(tag);
        let has = |key: &str| attrs.iter().find(|(n, _)| *n == key).map(|(_, v)| *v);
        if has("data-colophon").is_some() {
            parts.cite = has("data-cite").map(decode);
            out = Some((name, 1));
            continue;
        }
        // Text a page quotes from another page of the site belongs to that page: it counts here for
        // nothing, and so it does not take a definition away from the page that gives it.
        if (UNREAD.contains(&name.as_str()) || has("data-quoted").is_some()) && !tag.ends_with('/') {
            out = Some((name, 1));
            continue;
        }
        parts.sections += usize::from(name == "h2");
        parts.figures += usize::from(matches!(name.as_str(), "figure" | "table" | "img") || has("data-viz").is_some());
        if name == "a" {
            if let Some(href) = has("href") {
                parts.links.insert(decode(href));
            }
        }
    }
    parts
}
