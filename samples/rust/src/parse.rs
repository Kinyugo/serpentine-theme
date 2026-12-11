//! Find the links in Markdown text and in the HTML inside it.
use std::collections::HashSet;
use std::hash::Hash;
use std::path::{Path, PathBuf};
use std::sync::LazyLock;
use std::{fs, io};

use regex::Regex;

pub static LINK: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"\[[^\]]*\]\((https?://[^)\s]+)\)").unwrap());
static HREF: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r#"(?i)<a\s[^>]*href="(https?://[^"]+)""#).unwrap()
});

/// The target of every Markdown link to an http(s) URL.
pub fn find_links(text: &str) -> Vec<String> {
    LINK.captures_iter(text).map(|c| c[1].to_string()).collect()
}

pub fn html_links(text: &str) -> Vec<String> {
    HREF.captures_iter(text).map(|c| c[1].to_string()).collect()
}

/// Every `.md` file under `root`, in sorted order.
pub fn markdown_files(root: &Path) -> io::Result<Vec<PathBuf>> {
    let mut files = Vec::new();
    for entry in fs::read_dir(root)? {
        let path = entry?.path();
        if path.is_dir() {
            files.extend(markdown_files(&path)?);
        } else if path.extension().is_some_and(|ext| ext == "md") {
            files.push(path);
        }
    }

    files.sort();
    Ok(files)
}

/// The items in first-seen order, without repeats.
pub fn unique<T: Eq + Hash + Clone>(
    items: impl IntoIterator<Item = T>,
) -> Vec<T> {
    let mut seen = HashSet::new();

    items
        .into_iter()
        .filter(|item| seen.insert(item.clone()))
        .collect()
}
