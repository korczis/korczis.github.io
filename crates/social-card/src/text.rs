//! Type: how wide a text is in the font it is drawn in, and the largest size at which it all fits.

use resvg::usvg::fontdb;
use std::sync::{Arc, OnceLock};

/// The three weights a card uses, the file of each, and nothing else: no system font is ever read.
pub const FACES: [(u16, &[u8]); 3] = [
    (400, include_bytes!("../fonts/Inter-Regular.ttf")),
    (600, include_bytes!("../fonts/Inter-SemiBold.ttf")),
    (800, include_bytes!("../fonts/Inter-ExtraBold.ttf")),
];

pub fn fonts() -> Arc<fontdb::Database> {
    static DB: OnceLock<Arc<fontdb::Database>> = OnceLock::new();
    DB.get_or_init(|| {
        let mut db = fontdb::Database::new();
        for (_, data) in FACES {
            db.load_font_data(data.to_vec());
        }
        db.set_sans_serif_family("Inter");
        db.set_monospace_family("Inter");
        Arc::new(db)
    })
    .clone()
}

/// Advance width of a text in pixels. Kerning, which only narrows Inter's pairs that matter here, is
/// left out, so a line measured to fit does fit.
pub fn measure(text: &str, size: f32, weight: u16) -> f32 {
    static PARSED: OnceLock<Vec<(u16, ttf_parser::Face<'static>)>> = OnceLock::new();
    let faces = PARSED.get_or_init(|| {
        FACES
            .iter()
            .map(|(w, data)| (*w, ttf_parser::Face::parse(data, 0).expect("a font of this crate")))
            .collect()
    });
    let face = &faces.iter().find(|(w, _)| *w >= weight).unwrap_or(&faces[2]).1;
    let em = f32::from(face.units_per_em());
    let units: u32 = text
        .chars()
        .map(|c| {
            face.glyph_index(c)
                .and_then(|g| face.glyph_hor_advance(g))
                .map_or(u32::from(face.units_per_em()), u32::from)
        })
        .sum();
    units as f32 / em * size
}

/// Lines of whole words no wider than `width`; a word wider than the column (a long repository name)
/// may break after its own hyphens, dots and underscores and before a capital inside it. None when
/// some piece still does not fit.
pub fn wrap(text: &str, size: f32, weight: u16, width: f32) -> Option<Vec<String>> {
    let mut lines: Vec<String> = Vec::new();
    for word in text.split_whitespace() {
        let whole = measure(word, size, weight) <= width;
        let pieces = if whole { vec![word] } else { pieces(word) };
        for (i, piece) in pieces.iter().enumerate() {
            let gap = if i == 0 { " " } else { "" };
            match lines.last_mut() {
                Some(line) if measure(&format!("{line}{gap}{piece}"), size, weight) <= width => {
                    line.push_str(gap);
                    line.push_str(piece);
                }
                _ if measure(piece, size, weight) <= width => lines.push((*piece).to_string()),
                _ => return None,
            }
        }
    }
    Some(lines)
}

/// The parts a long name is made of: "one-two" is one-, two and "OneTwo" is One, Two.
fn pieces(word: &str) -> Vec<&str> {
    let mut out = Vec::new();
    let mut from = 0;
    let mut last = ' ';
    for (at, c) in word.char_indices() {
        if at > from && (matches!(last, '-' | '.' | '_') || (c.is_uppercase() && last.is_lowercase())) {
            out.push(&word[from..at]);
            from = at;
        }
        last = c;
    }
    out.push(&word[from..]);
    out
}

/// The first of `sizes` that `fits` accepts. The sizes come largest first, so it is the largest that
/// fits (lean/SocialCard.lean proves it for any list in that order).
pub fn first_fit<T: Copy>(sizes: &[T], fits: impl Fn(T) -> bool) -> Option<T> {
    sizes.iter().copied().find(|s| fits(*s))
}

pub fn escape(text: &str) -> String {
    text.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;")
}
