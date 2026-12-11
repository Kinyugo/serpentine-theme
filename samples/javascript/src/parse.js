/** Find the links in Markdown text and in the HTML inside it. */
import { readdir } from "node:fs/promises";
import { join } from "node:path";

export const LINK = /\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/g;
const HREF = /<a\s[^>]*href="(https?:\/\/[^"]+)"/gi;

/**
 * The target of every Markdown link to an http(s) URL.
 * @param {string} text
 * @returns {string[]}
 */
export function findLinks(text) {
  return Array.from(text.matchAll(LINK), ([, url]) => url);
}

/** @param {string} text */
export function htmlLinks(text) {
  return Array.from(text.matchAll(HREF), ([, url]) => url);
}

/** @param {string} root */
export async function markdownFiles(root) {
  const names = await readdir(root, { recursive: true });

  return names
    .filter((name) => name.endsWith(".md"))
    .sort()
    .map((name) => join(root, name));
}

/**
 * The items in first-seen order, without repeats.
 * @template T
 * @param {Iterable<T>} items
 * @returns {Generator<T>}
 */
export function* unique(items) {
  const seen = new Set();

  for (const item of items) {
    if (seen.has(item)) continue;

    seen.add(item);
    yield item;
  }
}
