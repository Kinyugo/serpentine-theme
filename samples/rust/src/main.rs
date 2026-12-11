//! Check every link in a folder of Markdown files.
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::process::ExitCode;
use std::{env, error, fmt, fs, io};

use crate::fetch::{Fetcher, Prober, Response, TIMEOUT, probe_all};
use crate::parse::{find_links, html_links, markdown_files, unique};

mod fetch;
mod parse;

const MAX_CONCURRENCY: usize = 8;

#[derive(Debug, Default)]
pub struct Report {
    pub checked: usize,
    pub broken: Vec<Response>,
}

impl Report {
    fn add(&mut self, response: Response) {
        self.checked += 1;
        if response.failed() {
            self.broken.push(response);
        }
    }
}

#[derive(Debug)]
pub enum CheckError {
    NotADirectory(PathBuf),
    Io(io::Error),
}

impl fmt::Display for CheckError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::NotADirectory(path) => {
                write!(f, "{} is not a directory", path.display())
            }
            Self::Io(err) => write!(f, "{err}"),
        }
    }
}

impl error::Error for CheckError {}

impl From<io::Error> for CheckError {
    fn from(err: io::Error) -> Self {
        Self::Io(err)
    }
}

pub fn check(root: &Path, prober: &impl Prober) -> Result<Report, CheckError> {
    if !root.is_dir() {
        return Err(CheckError::NotADirectory(root.to_path_buf()));
    }

    let mut report = Report::default();
    for path in markdown_files(root)? {
        let text = fs::read_to_string(&path)?;
        let links =
            unique(find_links(&text).into_iter().chain(html_links(&text)));

        // one request per unique link; at most MAX_CONCURRENCY run at once
        for response in probe_all(prober, &links, MAX_CONCURRENCY) {
            report.add(response);
        }

        let name = path.file_name().unwrap_or_default().to_string_lossy();
        eprintln!("{name}: {} links", links.len());
    }

    Ok(report)
}

#[must_use]
pub fn summary(report: &Report) -> String {
    let mut statuses = BTreeMap::new();
    for response in &report.broken {
        *statuses.entry(response.status).or_insert(0) += 1;
    }

    let mut lines = vec![format!(
        "{} links, {} broken",
        report.checked,
        report.broken.len()
    )];
    lines.extend(
        statuses
            .iter()
            .map(|(status, count)| format!("  {status}: {count}")),
    );

    let mut sorted: Vec<&Response> = report.broken.iter().collect();
    sorted.sort_by(|a, b| a.url.cmp(&b.url));
    for Response { code, url, .. } in sorted {
        let code = code.map_or("---".to_string(), |code| code.to_string());
        lines.push(format!("  {code} {url}"));
    }

    lines.join("\n")
}

fn main() -> ExitCode {
    let root = env::args().nth(1).unwrap_or_else(|| "docs".to_string());

    match check(Path::new(&root), &Fetcher::new(TIMEOUT)) {
        Ok(report) => {
            println!("{}", summary(&report));
            ExitCode::from(u8::from(!report.broken.is_empty()))
        }
        Err(err) => {
            eprintln!("{err}");
            ExitCode::from(2)
        }
    }
}
