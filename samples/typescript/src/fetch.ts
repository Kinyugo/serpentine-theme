/** HEAD requests, a limited number at a time. */
export const TIMEOUT_MS = 10_000;

export enum LinkStatus {
  Ok = "ok",
  Redirect = "redirect",
  Broken = "broken",
  Error = "error",
}

export interface Response {
  readonly url: string;
  readonly code: number | null;
  readonly status: LinkStatus;
}

export interface Prober {
  head(url: string): Promise<Response>;
}

export function classify(code: number): LinkStatus {
  if (code < 300) return LinkStatus.Ok;
  if (code < 400) return LinkStatus.Redirect;
  return LinkStatus.Broken;
}

export function failed({ status }: Response): boolean {
  return status === LinkStatus.Broken || status === LinkStatus.Error;
}

/** Checks links over HTTP, at most `limit` at a time. */
export class Fetcher implements Prober {
  #active = 0;
  readonly #waiting: Array<() => void> = [];

  constructor(
    readonly limit: number,
    readonly timeoutMs = TIMEOUT_MS,
  ) {}

  async head(url: string): Promise<Response> {
    await this.#acquire();

    try {
      const reply = await fetch(url, {
        method: "HEAD",
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      return { url, code: reply.status, status: classify(reply.status) };
    } catch {
      return { url, code: null, status: LinkStatus.Error };
    } finally {
      this.#release();
    }
  }

  async #acquire(): Promise<void> {
    if (this.#active < this.limit) {
      this.#active++;
      return;
    }

    await new Promise<void>((resolve) => this.#waiting.push(resolve));
  }

  // hand the slot straight to the next waiter, if any
  #release(): void {
    const next = this.#waiting.shift();
    if (next) {
      next();
    } else {
      this.#active--;
    }
  }
}
