/** Check every link in the docs and list the broken ones. */
import { Component, Suspense, use, useState, type ReactNode } from 'react'

import styles from './App.module.scss'
import { failed, Fetcher, type Prober, type Response } from './fetch.ts'
import { LinkRow } from './LinkRow.tsx'
import { findLinks, htmlLinks, markdownFiles, unique } from './parse.ts'
import { SchemeToggle } from './SchemeToggle.tsx'

const MAX_CONCURRENCY = 8

class Report {
  checked = 0
  readonly broken: Response[] = []

  add(response: Response): void {
    this.checked++
    if (failed(response)) this.broken.push(response)
  }
}

class NoFilesError extends Error {
  override name = 'NoFilesError'
}

async function check(prober: Prober): Promise<Report> {
  const files = markdownFiles()
  if (files.length === 0) {
    throw new NoFilesError('no Markdown files in docs/')
  }

  const report = new Report()
  for (const [path, load] of files) {
    const text = await load()
    const links = unique([...findLinks(text), ...htmlLinks(text)])

    // one request per unique link; the prober limits how many run at once
    const responses = await Promise.all(links.map((url) => prober.head(url)))
    responses.forEach((response) => report.add(response))

    console.info(`${path}: ${links.length} links`)
  }

  return report
}

function Summary({ report }: { report: Promise<Report> }) {
  const { checked, broken } = use(report)
  const sorted = broken.toSorted((a, b) => a.url.localeCompare(b.url))

  return (
    <section className={styles.summary}>
      <h2>
        {checked} links, {broken.length} broken
      </h2>
      <ul>
        {sorted.map((response) => (
          <LinkRow key={response.url} response={response} />
        ))}
      </ul>
    </section>
  )
}

interface BoundaryState {
  error: Error | null
}

/** Shows why a check failed instead of unmounting the page. */
class ErrorBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  override state: BoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error }
  }

  override render() {
    const { error } = this.state
    if (error) return <p role="alert">{error.message}</p>
    return this.props.children
  }
}

export default function App() {
  const start = () => check(new Fetcher(MAX_CONCURRENCY))
  const [report, setReport] = useState(start)

  return (
    <main className={styles.app}>
      <header>
        <h1>linkcheck</h1>
        <button type="button" onClick={() => setReport(start())}>
          Check again
        </button>
        <SchemeToggle />
      </header>
      <ErrorBoundary>
        <Suspense fallback={<p className={styles.pending}>Checking…</p>}>
          <Summary report={report} />
        </Suspense>
      </ErrorBoundary>
    </main>
  )
}
