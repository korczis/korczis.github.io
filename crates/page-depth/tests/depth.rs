//! The measurement and the policy (rule `project.pages-are-papers`): examples a reader can check by
//! hand, the definition the Lean proofs are about, and every refusal on a page that must be refused.
use page_depth::{html, kind_of, measure, policy::Policy, wasm::page_json, Depth, Page, RUN, SHARED};
use proptest::prelude::*;

const SITE: &str = "https://a.test";
const POLICY: &str = "fn floors(kind) { if kind == \"thin\" { #{ own: 1 } } else { #{ own: 3, sections: 1 } } } fn exempt() { #{} }";

fn page(body: &str) -> String {
    format!("<html lang=\"en\"><nav>not read</nav><main id=\"m\">{body}</main><footer>nor this</footer></html>")
}

fn words(text: &str) -> Vec<String> {
    html::read(&page(text)).words
}

/// `own` exactly as `lean/PageDepth.lean` defines it, with no shortcut.
fn own_by_definition(site: &[Vec<String>], page: &[String]) -> usize {
    let runs = |p: &[String]| -> Vec<Vec<String>> { p.windows(RUN).map(<[String]>::to_vec).collect() };
    let shared = |r: &Vec<String>| site.iter().filter(|p| runs(p).contains(r)).count();
    let of = runs(page);
    let over = |j: usize| of.iter().enumerate().filter(move |(i, _)| *i <= j && j < i + RUN);
    (0..page.len()).filter(|&j| over(j).count() > 0 && over(j).all(|(_, r)| shared(r) <= SHARED)).count()
}

fn measured(texts: &[Vec<String>]) -> Vec<Depth> {
    let html: Vec<String> = texts.iter().map(|t| page(&t.join(" "))).collect();
    let paths: Vec<String> = (0..texts.len()).map(|i| format!("/p{i}/")).collect();
    let pages: Vec<Page> = html.iter().zip(&paths).map(|(html, path)| Page { path, lang: "en", html }).collect();
    measure(&pages, SITE)
}

#[test]
fn reads_what_a_reader_reads() {
    let parts = html::read(&page(
        "Tom &amp; Jan&#269;a <!-- <h2>no</h2> --><h2 class='x'>A</h2><script>var h2 = '<h2>';</script><svg><g/><text>drawn</text></svg>\
         <p title=\"a > b\">caf&#xE9; &bogus; 1 < 2</p><img src=x><table><tr><td>cell</td></tr></table><div data-viz=\"flow\"></div>\
         <a href='https://b.test/?a=1&amp;b=2'>out</a><a href=https://b.test/c>c</a><a>none</a>",
    ));
    assert_eq!(parts.words, ["tom", "janča", "a", "café", "bogus", "1", "2", "cell", "out", "c", "none"]);
    assert_eq!((parts.sections, parts.figures), (1, 3));
    assert_eq!(parts.links.iter().map(String::as_str).collect::<Vec<_>>(), ["https://b.test/?a=1&b=2", "https://b.test/c"]);
    assert_eq!(parts.cite, None);
}

#[test]
fn broken_html_ends_and_never_panics() {
    for body in ["", "<", "<main>", "<main><a href=\"x", "<main>text", "<main><!-- open", "<main><svg><p>x", "<main>&#x110000; &#; & &toolongtobeaname;"] {
        html::read(body);
    }
    assert_eq!(html::read("<main>open text").words, ["open", "text"]);
    assert_eq!(html::read("no main at all").words, Vec::<String>::new());
    assert_eq!(html::decode("&#x110000;&lt;&gt;&quot;&apos;&nbsp;"), "&#x110000;<>\"' ");
}

#[test]
fn the_citation_card_counts_for_nothing_but_the_address() {
    let card = "<section data-colophon data-cite=\"https://a.test/p0/\"><section><h2>Cite</h2></section><a href=\"https://c.test/\">c</a><img></section>";
    let parts = html::read(&page(&format!("before {card} after")));
    assert_eq!(parts.words, ["before", "after"]);
    assert_eq!((parts.sections, parts.figures, parts.links.len()), (0, 0, 0));
    let html = page(card);
    let of = |path| measure(&[Page { path, lang: "en", html: &html }], "https://a.test/")[0].cited;
    assert!(of("/p0/"));
    assert!(!of("/p1/"), "a citation of another page is none");
}

#[test]
fn kinds_and_sources() {
    assert_eq!([kind_of("/", "en"), kind_of("/cs/", "cs"), kind_of("/cs/blog/x/", "cs"), kind_of("/work/y/", "en")], ["home", "home", "blog", "work"]);
    let html = page("<a href=\"https://a.test/x/\">in</a><a href=\"/y/\">in</a><a href=\"https://b.test/\">out</a><a href=\"https://b.test/\">again</a><a href=\"mailto:x\">m</a>");
    assert_eq!(measure(&[Page { path: "/", lang: "en", html: &html }], SITE)[0].sources, 1);
}

#[test]
fn text_on_every_page_is_worth_nothing() {
    let text: Vec<String> = words("one two three four five six seven");
    assert_eq!(measured(&vec![text.clone(); 2]).iter().map(|d| d.own).collect::<Vec<_>>(), [7, 7]);
    assert_eq!(measured(&vec![text; 3]).iter().map(|d| d.own).collect::<Vec<_>>(), [0, 0, 0]);
}

/// What an independent review found the first definition to reward (2026-12-25).
#[test]
fn a_pasted_paragraph_and_a_template_sentence_are_worth_nothing() {
    let unique = |page: usize, n: usize| -> Vec<String> { (0..n).map(|i| format!("u{page}x{i}")).collect() };
    let pasted: Vec<String> = (0..40).map(|i| format!("s{i}")).collect();
    let around = |p: usize| [&unique(p, 10)[..5], &pasted[..], &unique(p, 10)[5..]].concat();
    assert!(measured(&(0..10).map(around).collect::<Vec<_>>()).iter().all(|d| (d.words, d.own) == (50, 10)));
    let slotted = |p: usize| -> Vec<String> { unique(p, 8).into_iter().zip(pasted.chunks(5)).flat_map(|(u, s)| [s.to_vec(), vec![u]].concat()).collect() };
    assert!(measured(&(0..10).map(slotted).collect::<Vec<_>>()).iter().all(|d| (d.words, d.own) == (48, 8)));
    assert_eq!(measured(&[words("too short")])[0].own, 0);
}

/// A definition quoted on every page that uses the term stays the own text of the term's page.
#[test]
fn a_quotation_belongs_to_the_page_it_is_from() {
    let said = "the longest finished part of a text";
    let mut texts = vec![page(said)];
    texts.extend((0..5).map(|i| page(&format!("page {i} <span class=\"x\" data-quoted><span>{said}</span> <a href=\"https://b.test/\">b</a></span> end"))));
    let paths: Vec<String> = (0..texts.len()).map(|i| format!("/p{i}/")).collect();
    let pages: Vec<Page> = texts.iter().zip(&paths).map(|(html, path)| Page { path, lang: "en", html }).collect();
    let got = measure(&pages, SITE);
    assert_eq!((got[0].words, got[0].own), (7, 7));
    assert!(got[1..].iter().all(|d| (d.words, d.own, d.sources) == (3, 0, 0)));
}

#[test]
fn a_script_is_no_markup() {
    for script in ["for(i=0;i<n;i++){} // don't stop", "if(a<b){}", "var s=\"<script>\";", "'</main>'"] {
        let parts = html::read(&page(&format!("one <SCRIPT>{script}</Script > two <style>a>b{{}}</style> three")));
        assert_eq!(parts.words, ["one", "two", "three"], "{script}");
    }
    assert_eq!(html::read("<main>one <script>never closed").words, ["one"]);
}

fn depth(path: &str, own: usize, sections: usize, cited: bool) -> Depth {
    Depth { path: path.into(), lang: "en".into(), kind: kind_of(path, "en"), words: own, own, sections, sources: 0, figures: 0, cited }
}

#[test]
fn every_refusal_is_made() {
    let judge = |script: &str, pages: &[Depth]| Policy::new(script).unwrap().judge(pages).unwrap();
    assert_eq!(judge(POLICY, &[depth("/x/", 3, 1, true), depth("/thin/", 1, 0, true)]), Vec::<String>::new());
    assert_eq!(judge(POLICY, &[depth("/x/", 2, 0, false)]), ["/x/: 2 own, at least 3; 0 sections, at least 1; no citation of its own address"]);
    let excused = |list: &str| POLICY.replace("exempt() { #{} }", &format!("exempt() {{ #{{ {list} }} }}"));
    assert_eq!(judge(&excused("\"/x/\": \"why\""), &[depth("/x/", 0, 0, true)]), Vec::<String>::new());
    assert_eq!(judge(&excused("\"/x/\": \"why\""), &[depth("/x/", 3, 1, true)]), ["/x/: meets its floors now, remove its exemption"]);
    assert_eq!(judge(&excused("\"/x/\": \" \", \"/gone/\": \"why\""), &[depth("/x/", 0, 0, true)]),
        ["/gone/: exemption of a page that is not built", "/x/: exemption without a reason"]);
    let extra = format!("{POLICY} fn extra(page) {{ if page.words > 5 && page.cited {{ [`${{page.path}} is long`] }} else {{ [] }} }}");
    assert_eq!(judge(&extra, &[depth("/x/", 9, 1, true), depth("/y/", 3, 1, true)]), ["/x/: /x/ is long"]);
}

#[test]
fn a_policy_that_cannot_judge_is_refused() {
    let new = |s: &str| Policy::new(s).err().unwrap();
    assert!(new("fn floors(").starts_with("policy: "));
    assert_eq!(new("fn exempt() { #{} }"), "policy: fn floors with 1 parameter(s) is missing");
    assert_eq!(new("fn floors(k) { #{} }"), "policy: fn exempt with 0 parameter(s) is missing");
    let judge = |floors: &str| Policy::new(&format!("fn floors(k) {{ {floors} }} fn exempt() {{ #{{}} }}")).unwrap().judge(&[depth("/x/", 1, 1, true)]).unwrap_err();
    assert_eq!(judge("#{ wrods: 3 }"), "policy: floors(x): wrods is no part");
    assert_eq!(judge("#{ words: \"3\" }"), "policy: floors(x): words is no number");
    assert_eq!(judge("7"), "policy: floors answers another type");
    assert!(judge("import \"Cargo\" as o; o::low()").contains("Module not found"));
    assert!(judge("loop {}").contains("Too many operations"));
}

#[test]
fn the_browser_gets_the_same_answer() {
    let html = page("<h2>One</h2> two three <a href=\"https://b.test/\">four</a><i data-colophon data-cite=\"https://a.test/x/\"></i>");
    let ok = page_json("/x/", "en", 4, SITE, &html, POLICY);
    let ok: serde_json::Value = serde_json::from_str(&ok).unwrap();
    assert_eq!((ok["words"].as_i64(), ok["sources"].as_i64(), ok["cited"].as_bool(), ok["findings"].as_array().unwrap().len()), (Some(4), Some(1), Some(true), 0));
    assert_eq!(ok["floors"]["own"], 3);
    let short: serde_json::Value = serde_json::from_str(&page_json("/x/", "en", 0, SITE, &html, POLICY)).unwrap();
    assert_eq!(short["findings"][0], "/x/: 0 own, at least 3");
    assert!(page_json("/x/", "en", 0, SITE, &html, "fn").contains("\"error\":\"policy: "));
}

#[test]
fn the_plain_memory_door_carries_text_both_ways() {
    use page_depth::wasm::{alloc, free, measure_page};
    let input = serde_json::json!({ "path": "/x/", "lang": "en", "own": 4, "site": SITE, "html": page("<h2>One</h2> &#269; tři"), "policy": POLICY }).to_string();
    let call = |bytes: &[u8]| unsafe {
        let at = alloc(bytes.len());
        std::ptr::copy_nonoverlapping(bytes.as_ptr(), at, bytes.len());
        let packed = measure_page(at, bytes.len());
        free(at, bytes.len());
        let text = String::from_utf8(std::slice::from_raw_parts(packed.0, packed.1).to_vec()).unwrap();
        free(packed.0 as *mut u8, packed.1);
        text
    };
    assert!(call(input.as_bytes()).contains("\"words\":3"));
    assert!(call(b"not json").contains("\"error\""));
}

proptest! {
    #![proptest_config(ProptestConfig { cases: 256, rng_seed: proptest::test_runner::RngSeed::Fixed(20261225), failure_persistence: None, ..ProptestConfig::default() })]

    // Three letters make runs repeat; five would leave nearly every run unique and prove nothing.
    #[test]
    fn own_is_the_definition(texts in prop::collection::vec(prop::collection::vec("[ab]", 0..14), 1..6)) {
        for (i, d) in measured(&texts).iter().enumerate() {
            prop_assert_eq!(d.own, own_by_definition(&texts, &texts[i]));
            prop_assert!(d.own <= d.words);
            prop_assert_eq!(d.words, texts[i].len());
        }
    }

    #[test]
    fn another_page_never_raises_own(texts in prop::collection::vec(prop::collection::vec("[ab]", 0..14), 2..6)) {
        let all = measured(&texts);
        for (before, after) in measured(&texts[..texts.len() - 1]).iter().zip(&all) {
            prop_assert!(after.own <= before.own);
        }
    }

    #[test]
    fn any_text_is_read_without_a_panic(html in "\\PC{0,200}", tags in prop::collection::vec("<[/!a-z\"'= >-]{0,12}", 0..8)) {
        html::read(&format!("<main>{html}{}", tags.concat()));
    }
}
