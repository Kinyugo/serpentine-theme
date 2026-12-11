/** Find the links in Markdown text and in the HTML inside it. */
export const LINK = /\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/g

/** The target of every Markdown link to an http(s) URL. */
export function findLinks(text: string): string[] {
  return Array.from(text.matchAll(LINK), ([, url]) => url)
}

// the browser's own HTML parser rather than a pattern: it sees only real tags
export function htmlLinks(text: string): string[] {
  const page = new DOMParser().parseFromString(text, 'text/html')
  const anchors = page.querySelectorAll<HTMLAnchorElement>('a[href^="http"]')
  return Array.from(anchors, (anchor) => anchor.href)
}

export type Loader = () => Promise<string>

/** Every Markdown file in the shared docs, by path, each loaded on demand. */
export function markdownFiles(): [string, Loader][] {
  const files = import.meta.glob<string>('../../docs/**/*.md', {
    query: '?raw',
    import: 'default',
  })

  return Object.entries(files).sort(([a], [b]) => a.localeCompare(b))
}

/** The items in first-seen order, without repeats. */
export function unique<T>(items: Iterable<T>): T[] {
  return [...new Set(items)]
}
