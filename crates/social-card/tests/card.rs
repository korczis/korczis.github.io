//! What a card promises: every text whole and inside the picture, one picture a page, the same bytes on
//! every run, and a refusal by name when any of that cannot hold.

use proptest::prelude::*;
use resvg::usvg;
use social_card::art::{draw, ramp, Figure, Rng, Scene, Zone, RAMPS};
use social_card::card::{render, svg, Card, Format, Pill};
use social_card::palette::{index, COLOURS};
use social_card::run::{all, Request};
use social_card::text::{escape, first_fit, fonts, measure, wrap};
use std::fs;
use std::path::PathBuf;
use std::process::Command;

const KINDS: [&str; 11] = ["repository", "term", "tag", "skill", "service", "case", "category", "lesson", "figure", "lost", "brand"];

fn formats() -> Vec<Format> {
    [("card", "", 1200, 630), ("square", "-1x1", 1200, 1200), ("classic", "-4x3", 1200, 900), ("wide", "-16x9", 1200, 675), ("pin", "-2x3", 1000, 1500)]
        .map(|(id, suffix, width, height)| Format { id: id.into(), suffix: suffix.into(), width, height, max_bytes: 98_304 })
        .into()
}

fn card(kind: &str, name: &str) -> Card {
    Card {
        name: name.into(),
        lang: "en".into(),
        author: "Ada Example".into(),
        address: format!("example.test/{name}/"),
        title: "A title & a <half>".into(),
        description: "What the page holds, in one sentence that ends.".into(),
        pills: vec![Pill { text: "Live".into(), tone: "open".into() }, Pill { text: "12 pages".into(), tone: "fact".into() }, Pill { text: "Rust".into(), tone: "chip".into() }],
        scene: Scene {
            kind: kind.into(),
            seed: format!("/{name}/"),
            tone: "blue".into(),
            count: 9,
            shares: vec![0.6, 0.3, 0.1],
            figures: vec![
                Figure { svg: "<rect id=\"tall\" width=\"100\" height=\"200\"/>".into(), x: 0.0, y: 0.0, w: 100.0, h: 200.0 },
                Figure { svg: "<rect id=\"flat\" width=\"300\" height=\"100\"/>".into(), x: 0.0, y: 0.0, w: 300.0, h: 100.0 },
            ],
        },
    }
}

/// Every drawn text with the box usvg gives its glyphs.
fn texts(svg: &str) -> Vec<(String, f32, f32, f32, f32)> {
    let options = usvg::Options { fontdb: fonts(), ..Default::default() };
    let tree = usvg::Tree::from_str(svg, &options).unwrap();
    fn walk(group: &usvg::Group, out: &mut Vec<(String, f32, f32, f32, f32)>) {
        for node in group.children() {
            match node {
                usvg::Node::Group(g) => walk(g, out),
                usvg::Node::Text(t) => {
                    let b = t.abs_bounding_box();
                    out.push((t.chunks().iter().map(|c| c.text()).collect(), b.left(), b.top(), b.right(), b.bottom()));
                }
                _ => {}
            }
        }
    }
    let mut out = Vec::new();
    walk(tree.root(), &mut out);
    out
}

fn scratch(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("social-card-{}-{name}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    dir
}

#[test]
fn every_kind_draws_a_picture_of_its_own_in_every_format() {
    let mut seen = std::collections::HashSet::new();
    for kind in KINDS {
        for format in formats() {
            let png = render(&svg(&card(kind, "x"), &format).unwrap()).unwrap();
            assert_eq!(png[1..4], *b"PNG");
            assert_eq!(u32::from_be_bytes(png[16..20].try_into().unwrap()), format.width, "{kind}");
            assert_eq!(u32::from_be_bytes(png[20..24].try_into().unwrap()), format.height, "{kind}");
            assert!(png.len() < format.max_bytes, "{kind} {}: {} bytes", format.id, png.len());
            assert!(seen.insert(png), "{kind} {} looks like another", format.id);
        }
    }
}

#[test]
fn two_pages_of_a_kind_differ_and_one_page_never_changes() {
    let zone = Zone { x: 0.0, y: 0.0, w: 470.0, h: 630.0 };
    for kind in KINDS {
        assert_eq!(draw(&card(kind, "a").scene, zone), draw(&card(kind, "a").scene, zone));
        assert_ne!(draw(&card(kind, "a").scene, zone), draw(&card(kind, "b").scene, zone), "{kind}");
    }
    // Enough pages of one kind that every choice of its two other colours comes up.
    let pictures: std::collections::HashSet<_> = (0..300).map(|i| draw(&card("tag", &i.to_string()).scene, zone)).collect();
    assert_eq!(pictures.len(), 300);
    // The numbers of a page shape its picture too, and a page without any still has one.
    let mut other = card("term", "a").scene;
    other.count = 15;
    assert_ne!(draw(&card("term", "a").scene, zone), draw(&other, zone));
    let bare = Scene { kind: "repository".into(), seed: "/x/".into(), tone: "sky".into(), ..Default::default() };
    assert!(draw(&bare, zone).contains("<path"));
    let empty = Scene { kind: "figure".into(), ..bare };
    assert!(!draw(&empty, zone).contains("<g transform"));
}

#[test]
fn a_ready_figure_takes_the_shape_nearest_the_format() {
    let of = |i: usize| svg(&card("figure", "x"), &formats()[i]).unwrap();
    assert!(of(0).contains("id=\"tall\"") && !of(0).contains("id=\"flat\""));
    assert!(of(1).contains("id=\"flat\"") && !of(1).contains("id=\"tall\""));
}

#[test]
fn the_colours_are_known_by_name() {
    assert_eq!(ramp("blue"), Some(RAMPS[0].1));
    assert_eq!(ramp("puce"), None);
    let mut c = card("term", "x");
    c.scene.tone = "puce".into();
    assert_eq!(svg(&c, &formats()[0]).unwrap_err(), "x (card): no colour is named \"puce\"");
}

#[test]
fn what_does_not_fit_is_refused_by_name() {
    let format = &formats()[0];
    let with = |change: &dyn Fn(&mut Card)| {
        let mut c = card("term", "x");
        change(&mut c);
        svg(&c, format).unwrap_err()
    };
    assert!(with(&|c| c.description = "word ".repeat(200)).contains("does not fit whole"));
    assert!(with(&|c| c.title = "m".repeat(80)).contains("does not fit whole"));
    assert!(with(&|c| c.address = "m".repeat(80)).contains("address does not fit"));
    assert!(with(&|c| c.pills[0].text = "m".repeat(60)).contains("a pill is wider"));
    // A long address is drawn smaller, and a chip without room for its row is left out.
    let mut c = card("term", "x");
    c.address = format!("example.test/work/{}/", "long-name-".repeat(5));
    c.pills.extend((0..12).map(|i| Pill { text: format!("Technology number {i}"), tone: "chip".into() }));
    let drawn = svg(&c, format).unwrap();
    assert!(drawn.contains("Technology number 0") && !drawn.contains("Technology number 11"));
}

#[test]
fn a_long_name_breaks_at_its_own_joints() {
    let lines = |s: &str| wrap(s, 40.0, 800, 220.0).unwrap();
    assert_eq!(lines("reading-phone-numbers"), ["reading-", "phone-", "numbers"]);
    assert_eq!(lines("ReadingPhoneNumbers"), ["Reading", "Phone", "Numbers"]);
    assert_eq!(wrap("mmmmmmmmmmmmmmmm", 40.0, 800, 220.0), None);
    assert_eq!(escape("a<b>&\"c\""), "a&lt;b&gt;&amp;&quot;c&quot;");
    assert!(measure("\u{10ffff}", 10.0, 900) > 0.0);
}

#[test]
fn a_flat_picture_keeps_its_colours() {
    let rgba: Vec<u8> = (0..400u32).flat_map(|i| if i % 3 == 0 { [10, 200, 30, 255] } else { [250, 5, 90, 255] }).collect();
    let (palette, pixels) = index(&rgba);
    assert_eq!(palette, [[250, 5, 90], [10, 200, 30]]);
    assert_eq!(pixels[..4], [1, 0, 0, 1]);
    let many: Vec<u8> = (0..4000u32).flat_map(|i| [(i % 251) as u8, (i % 13 * 19) as u8, (i % 7 * 36) as u8, 255]).collect();
    assert_eq!(index(&many).0.len(), COLOURS);
}

#[test]
fn a_second_run_draws_only_what_changed_and_sweeps_the_rest() {
    let dir = scratch("run");
    let (out, store) = (dir.join("og"), dir.join("store"));
    let request = |names: &[&str], max_total| Request { formats: formats(), max_total, cards: names.iter().map(|n| card("tag", n)).collect() };
    let first = all(&request(&["a", "b"], 1 << 30), Some((&out, &store)), 2).unwrap();
    assert_eq!((first.pictures, first.drawn, first.findings.len()), (10, 10, 0));
    assert!(first.largest > 0 && first.bytes > first.largest);
    let kept = fs::read(out.join("a-2x3.png")).unwrap();
    let second = all(&request(&["a", "c"], 1 << 30), Some((&out, &store)), 1).unwrap();
    assert_eq!((second.drawn, second.findings.len()), (5, 0));
    assert_eq!(fs::read(out.join("a-2x3.png")).unwrap(), kept);
    assert!(!out.join("b.png").exists() && out.join("c.png").exists());
    assert_eq!(fs::read_dir(&store).unwrap().count(), 10);
    // A picture cut short, by a full disk or a stopped run, is drawn again and not trusted.
    fs::write(out.join("c-1x1.png"), "").unwrap();
    let healed = all(&request(&["a", "c"], 1 << 30), Some((&out, &store)), 2).unwrap();
    assert_eq!((healed.drawn, healed.findings.len()), (1, 0));
    assert!(fs::read(out.join("c-1x1.png")).unwrap().len() > 1000);
    assert_eq!((fs::read_dir(&out).unwrap().count(), fs::read_dir(&store).unwrap().count()), (10, 10));
    // Two pages with one card, too heavy in all, and one picture over its format.
    let mut bad = request(&["a", "a"], 10);
    bad.formats[0].max_bytes = 10;
    let findings = all(&bad, Some((&out, &store)), 0).unwrap().findings.join("\n");
    for want in ["a: two pages name this card", "all pictures weigh", "over the 10 of its format"] {
        assert!(findings.contains(want), "{want} not in {findings}");
    }
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn the_command_reports_draws_times_and_refuses() {
    let dir = scratch("cli");
    let run = |args: &[&str]| {
        let done = Command::new(env!("CARGO_BIN_EXE_social-card")).current_dir(&dir).args(args).output().unwrap();
        (done.status.code().unwrap(), String::from_utf8(done.stdout).unwrap() + &String::from_utf8(done.stderr).unwrap())
    };
    let request = |title: &str| {
        format!(
            "{{\"formats\":[{{\"id\":\"card\",\"suffix\":\"\",\"width\":1200,\"height\":630,\"max_bytes\":90000}}],\"max_total\":90000,\"cards\":[{{\"name\":\"x\",\"lang\":\"en\",\
             \"author\":\"A\",\"address\":\"e.test/\",\"title\":\"{title}\",\"description\":\"One sentence.\",\"pills\":[],\"scene\":{{\"kind\":\"brand\",\"seed\":\"/\",\"tone\":\"blue\"}}}}]}}"
        )
    };
    fs::write(dir.join("ok.json"), request("Fine")).unwrap();
    fs::write(dir.join("long.json"), request(&"m".repeat(90))).unwrap();
    fs::write(dir.join("none.json"), "{\"formats\":[],\"max_total\":1,\"cards\":[]}").unwrap();
    fs::write(dir.join("broken.json"), "{").unwrap();
    assert_eq!(run(&["ok.json"]).0, 0);
    assert!(run(&["ok.json", "og", "store"]).1.contains("\"drawn\":1") && dir.join("og/x.png").exists());
    let (code, ms) = run(&["ok.json", "--time", "3"]);
    assert!(code == 0 && ms.trim().parse::<f64>().unwrap() > 0.0);
    let (code, said) = run(&["long.json"]);
    assert!(code == 1 && said.contains("x (card): its text does not fit whole"));
    for args in [&["none.json", "--time"][..], &["broken.json"], &["gone.json"], &[]] {
        assert_eq!(run(args).0, 2, "{args:?}");
    }
    fs::remove_dir_all(dir).unwrap();
}

proptest! {
    #![proptest_config(ProptestConfig { cases: 48, failure_persistence: None, ..ProptestConfig::default() })]

    /// The definition lean/SocialCard.lean proves, against the Rust.
    #[test]
    fn the_first_fit_is_the_largest(mut sizes in prop::collection::vec(0u32..60, 0..12), limit in 0u32..60) {
        sizes.sort_by(|a, b| b.cmp(a));
        let fits = |s: u32| s <= limit;
        prop_assert_eq!(first_fit(&sizes, fits), sizes.iter().copied().filter(|s| fits(*s)).max());
    }

    /// Every word of a card is drawn, inside its column and clear of the picture and the other texts.
    #[test]
    fn every_text_is_whole_and_inside(title in "[A-Z][a-z]{2,9}( [a-zěščřž]{2,11}){0,6}", words in "[A-Z][a-z]{2,9}( [a-zěščřž]{2,11}){6,16}\\.", which in 0usize..5) {
        let format = &formats()[which];
        let mut c = card("tag", "x");
        (c.title, c.description) = (title, words);
        let drawn = texts(&svg(&c, format).unwrap());
        let said = drawn.iter().map(|t| t.0.trim()).collect::<Vec<_>>().join(" ");
        prop_assert!(said.contains(&c.title) && said.contains(&c.description), "{} is not {} / {}", said, c.title, c.description);
        let wide = format.width as f32 / format.height as f32 > 1.2;
        let right = if wide { (format.width as f32 * 0.605).round() - 6.0 } else { format.width as f32 };
        for (text, x0, y0, x1, y1) in &drawn {
            prop_assert!(*x0 >= 40.0 && *x1 <= right && *y0 >= 0.0 && *y1 <= format.height as f32, "{} at {} {} {} {}", text, x0, y0, x1, y1);
        }
        for (i, a) in drawn.iter().enumerate() {
            for b in &drawn[i + 1..] {
                let over = (a.3.min(b.3) - a.1.max(b.1)).max(0.0) * (a.4.min(b.4) - a.2.max(b.2)).max(0.0);
                prop_assert!(over < 1.0 || (a.1 - b.1).abs() < 2.0, "{} lies on {}", a.0, b.0);
            }
        }
    }

    #[test]
    fn a_seed_gives_numbers_in_their_range(seed in ".{0,20}", n in 1usize..40) {
        let mut rng = Rng::new(&seed);
        for _ in 0..50 {
            prop_assert!((0.0..1.0).contains(&rng.next()));
            prop_assert!(rng.pick(n) < n);
            prop_assert!((2.0..=5.0).contains(&rng.range(2.0, 5.0)));
        }
    }
}
