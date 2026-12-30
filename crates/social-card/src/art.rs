//! The illustrations. A scene fills a zone of the card; its kind says what the page is, its numbers
//! are the page's own (languages, related terms, tagged pages) and its seed is the page's address,
//! so no two pages share one.

use serde::Deserialize;
use std::f32::consts::{PI, TAU};
use std::fmt::Write;

/// Six tones of one colour, dark to light.
pub type Ramp = [&'static str; 6];
pub const RAMPS: [(&str, Ramp); 12] = [
    ("blue", ["#172554", "#1e3a8a", "#1d4ed8", "#3b82f6", "#93c5fd", "#dbeafe"]),
    ("violet", ["#2e1065", "#4c1d95", "#6d28d9", "#8b5cf6", "#c4b5fd", "#ede9fe"]),
    ("emerald", ["#022c22", "#064e3b", "#047857", "#10b981", "#6ee7b7", "#d1fae5"]),
    ("cyan", ["#083344", "#164e63", "#0e7490", "#06b6d4", "#67e8f9", "#cffafe"]),
    ("rose", ["#4c0519", "#881337", "#be123c", "#f43f5e", "#fda4af", "#ffe4e6"]),
    ("orange", ["#431407", "#7c2d12", "#c2410c", "#f97316", "#fdba74", "#ffedd5"]),
    ("amber", ["#451a03", "#78350f", "#b45309", "#f59e0b", "#fcd34d", "#fef3c7"]),
    ("teal", ["#042f2e", "#134e4a", "#0f766e", "#14b8a6", "#5eead4", "#ccfbf1"]),
    ("fuchsia", ["#4a044e", "#701a75", "#a21caf", "#d946ef", "#f0abfc", "#fae8ff"]),
    ("lime", ["#1a2e05", "#365314", "#4d7c0f", "#84cc16", "#bef264", "#ecfccb"]),
    ("sky", ["#082f49", "#0c4a6e", "#0369a1", "#0ea5e9", "#7dd3fc", "#e0f2fe"]),
    ("indigo", ["#1e1b4b", "#312e81", "#4338ca", "#6366f1", "#a5b4fc", "#e0e7ff"]),
];

pub fn ramp(name: &str) -> Option<Ramp> {
    RAMPS.iter().find(|(n, _)| *n == name).map(|(_, r)| *r)
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Zone {
    pub x: f32,
    pub y: f32,
    pub w: f32,
    pub h: f32,
}

/// A drawing made elsewhere (a post's own figure, the greeting), with the box it was drawn in.
#[derive(Clone, Debug, Deserialize)]
pub struct Figure {
    pub svg: String,
    pub x: f32,
    pub y: f32,
    pub w: f32,
    pub h: f32,
}

/// What a scene is drawn from.
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub struct Scene {
    pub kind: String,
    /// The page's own address without its language: a translation keeps the picture of its original.
    pub seed: String,
    pub tone: String,
    /// The page's number: tagged pages, related terms, deliverables, repositories.
    pub count: u32,
    /// Shares of a whole, largest first: the languages of a repository.
    pub shares: Vec<f32>,
    /// Ready drawings; the one whose shape is nearest the zone's is used.
    pub figures: Vec<Figure>,
}

pub struct Rng(u64);
impl Rng {
    pub fn new(seed: &str) -> Self {
        Rng(seed.bytes().fold(0xcbf2_9ce4_8422_2325, |h, b| (h ^ u64::from(b)).wrapping_mul(0x0100_0000_01b3)))
    }
    /// SplitMix64, as a number from 0 to 1.
    pub fn next(&mut self) -> f32 {
        self.0 = self.0.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        ((z ^ (z >> 31)) >> 40) as f32 / (1u64 << 24) as f32
    }
    pub fn range(&mut self, from: f32, to: f32) -> f32 {
        from + self.next() * (to - from)
    }
    pub fn pick(&mut self, n: usize) -> usize {
        ((self.next() * n as f32) as usize).min(n - 1)
    }
}

/// The colours of one picture: the kind's own, and two that the page's seed chooses beside it.
struct Paint {
    ramps: [Ramp; 3],
}
impl Paint {
    fn new(tone: &str, rng: &mut Rng) -> Self {
        let at = RAMPS.iter().position(|(n, _)| *n == tone).unwrap_or(0);
        let other = (at + 1 + rng.pick(11)) % 12;
        let mut third = (other + 1 + rng.pick(11)) % 12;
        if third == at {
            third = (third + 1) % 12;
        }
        Paint { ramps: [RAMPS[at].1, RAMPS[other].1, RAMPS[third].1] }
    }
}

fn poly(out: &mut String, points: &[(f32, f32)], fill: &str) {
    let d: Vec<String> = points.iter().map(|(x, y)| format!("{x:.1} {y:.1}")).collect();
    let _ = write!(out, "<path d=\"M{}Z\" fill=\"{fill}\"/>", d.join("L"));
}
fn disc(out: &mut String, x: f32, y: f32, r: f32, fill: &str) {
    let _ = write!(out, "<circle cx=\"{x:.1}\" cy=\"{y:.1}\" r=\"{r:.1}\" fill=\"{fill}\"/>");
}
fn line(out: &mut String, d: &str, width: f32, stroke: &str) {
    let _ = write!(
        out,
        "<path d=\"{d}\" fill=\"none\" stroke=\"{stroke}\" stroke-width=\"{width:.1}\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>"
    );
}

/// The scene as SVG, clipped by the caller to its zone.
pub fn draw(scene: &Scene, z: Zone) -> String {
    let mut rng = Rng::new(&scene.seed);
    let paint = Paint::new(&scene.tone, &mut rng);
    let mut out = String::new();
    let _ = write!(
        out,
        "<rect x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\" fill=\"{}\"/>",
        z.x, z.y, z.w, z.h, paint.ramps[0][0]
    );
    match scene.kind.as_str() {
        "repository" => city(&mut out, z, scene, &paint, &mut rng),
        "term" => constellation(&mut out, z, scene, &paint, &mut rng),
        "tag" => sunflower(&mut out, z, scene, &paint, &mut rng),
        "skill" => rings(&mut out, z, scene, &paint, &mut rng),
        "service" => streams(&mut out, z, scene, &paint, &mut rng),
        "case" => ridges(&mut out, z, &paint, &mut rng),
        "category" => hexes(&mut out, z, scene, &paint, &mut rng),
        "lesson" => blocks(&mut out, z, &paint, &mut rng),
        "figure" => {
            dunes(&mut out, z, &paint, &mut rng);
            figure(&mut out, z, scene, &paint);
        }
        "lost" => lattice(&mut out, z, &paint, &mut rng, 0.45),
        _ => lattice(&mut out, z, &paint, &mut rng, 1.0),
    }
    out
}

/// A city seen from above: a tower a plot, coloured by the languages in their measured shares.
fn city(out: &mut String, z: Zone, scene: &Scene, paint: &Paint, rng: &mut Rng) {
    let n = 7 + rng.pick(3);
    let a = z.w.max(z.h) * 0.62 / n as f32;
    let (cx, cy) = (z.x + z.w * 0.5, z.y + z.h * 0.5 - a * n as f32 * 0.16);
    let shares: &[f32] = if scene.shares.is_empty() { &[1.0] } else { &scene.shares };
    let (px, py) = (rng.range(1.0, n as f32 - 1.0), rng.range(1.0, n as f32 - 1.0));
    let sun = (rng.range(0.15, 0.85), rng.range(0.08, 0.2));
    disc(out, z.x + z.w * sun.0, z.y + z.h * sun.1, a * 0.95, paint.ramps[1][3]);
    for i in 0..n {
        for j in 0..n {
            let (u, v) = (i as f32, j as f32);
            let x = cx + (u - v) * a * 0.87;
            let y = cy + (u + v - n as f32) * a * 0.5 + a * 1.4;
            let near = 1.0 - (((u - px).powi(2) + (v - py).powi(2)).sqrt() / n as f32).min(0.9);
            let h = a * (0.15 + near * near * rng.range(0.6, 3.4));
            let mut at = rng.next();
            let mut k = 0;
            while k + 1 < shares.len() && at > shares[k] {
                at -= shares[k];
                k += 1;
            }
            let r = paint.ramps[k.min(2)];
            let (dx, dy) = (a * 0.79, a * 0.455);
            poly(out, &[(x - dx, y - h), (x, y + dy - h), (x, y + dy), (x - dx, y)], r[2]);
            poly(out, &[(x + dx, y - h), (x, y + dy - h), (x, y + dy), (x + dx, y)], r[1]);
            poly(out, &[(x, y - dy - h), (x + dx, y - h), (x, y + dy - h), (x - dx, y - h)], r[if near > 0.8 { 4 } else { 3 }]);
        }
    }
}

/// A term among the terms it is related to: one star a relation, joined to the middle and the next.
fn constellation(out: &mut String, z: Zone, scene: &Scene, paint: &Paint, rng: &mut Rng) {
    let n = scene.count.clamp(4, 22) as usize;
    let (cx, cy) = (z.x + z.w * rng.range(0.42, 0.58), z.y + z.h * rng.range(0.42, 0.58));
    let r = z.w.min(z.h);
    for k in (1..=4).rev() {
        disc(out, cx, cy, r * 0.17 * k as f32 + r * 0.05, if k % 2 == 0 { paint.ramps[0][1] } else { paint.ramps[0][0] });
    }
    let turn = rng.range(0.0, TAU);
    let stars: Vec<(f32, f32)> = (0..n)
        .map(|i| {
            let angle = turn + i as f32 * 2.399_963;
            let far = r * (0.2 + 0.36 * ((i as f32 + 0.6) / n as f32).sqrt()) * rng.range(0.88, 1.12);
            (cx + angle.cos() * far * (z.w / r).min(1.35), cy + angle.sin() * far * (z.h / r).min(1.35))
        })
        .collect();
    for (i, (x, y)) in stars.iter().enumerate() {
        let (nx, ny) = stars[(i + 3) % n];
        line(out, &format!("M{x:.1} {y:.1}L{nx:.1} {ny:.1}"), r * 0.004, paint.ramps[0][2]);
        if i % 3 == 0 {
            line(out, &format!("M{cx:.1} {cy:.1}L{x:.1} {y:.1}"), r * 0.009, paint.ramps[0][3]);
        }
    }
    for (i, (x, y)) in stars.iter().enumerate() {
        let s = r * rng.range(0.018, 0.048);
        disc(out, *x, *y, s * 1.55, paint.ramps[0][1]);
        disc(out, *x, *y, s, paint.ramps[[0, 1, 0, 2][i % 4]][if i % 3 == 0 { 4 } else { 3 }]);
    }
    disc(out, cx, cy, r * 0.115, paint.ramps[0][2]);
    disc(out, cx, cy, r * 0.085, paint.ramps[0][4]);
    disc(out, cx, cy, r * 0.045, paint.ramps[1][3]);
}

/// A seed head: one bright seed for each page with the tag, up to all of them.
fn sunflower(out: &mut String, z: Zone, scene: &Scene, paint: &Paint, rng: &mut Rng) {
    let total = 260;
    let lit = scene.count.clamp(1, total) as usize;
    let (cx, cy) = (z.x + z.w * rng.range(0.44, 0.56), z.y + z.h * rng.range(0.44, 0.56));
    let step = z.w.max(z.h) * 0.58 / (total as f32).sqrt();
    let turn = rng.range(0.0, TAU);
    for i in 0..total as usize {
        let far = step * (i as f32 + 0.5).sqrt();
        let angle = turn + i as f32 * 2.399_963;
        let (x, y) = (cx + angle.cos() * far, cy + angle.sin() * far);
        let s = step * (0.3 + 0.22 * (i as f32 / total as f32));
        let fill = if i < lit { paint.ramps[[0, 0, 1][i % 3]][if i % 2 == 0 { 3 } else { 4 }] } else { paint.ramps[0][1] };
        disc(out, x, y, if i < lit { s * 1.35 } else { s }, fill);
    }
}

/// A skill as the rings of its practice: one arc an evidence, up to nine.
fn rings(out: &mut String, z: Zone, scene: &Scene, paint: &Paint, rng: &mut Rng) {
    let n = scene.count.clamp(4, 9) as usize;
    let r = z.w.max(z.h) * 0.56;
    let (cx, cy) = (z.x + z.w * rng.range(0.4, 0.6), z.y + z.h * rng.range(0.4, 0.6));
    let w = r / (n as f32 + 1.0);
    for i in 0..n {
        let rad = w * (i as f32 + 1.1);
        let _ = write!(
            out,
            "<circle cx=\"{cx:.1}\" cy=\"{cy:.1}\" r=\"{rad:.1}\" fill=\"none\" stroke=\"{}\" stroke-width=\"{:.1}\"/>",
            paint.ramps[0][1],
            w * 0.62
        );
        let from = rng.range(0.0, TAU);
        let sweep = rng.range(0.3, 0.86) * TAU;
        let to = from + sweep;
        let d = format!(
            "M{:.1} {:.1}A{rad:.1} {rad:.1} 0 {} 1 {:.1} {:.1}",
            cx + from.cos() * rad,
            cy + from.sin() * rad,
            u8::from(sweep > PI),
            cx + to.cos() * rad,
            cy + to.sin() * rad
        );
        line(out, &d, w * 0.62, paint.ramps[[0, 1, 0, 2][i % 4]][if i % 2 == 0 { 3 } else { 4 }]);
    }
    disc(out, cx, cy, w * 0.42, paint.ramps[0][5]);
}

/// A service as streams that enter apart and leave in order: one a deliverable.
fn streams(out: &mut String, z: Zone, scene: &Scene, paint: &Paint, rng: &mut Rng) {
    let n = scene.count.clamp(4, 8) as usize;
    let w = z.h.max(z.w) * 0.085;
    let mut lanes: Vec<usize> = (0..n).collect();
    for i in (1..n).rev() {
        lanes.swap(i, rng.pick(i + 1));
    }
    for (i, lane) in lanes.iter().enumerate() {
        let y0 = z.y + z.h * (i as f32 + 0.5) / n as f32;
        let y1 = z.y + z.h * 0.5 + (*lane as f32 - (n as f32 - 1.0) / 2.0) * w * 0.92;
        let (x0, x1) = (z.x - w, z.x + z.w + w);
        let (a, b) = (x0 + z.w * rng.range(0.35, 0.6), x0 + z.w * rng.range(0.45, 0.7));
        let d = format!("M{x0:.1} {y0:.1}C{a:.1} {y0:.1} {b:.1} {y1:.1} {x1:.1} {y1:.1}");
        line(out, &d, w * 1.12, paint.ramps[0][0]);
        line(out, &d, w * 0.8, paint.ramps[[0, 1, 0, 2][i % 4]][[3, 2, 4, 3][i % 4]]);
        line(out, &d, w * 0.1, paint.ramps[0][5]);
    }
}

/// Layered ground: each ridge a sum of three waves, darker the nearer.
fn waves(out: &mut String, z: Zone, rng: &mut Rng, layers: &[&str], from: f32, sharp: bool) {
    let n = layers.len() as f32;
    for (i, fill) in layers.iter().enumerate() {
        let base = z.y + z.h * (from + (1.0 - from) * i as f32 / n);
        let amp = z.h * 0.085 * rng.range(0.8, 1.5);
        let parts: Vec<(f32, f32)> = (0..3).map(|k| (rng.range(0.7, 1.5) * (k + 1) as f32, rng.range(0.0, TAU))).collect();
        let steps = if sharp { 9 } else { 48 };
        let mut points = vec![(z.x, z.y + z.h)];
        for s in 0..=steps {
            let t = s as f32 / steps as f32;
            let rise: f32 = parts.iter().enumerate().map(|(k, (f, p))| (t * f * TAU * 0.8 + p).sin() / (k + 1) as f32).sum();
            let jag = if sharp { rng.range(-0.8, 0.8) } else { 0.0 };
            points.push((z.x + z.w * t, base + amp * (rise + jag)));
        }
        points.push((z.x + z.w, z.y + z.h));
        poly(out, &points, fill);
    }
}

fn sun(out: &mut String, z: Zone, paint: &Paint, rng: &mut Rng) {
    let r = z.w.min(z.h) * rng.range(0.13, 0.2);
    let (x, y) = (z.x + z.w * rng.range(0.25, 0.75), z.y + z.h * rng.range(0.2, 0.32));
    disc(out, x, y, r * 1.7, paint.ramps[0][1]);
    disc(out, x, y, r * 1.32, paint.ramps[0][2]);
    disc(out, x, y, r, paint.ramps[1][4]);
}

/// A case: the ground covered, ridge behind ridge.
fn ridges(out: &mut String, z: Zone, paint: &Paint, rng: &mut Rng) {
    sun(out, z, paint, rng);
    let r = paint.ramps[0];
    waves(out, z, rng, &[r[4], r[3], r[2], paint.ramps[1][2], r[1], r[0]], 0.42, true);
}

fn dunes(out: &mut String, z: Zone, paint: &Paint, rng: &mut Rng) {
    sun(out, z, paint, rng);
    let r = paint.ramps[0];
    waves(out, z, rng, &[r[3], paint.ramps[1][2], r[2], r[1]], 0.45, false);
}

/// A category as a comb: one filled cell a repository, nearest the middle first.
fn hexes(out: &mut String, z: Zone, scene: &Scene, paint: &Paint, rng: &mut Rng) {
    let r = z.w.max(z.h) / 15.0;
    let (dx, dy) = (r * 3f32.sqrt(), r * 1.5);
    let (cx, cy) = (z.x + z.w * rng.range(0.4, 0.6), z.y + z.h * rng.range(0.4, 0.6));
    let mut cells: Vec<(f32, f32, f32)> = Vec::new();
    for row in -12i32..=12 {
        for col in -12i32..=12 {
            let x = cx + dx * (col as f32 + if row.rem_euclid(2) == 1 { 0.5 } else { 0.0 });
            let y = cy + dy * row as f32;
            if x > z.x - r && x < z.x + z.w + r && y > z.y - r && y < z.y + z.h + r {
                cells.push(((x - cx).hypot(y - cy) + rng.next() * r * 1.4, x, y));
            }
        }
    }
    cells.sort_by(|a, b| a.0.total_cmp(&b.0));
    for (i, (_, x, y)) in cells.iter().enumerate() {
        let hex = |s: f32| -> Vec<(f32, f32)> {
            (0..6).map(|k| (PI / 6.0 + k as f32 * PI / 3.0).sin_cos()).map(|(b, a)| (x + a * r * s, y + b * r * s)).collect()
        };
        let own = i < scene.count as usize;
        poly(out, &hex(0.93), if own { paint.ramps[[0, 1, 0, 2, 0][i % 5]][[3, 2, 4, 3, 2][i % 5]] } else { paint.ramps[0][1] });
        if own && i % 3 == 0 {
            poly(out, &hex(0.45), paint.ramps[0][5]);
        }
    }
}

/// A lesson: quarter turns and discs that join by chance, as learning does.
fn blocks(out: &mut String, z: Zone, paint: &Paint, rng: &mut Rng) {
    let s = z.w.max(z.h) / 6.0;
    let (cols, rows) = ((z.w / s).ceil() as usize, (z.h / s).ceil() as usize);
    for i in 0..cols {
        for j in 0..rows {
            let (x, y) = (z.x + i as f32 * s, z.y + j as f32 * s);
            let (a, b) = (paint.ramps[rng.pick(3)], paint.ramps[rng.pick(2)]);
            poly(out, &[(x, y), (x + s, y), (x + s, y + s), (x, y + s)], a[rng.pick(3)]);
            let fill = b[3 + rng.pick(2)];
            match rng.pick(4) {
                0 => disc(out, x + s / 2.0, y + s / 2.0, s * 0.36, fill),
                1 => poly(out, &[(x, y), (x + s, y + s), (x, y + s)], fill),
                k => {
                    let (px, py) = if k == 2 { (x, y) } else { (x + s, y + s) };
                    let q = if k == 2 { s } else { -s };
                    let _ = write!(out, "<path d=\"M{px:.1} {py:.1}h{q:.1}a{s:.1} {s:.1} 0 0 1 {:.1} {q:.1}Z\" fill=\"{fill}\"/>", -q);
                }
            }
        }
    }
}

/// The site's own alphabet, large: strokes on a three by three lattice. `keep` is the share drawn.
fn lattice(out: &mut String, z: Zone, paint: &Paint, rng: &mut Rng, keep: f32) {
    let s = z.w.max(z.h) / 7.0;
    let (cols, rows) = ((z.w / s).ceil() as usize, (z.h / s).ceil() as usize);
    for i in 0..cols {
        for j in 0..rows {
            let (x, y) = (z.x + i as f32 * s, z.y + j as f32 * s);
            let pad = s * 0.06;
            let r = paint.ramps[[0, 0, 1, 0, 2][rng.pick(5)]];
            let shade = rng.pick(3);
            let _ = write!(
                out,
                "<rect x=\"{:.1}\" y=\"{:.1}\" width=\"{w:.1}\" height=\"{w:.1}\" rx=\"{:.1}\" fill=\"{}\"/>",
                x + pad,
                y + pad,
                s * 0.16,
                if shade == 2 { r[2] } else { r[1] },
                w = s - 2.0 * pad
            );
            if rng.next() > keep {
                continue;
            }
            let at = |k: usize| (x + s * (0.27 + 0.23 * (k % 3) as f32), y + s * (0.27 + 0.23 * (k / 3) as f32));
            let mut k = rng.pick(9);
            let mut d = format!("M{:.1} {:.1}", at(k).0, at(k).1);
            for _ in 0..2 + rng.pick(3) {
                let (c, l) = (k % 3, k / 3);
                let next: Vec<usize> = (0..9).filter(|m| *m != k && (m % 3).abs_diff(c) <= 1 && (m / 3).abs_diff(l) <= 1).collect();
                k = next[rng.pick(next.len())];
                let _ = write!(d, "L{:.1} {:.1}", at(k).0, at(k).1);
            }
            line(out, &d, s * 0.085, r[if shade == 0 { 3 } else { 4 }]);
        }
    }
}

/// A ready drawing in a window, as large as the zone allows.
fn figure(out: &mut String, z: Zone, scene: &Scene, paint: &Paint) {
    let shape = |w: f32, h: f32| (w / h).ln();
    let (w, h) = (z.w * 0.86, z.h * 0.84);
    let near = |f: &&Figure| (shape(f.w, f.h) - shape(w, h)).abs();
    let Some(f) = scene.figures.iter().min_by(|a, b| near(a).total_cmp(&near(b))) else { return };
    let pad = 22.0;
    let k = ((w - 2.0 * pad) / f.w).min((h - 2.0 * pad) / f.h);
    let (fw, fh) = (f.w * k, f.h * k);
    let (x, y) = (z.x + (z.w - fw) / 2.0, z.y + (z.h - fh) / 2.0);
    let _ = write!(
        out,
        "<rect x=\"{:.1}\" y=\"{:.1}\" width=\"{:.1}\" height=\"{:.1}\" rx=\"20\" fill=\"#111827\" stroke=\"{}\" stroke-width=\"3\"/>\
         <g transform=\"translate({x:.2} {y:.2}) scale({k:.4}) translate({} {})\">{}</g>",
        x - pad,
        y - pad,
        fw + 2.0 * pad,
        fh + 2.0 * pad,
        paint.ramps[0][3],
        -f.x,
        -f.y,
        f.svg
    );
}
