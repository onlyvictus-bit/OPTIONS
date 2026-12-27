//! Offline NDJSON validator. Errors never echo a book or expose deeper levels.
use of_core::{Retention, project_json};
use std::io::{self, BufRead, Write};
fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mode = match std::env::args().skip(1).collect::<Vec<_>>().as_slice() {
        [] => Retention::default(),
        [s] if s == "--save-200" => Retention::Explicit200,
        _ => return Err("Usage: of-core [--save-200]".into()),
    };
    let mut out = io::stdout().lock();
    let input = io::stdin();
    let mut input = input.lock();
    let mut line = Vec::with_capacity(32768);
    use std::io::Read;
    loop {
        line.clear();
        let n = (&mut input).take(1048578).read_until(b'\n', &mut line)?;
        if n == 0 {
            break;
        }
        if line.pop() != Some(b'\n') || line.len() > 1048576 {
            return Err("truncated or oversized input".into());
        }
        let projected = project_json(std::str::from_utf8(&line)?, mode)?;
        serde_json::to_writer(&mut out, &projected)?;
        writeln!(out)?;
        out.flush()?;
    }
    Ok(())
}
