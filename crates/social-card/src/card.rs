//! One card: the text and the picture laid out for one format, as SVG, and rendered.

use crate::art::{draw, ramp, Scene, Zone};
use crate::palette;
use crate::text::{escape, first_fit, fonts, measure, wrap};
use resvg::{tiny_skia, usvg};
use serde::Deserialize;
use std::fmt::Write;

#[derive(Clone, Debug, Deserialize)]
pub struct Format {
    pub id: String,
    /// What follows the card's name in the file name: "" is the card og:image names first.
    pub suffix: String,
    pub width: u32,
    pub height: u32,
    pub max_bytes: usize,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Pill {
    pub text: String,
    /// open: something the reader can use now; fact: measured; chip: what it is built with.
    pub tone: String,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Card {
    pub name: String,
    pub lang: String,
    pub author: String,
    pub address: String,
    pub title: String,
    pub description: String,
    pub pills: Vec<Pill>,
    pub scene: Scene,
}

const PAGE: &str = "#0b1120";
const INK: &str = "#f8fafc";
const SOFT: &str = "#cbd5e1";
const MUTED: &str = "#94a3b8";
const TITLES: [f32; 9] = [92.0, 80.0, 70.0, 62.0, 56.0, 50.0, 46.0, 42.0, 38.0];
const TEXTS: [f32; 5] = [34.0, 31.0, 28.0, 26.0, 24.0];
const PILL: (f32, f32, f32) = (44.0, 20.0, 20.0); // height, side, type size

struct Placed {
    zone: Zone,
    column: Zone,
}

/// Wide formats read left to right, the others top to bottom: the picture always bleeds off the edge.
fn place(w: f32, h: f32) -> Placed {
    let pad = 60.0;
    if w / h > 1.2 {
        let split = (w * 0.605).round();
        Placed { zone: Zone { x: split, y: 0.0, w: w - split, h }, column: Zone { x: pad, y: pad - 6.0, w: split - pad - 36.0, h: h - 2.0 * pad + 12.0 } }
    } else {
        let split = (h * 0.45).round();
        Placed { zone: Zone { x: 0.0, y: 0.0, w, h: split }, column: Zone { x: pad, y: split + 44.0, w: w - 2.0 * pad, h: h - split - 44.0 - 52.0 } }
    }
}

struct Row<'a> {
    pill: &'a Pill,
    x: f32,
    row: usize,
    w: f32,
}

/// The pills in rows of the column's width. The first always stands; a chip that would need a row the
/// format has no room for is left out.
fn rows<'a>(pills: &'a [Pill], width: f32, most: usize) -> Vec<Row<'a>> {
    let (mut x, mut row) = (0.0, 0);
    let mut out = Vec::new();
    for pill in pills {
        let w = (measure(&pill.text, PILL.2, 600) + 2.0 * PILL.1).ceil();
        if x > 0.0 && x + w > width {
            if row + 1 == most {
                continue;
            }
            row += 1;
            x = 0.0;
        }
        out.push(Row { pill, x, row, w });
        x += w + 10.0;
    }
    out
}

/// The card in one format, or what does not fit on it.
pub fn svg(card: &Card, format: &Format) -> Result<String, String> {
    let (w, h) = (format.width as f32, format.height as f32);
    let Placed { zone, column: c } = place(w, h);
    let refuse = |what: &str| Err(format!("{} ({}): {what}", card.name, format.id));
    let accent = match ramp(&card.scene.tone) {
        Some(r) => r,
        None => return refuse(&format!("no colour is named \"{}\"", card.scene.tone)),
    };
    let head = 56.0;
    let placed = rows(&card.pills, c.w, if h > 1000.0 { 3 } else { 2 });
    if placed.iter().any(|p| p.w > c.w) {
        return refuse("a pill is wider than the column");
    }
    let foot = placed.last().map_or(0.0, |p| (p.row + 1) as f32 * (PILL.0 + 10.0) - 10.0);
    let room = c.h - head - 34.0 - foot - 26.0;
    let sizes: Vec<(f32, f32)> = TITLES.iter().flat_map(|t| TEXTS.iter().filter(move |d| **d <= t * 0.62).map(move |d| (*t, *d))).collect();
    let set = |(t, d): (f32, f32)| -> Option<(Vec<String>, Vec<String>, f32)> {
        let title = wrap(&card.title, t, 800, c.w)?;
        let words = wrap(&card.description, d, 400, c.w)?;
        let high = title.len() as f32 * t * 1.1 + 18.0 + words.len() as f32 * d * 1.36;
        (high <= room && title.len() <= 5).then_some((title, words, high))
    };
    let Some(size) = first_fit(&sizes, |s| set(s).is_some()) else {
        return refuse("its text does not fit whole at the smallest size");
    };
    let (title, words, high) = set(size).unwrap_or_default();
    if measure(&card.address, 21.0, 400) > c.w - 72.0 {
        // The address is drawn smaller rather than cut; below 14 px nobody reads it.
        if measure(&card.address, 14.0, 400) > c.w - 72.0 {
            return refuse("its address does not fit");
        }
    }
    let address = (21.0 * ((c.w - 72.0) / measure(&card.address, 21.0, 400)).min(1.0) * 10.0).floor() / 10.0;

    let mut out = format!(
        "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"{w}\" height=\"{h}\" viewBox=\"0 0 {w} {h}\" xml:lang=\"{}\" font-family=\"Inter\">\
         <rect width=\"{w}\" height=\"{h}\" fill=\"{PAGE}\"/>\
         <clipPath id=\"z\"><rect x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\"/></clipPath><g clip-path=\"url(#z)\">{}</g>",
        escape(&card.lang),
        zone.x,
        zone.y,
        zone.w,
        zone.h,
        draw(&card.scene, zone)
    );
    let edge = if zone.x > 0.0 { (zone.x - 6.0, 0.0, 6.0, h) } else { (0.0, zone.h, w, 6.0) };
    let _ = write!(out, "<rect x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\" fill=\"{}\"/>", edge.0, edge.1, edge.2, edge.3, accent[3]);
    // The mark, the name and the page's own address.
    let _ = write!(
        out,
        "<g transform=\"translate({} {})\"><rect width=\"56\" height=\"56\" rx=\"12\" fill=\"#1d4ed8\"/>\
         <path d=\"M17.5 14v28M17.5 28l15.7-14M24.5 21.9l12.3 20.1\" fill=\"none\" stroke=\"#fff\" stroke-width=\"3.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></g>",
        c.x, c.y
    );
    let word = |out: &mut String, x: f32, y: f32, size: f32, weight: u16, fill: &str, id: &str, text: &str| {
        let _ = write!(
            out,
            "<text{id} x=\"{x:.1}\" y=\"{y:.1}\" font-size=\"{size}\" font-weight=\"{weight}\" fill=\"{fill}\">{}</text>",
            escape(text)
        );
    };
    word(&mut out, c.x + 72.0, c.y + 24.0, 24.0, 600, INK, "", &card.author);
    word(&mut out, c.x + 72.0, c.y + 50.0, address, 400, MUTED, " id=\"address\"", &card.address);
    let mut y = c.y + head + 34.0 + (room - high).max(0.0) * 0.42;
    for l in &title {
        word(&mut out, c.x, y + size.0 * 0.86, size.0, 800, INK, "", l);
        y += size.0 * 1.1;
    }
    y += 18.0;
    for l in &words {
        word(&mut out, c.x, y + size.1 * 0.95, size.1, 400, SOFT, "", l);
        y += size.1 * 1.36;
    }
    let top = c.y + c.h - foot;
    for p in &placed {
        let (fill, ink, stroke) = match p.pill.tone.as_str() {
            "open" => ("#064e3b", "#a7f3d0", "#064e3b"),
            "fact" => (accent[1], accent[5], accent[1]),
            _ => (PAGE, SOFT, "#475569"),
        };
        let (x, y) = (c.x + p.x, top + p.row as f32 * (PILL.0 + 10.0));
        let _ = write!(
            out,
            "<rect x=\"{x}\" y=\"{y}\" width=\"{}\" height=\"{}\" rx=\"{}\" fill=\"{fill}\" stroke=\"{stroke}\" stroke-width=\"2\"/>",
            p.w,
            PILL.0,
            PILL.0 / 2.0
        );
        word(&mut out, x + PILL.1, y + 29.0, PILL.2, 600, ink, "", &p.pill.text);
    }
    out.push_str("</svg>");
    Ok(out)
}

/// The SVG as a palette PNG of its own size.
pub fn render(svg: &str) -> Result<Vec<u8>, String> {
    let options = usvg::Options { fontdb: fonts(), font_family: "Inter".into(), ..Default::default() };
    let tree = usvg::Tree::from_str(svg, &options).map_err(|e| format!("the card's SVG does not parse: {e}"))?;
    let size = tree.size().to_int_size();
    let mut map = tiny_skia::Pixmap::new(size.width(), size.height()).ok_or("a card without a size")?;
    resvg::render(&tree, tiny_skia::Transform::identity(), &mut map.as_mut());
    Ok(palette::png(map.data(), size.width(), size.height()))
}
