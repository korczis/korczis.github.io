//! Every card in every format: drawn once, kept under the hash of what it was drawn from, and linked
//! into the folder the site is built from. A second run draws only what changed.

use crate::card::{render, svg, Card, Format};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashSet;
use std::fs;
use std::path::Path;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Request {
    pub formats: Vec<Format>,
    /// The most all pictures may weigh together: GitHub Pages publishes no more than 1 GB.
    pub max_total: usize,
    pub cards: Vec<Card>,
}

#[derive(Default, Debug, Serialize)]
pub struct Report {
    pub pictures: usize,
    pub drawn: usize,
    pub bytes: usize,
    pub largest: usize,
    pub findings: Vec<String>,
}

/// Raised when the same SVG would give other bytes: another renderer, palette or encoder.
const RENDERER: &str = "resvg 0.45.1, 24 colours, 1";

fn key(svg: &str) -> String {
    let hash = Sha256::new().chain_update(RENDERER).chain_update(svg).finalize();
    hash.iter().take(16).map(|b| format!("{b:02x}")).collect()
}

/// A picture is kept whole or drawn again: a PNG ends with its IEND chunk.
fn whole(file: &Path) -> bool {
    fs::read(file).is_ok_and(|bytes| bytes.ends_with(b"IEND\xaeB`\x82"))
}

/// The folder's name is only ever moved onto a finished link. Never copied over: the name may already
/// be this very file, and copying a file onto itself empties it, in the store too.
fn link(from: &Path, to: &Path) -> std::io::Result<()> {
    let part = to.with_extension(format!("{}.part", std::process::id()));
    fs::hard_link(from, &part).or_else(|_| fs::copy(from, &part).map(|_| ()))?;
    fs::rename(&part, to)?;
    // Moving one link of a file onto another does nothing and leaves both.
    if part.exists() {
        fs::remove_file(&part)?;
    }
    Ok(())
}

/// One picture into the store and the folder -> (bytes, drawn now).
fn one(card: &Card, format: &Format, place: Option<(&Path, &Path)>, used: &Mutex<HashSet<String>>) -> Result<(usize, bool), String> {
    let text = svg(card, format)?;
    let Some((out, store)) = place else { return Ok((0, false)) };
    let name = format!("{}.png", key(&text));
    let kept = store.join(&name);
    let io = |e: std::io::Error| format!("{} ({}): {e}", card.name, format.id);
    let known = whole(&kept);
    if !known {
        let part = store.join(format!("{name}.{}.part", std::process::id()));
        fs::write(&part, render(&text)?).map_err(io)?;
        fs::rename(&part, &kept).map_err(io)?;
    }
    let bytes = fs::metadata(&kept).map_err(io)?.len() as usize;
    link(&kept, &out.join(format!("{}{}.png", card.name, format.suffix))).map_err(io)?;
    used.lock().expect("no thread panicked").insert(name);
    if bytes > format.max_bytes {
        return Err(format!("{} ({}): {bytes} bytes, over the {} of its format", card.name, format.id, format.max_bytes));
    }
    Ok((bytes, !known))
}

/// Lay out every card, and with `place` (the folder, the store) draw it there and remove the rest.
pub fn all(request: &Request, place: Option<(&Path, &Path)>, threads: usize) -> std::io::Result<Report> {
    if let Some((out, store)) = place {
        fs::create_dir_all(out)?;
        fs::create_dir_all(store)?;
    }
    let jobs: Vec<(&Card, &Format)> = request.cards.iter().flat_map(|c| request.formats.iter().map(move |f| (c, f))).collect();
    let (next, used, report) = (AtomicUsize::new(0), Mutex::new(HashSet::new()), Mutex::new(Report::default()));
    std::thread::scope(|scope| {
        for _ in 0..threads.max(1) {
            scope.spawn(|| {
                while let Some((card, format)) = jobs.get(next.fetch_add(1, Ordering::Relaxed)) {
                    let done = one(card, format, place, &used);
                    let mut r = report.lock().expect("no thread panicked");
                    r.pictures += 1;
                    match done {
                        Ok((bytes, drawn)) => {
                            r.bytes += bytes;
                            r.largest = r.largest.max(bytes);
                            r.drawn += usize::from(drawn);
                        }
                        Err(what) => r.findings.push(what),
                    }
                }
            });
        }
    });
    let mut report = report.into_inner().expect("no thread panicked");
    let mut names = HashSet::new();
    for card in &request.cards {
        if !names.insert(card.name.as_str()) {
            report.findings.push(format!("{}: two pages name this card", card.name));
        }
    }
    if report.bytes > request.max_total {
        report.findings.push(format!("all pictures weigh {} bytes, over {}", report.bytes, request.max_total));
    }
    report.findings.sort();
    if let Some((out, store)) = place {
        let wanted: HashSet<String> = jobs.iter().map(|(c, f)| format!("{}{}.png", c.name, f.suffix)).collect();
        sweep(out, &wanted)?;
        sweep(store, &used.into_inner().expect("no thread panicked"))?;
    }
    Ok(report)
}

fn sweep(dir: &Path, wanted: &HashSet<String>) -> std::io::Result<()> {
    for entry in fs::read_dir(dir)? {
        let entry = entry?;
        if !wanted.contains(entry.file_name().to_string_lossy().as_ref()) {
            fs::remove_file(entry.path())?;
        }
    }
    Ok(())
}
