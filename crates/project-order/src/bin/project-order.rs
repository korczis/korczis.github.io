//! usage: project-order <policy.rhai> [rounds] < facts.json
//! Prints the order as JSON; with rounds, the median time of one ordering in milliseconds instead.
//! Exit 0, or 2 when it could not order: the policy or the facts are refused.
use project_order::arrange;
use std::{env, fs, io, process::ExitCode, time::Instant};

fn run() -> Result<String, String> {
    let args: Vec<String> = env::args().skip(1).collect();
    let file = args.first().ok_or("usage: project-order <policy.rhai> [rounds] < facts.json")?;
    let policy = fs::read_to_string(file).map_err(|e| format!("{file}: {e}"))?;
    let facts = io::read_to_string(io::stdin()).map_err(|e| format!("facts: {e}"))?;
    let answer = arrange(&facts, &policy)?;
    let Some(rounds) = args.get(1) else { return Ok(format!("{answer:#}")) };
    let rounds: usize = rounds.parse().map_err(|e| format!("rounds: {e}"))?;
    let mut times: Vec<f64> = (0..rounds.max(1))
        .map(|_| {
            let start = Instant::now();
            let _ = arrange(&facts, &policy);
            start.elapsed().as_secs_f64() * 1000.0
        })
        .collect();
    times.sort_by(f64::total_cmp);
    Ok(times[times.len() / 2].to_string())
}

fn main() -> ExitCode {
    match run() {
        Ok(text) => {
            println!("{text}");
            ExitCode::SUCCESS
        }
        Err(e) => {
            eprintln!("project-order: {e}");
            ExitCode::from(2)
        }
    }
}
