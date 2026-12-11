/** HEAD requests from the browser, a limited number at a time. */
export const TIMEOUT_MS = 10_000

// erasableSyntaxOnly rules out `enum`: a constant object and its value type
export const LinkStatus = {
  Ok: 'ok',
  Redirect: 'redirect',
  Broken: 'broken',
  Error: 'error',
} as const
export type LinkStatus = (typeof LinkStatus)[keyof typeof LinkStatus]

export interface Response {
  readonly url: string
  readonly code: number | null
  readonly status: LinkStatus
}

export interface Prober {
  head(url: string): Promise<Response>
}

export function classify(code: number): LinkStatus {
  if (code < 300) return LinkStatus.Ok
  if (code < 400) return LinkStatus.Redirect
  return LinkStatus.Broken
}

export function failed({ status }: Response): boolean {
  return status === LinkStatus.Broken || status === LinkStatus.Error
}

async function reachable(url: string, signal: AbortSignal): Promise<boolean> {
  try {
    await fetch(url, { method: 'HEAD', mode: 'no-cors', signal })
    return true
  } catch {
    return false
  }
}

/** Checks links over HTTP, at most `limit` at a time. */
export class Fetcher implements Prober {
  #active = 0
  readonly #waiting: Array<() => void> = []
  readonly limit: number
  readonly timeoutMs: number

  constructor(limit: number, timeoutMs = TIMEOUT_MS) {
    this.limit = limit
    this.timeoutMs = timeoutMs
  }

  async head(url: string): Promise<Response> {
    await this.#acquire()
    const signal = AbortSignal.timeout(this.timeoutMs)

    try {
      const reply = await fetch(url, { method: 'HEAD', signal })
      return { url, code: reply.status, status: classify(reply.status) }
    } catch {
      // most servers don't allow other origins: an opaque reply still proves
      // the host answered, though the browser hides its status code
      const answered = await reachable(url, signal)
      const status = answered ? LinkStatus.Ok : LinkStatus.Error
      return { url, code: null, status }
    } finally {
      this.#release()
    }
  }

  async #acquire(): Promise<void> {
    if (this.#active < this.limit) {
      this.#active++
      return
    }

    await new Promise<void>((resolve) => this.#waiting.push(resolve))
  }

  // hand the slot straight to the next waiter, if any
  #release(): void {
    const next = this.#waiting.shift()
    if (next) {
      next()
    } else {
      this.#active--
    }
  }
}
