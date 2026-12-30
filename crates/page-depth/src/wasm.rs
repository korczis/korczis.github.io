//! The browser's door: a page's HTML and the policy in, JSON out, through plain memory, so no
//! generated glue is shipped. The names are exported for WebAssembly alone: in a native program an
//! exported `free` replaces the C library's, and the allocator then calls itself for ever.
//! `own` needs the whole site, so the caller passes the built figure.
use crate::{html, kind_of, policy::Policy, Depth};
use serde_json::json;

/// One page as the reader's browser measures it, with what the policy says of it.
pub fn page_json(path: &str, lang: &str, own: usize, site: &str, html: &str, script: &str) -> String {
    let parts = html::read(html);
    let site = site.trim_end_matches('/');
    let outside: Vec<&String> =
        parts.links.iter().filter(|l| l.starts_with("http") && !l.starts_with(&format!("{site}/"))).collect();
    let page = Depth {
        path: path.into(),
        lang: lang.into(),
        kind: kind_of(path, lang),
        words: parts.words.len(),
        own,
        sections: parts.sections,
        sources: outside.len(),
        figures: parts.figures,
        cited: parts.cite.as_deref() == Some(&format!("{site}{path}")),
    };
    let judged = Policy::new(script).and_then(|p| Ok((p.floors(&page.kind)?, p.judge(std::slice::from_ref(&page))?)));
    match judged {
        Ok((floors, findings)) => json!({
            "path": page.path, "kind": page.kind, "words": page.words, "own": page.own, "sections": page.sections,
            "sources": page.sources, "figures": page.figures, "cited": page.cited, "floors": floors,
            "findings": findings.into_iter().filter(|f| f.starts_with(&format!("{path}: "))).collect::<Vec<_>>(),
        }),
        Err(error) => json!({ "error": error }),
    }
    .to_string()
}

/// Memory the caller fills with the request.
#[cfg_attr(target_arch = "wasm32", no_mangle)]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    Box::into_raw(vec![0u8; len].into_boxed_slice()).cast()
}

/// Gives back what [`alloc`] or [`measure_page`] handed out.
///
/// # Safety
/// `at` and `len` are a pair one of them answered, given back once.
#[cfg_attr(target_arch = "wasm32", no_mangle)]
pub unsafe extern "C" fn free(at: *mut u8, len: usize) {
    drop(Box::from_raw(std::ptr::slice_from_raw_parts_mut(at, len)));
}

/// Where an answer lies: its address and its length.
#[repr(C)]
pub struct Answer(pub *const u8, pub usize);

/// Reads the request (JSON: path, lang, own, site, html, policy) at `at` and answers JSON.
///
/// # Safety
/// `at` points at `len` readable bytes.
#[cfg_attr(target_arch = "wasm32", no_mangle)]
pub unsafe extern "C" fn measure_page(at: *const u8, len: usize) -> Answer {
    let answer = match serde_json::from_slice::<serde_json::Value>(std::slice::from_raw_parts(at, len)) {
        Ok(q) => {
            let text = |key: &str| q[key].as_str().unwrap_or_default();
            page_json(text("path"), text("lang"), q["own"].as_u64().unwrap_or(0) as usize, text("site"), text("html"), text("policy"))
        }
        Err(e) => json!({ "error": e.to_string() }).to_string(),
    };
    let bytes = answer.into_bytes().into_boxed_slice();
    let len = bytes.len();
    Answer(Box::into_raw(bytes).cast(), len)
}
