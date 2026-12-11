/** Find the links in Markdown text and in the HTML inside it. */
import { readdir } from "node:fs/promises";
import { join } from "node:path";

export const LINK = /\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/g;
const HREF = /<a\s[^>]*href="(https?:\/\/[^"]+)"/gi;

/** The target of every Markdown link to an http(s) URL. */
export function findLinks(text: string): string[] {
  return Array.from(text.matchAll(LINK), ([, url]) => url!);
}

export function htmlLinks(text: string): string[] {
  return Array.from(text.matchAll(HREF), ([, url]) => url!);
}

export async function markdownFiles(root: string): Promise<string[]> {
  const names = await readdir(root, { recursive: true });

  return names
    .filter((name) => name.endsWith(".md"))
    .sort()
    .map((name) => join(root, name));
}

/** The items in first-seen order, without repeats. */
export function unique<T>(items: Iterable<T>): T[] {
  return [...new Set(items)];
}
