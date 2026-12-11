//! HEAD requests, a limited number at a time.
use std::fmt;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::thread;
use std::time::Duration;

use ureq::Agent;

pub const TIMEOUT: Duration = Duration::from_secs(10);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum LinkStatus {
    Ok,
    Redirect,
    Broken,
    Error,
}

impl fmt::Display for LinkStatus {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let name = match self {
            Self::Ok => "ok",
            Self::Redirect => "redirect",
            Self::Broken => "broken",
            Self::Error => "error",
        };

        f.write_str(name)
    }
}

#[derive(Debug, Clone)]
pub struct Response {
    pub url: String,
    pub code: Option<u16>,
    pub status: LinkStatus,
}

impl Response {
    pub fn failed(&self) -> bool {
        matches!(self.status, LinkStatus::Broken | LinkStatus::Error)
    }
}

/// Anything that can check one link; shared between the worker threads.
pub trait Prober: Sync {
    fn head(&self, url: &str) -> Response;
}

pub fn classify(code: u16) -> LinkStatus {
    match code {
        ..300 => LinkStatus::Ok,
        300..400 => LinkStatus::Redirect,
        _ => LinkStatus::Broken,
    }
}

/// Checks links over HTTP.
pub struct Fetcher {
    agent: Agent,
}

impl Fetcher {
    pub fn new(timeout: Duration) -> Self {
        let config = Agent::config_builder()
            .timeout_global(Some(timeout))
            .http_status_as_error(false)
            .build();

        Self {
            agent: config.into(),
        }
    }
}

impl Prober for Fetcher {
    fn head(&self, url: &str) -> Response {
        let (code, status) = match self.agent.head(url).call() {
            Ok(reply) => {
                let code = reply.status().as_u16();
                (Some(code), classify(code))
            }
            Err(_) => (None, LinkStatus::Error),
        };

        Response {
            url: url.to_string(),
            code,
            status,
        }
    }
}

/// Probe every link, at most `limit` at a time, in the order given.
pub fn probe_all<P: Prober>(
    prober: &P,
    links: &[String],
    limit: usize,
) -> Vec<Response> {
    let next = AtomicUsize::new(0);

    let mut results: Vec<(usize, Response)> = thread::scope(|scope| {
        let workers: Vec<_> = (0..limit.min(links.len()))
            .map(|_| {
                // each worker takes the next unclaimed link until none are left
                scope.spawn(|| {
                    let mut done = Vec::new();

                    loop {
                        let index = next.fetch_add(1, Ordering::Relaxed);
                        let Some(url) = links.get(index) else { break };
                        done.push((index, prober.head(url)));
                    }

                    done
                })
            })
            .collect();

        workers
            .into_iter()
            .flat_map(|worker| worker.join().expect("worker panicked"))
            .collect()
    });

    results.sort_by_key(|(index, _)| *index);
    results.into_iter().map(|(_, response)| response).collect()
}
