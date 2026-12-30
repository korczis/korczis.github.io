//! social-card REQUEST.json                    lay every card out and report what does not fit
//! social-card REQUEST.json OUT STORE           draw them into OUT, keeping each under its hash in STORE
//! social-card REQUEST.json --time N            the fastest of N turns of the first card, in ms
//! The report is one JSON line; exit 1 when it has findings, 2 when the request cannot be read.

use social_card::{card, run};
use std::path::Path;
use std::process::ExitCode;
use std::time::Instant;

fn time(request: &run::Request, rounds: usize) -> Result<f64, String> {
    let (card, format) = (request.cards.first().ok_or("no card")?, request.formats.first().ok_or("no format")?);
    let mut times = Vec::new();
    for _ in 0..rounds.max(1) {
        let start = Instant::now();
        card::render(&card::svg(card, format)?)?;
        times.push(start.elapsed().as_secs_f64() * 1000.0);
    }
    Ok(times.into_iter().fold(f64::MAX, f64::min))
}

fn work(args: &[String]) -> Result<bool, String> {
    let file = args.first().ok_or("usage: social-card REQUEST.json [OUT STORE | --time N]")?;
    let text = std::fs::read_to_string(file).map_err(|e| format!("{file}: {e}"))?;
    let request: run::Request = serde_json::from_str(&text).map_err(|e| format!("{file}: {e}"))?;
    if args.get(1).is_some_and(|a| a == "--time") {
        println!("{}", time(&request, args.get(2).and_then(|n| n.parse().ok()).unwrap_or(5))?);
        return Ok(true);
    }
    let place = args.get(1).zip(args.get(2)).map(|(o, s)| (Path::new(o), Path::new(s)));
    let threads = std::thread::available_parallelism().map_or(1, usize::from);
    let report = run::all(&request, place, threads).map_err(|e| e.to_string())?;
    println!("{}", serde_json::to_string(&report).map_err(|e| e.to_string())?);
    Ok(report.findings.is_empty())
}

fn main() -> ExitCode {
    match work(&std::env::args().skip(1).collect::<Vec<_>>()) {
        Ok(true) => ExitCode::SUCCESS,
        Ok(false) => ExitCode::from(1),
        Err(what) => {
            eprintln!("social-card: {what}");
            ExitCode::from(2)
        }
    }
}
