/** HEAD requests, a limited number at a time. */
export const TIMEOUT_MS = 10_000;

export const LinkStatus = Object.freeze({
  Ok: "ok",
  Redirect: "redirect",
  Broken: "broken",
  Error: "error",
});
/** @typedef {(typeof LinkStatus)[keyof typeof LinkStatus]} LinkStatus */

/**
 * @typedef {object} Response
 * @property {string} url
 * @property {number | null} code
 * @property {LinkStatus} status
 */

/**
 * Anything that can check a link: a {@link Fetcher}, or a stub in tests.
 * @typedef {{ head(url: string): Promise<Response> }} Prober
 */

/** @param {number} code */
export function classify(code) {
  if (code < 300) return LinkStatus.Ok;
  if (code < 400) return LinkStatus.Redirect;
  return LinkStatus.Broken;
}

/** @param {Response} response */
export function failed({ status }) {
  return status === LinkStatus.Broken || status === LinkStatus.Error;
}

/** Checks links over HTTP, at most `limit` at a time. */
export class Fetcher {
  #active = 0;
  /** @type {Array<(value: void) => void>} */
  #waiting = [];

  /**
   * @param {number} limit
   * @param {number} [timeoutMs]
   */
  constructor(limit, timeoutMs = TIMEOUT_MS) {
    this.limit = limit;
    this.timeoutMs = timeoutMs;
  }

  /**
   * @param {string} url
   * @returns {Promise<Response>}
   */
  async head(url) {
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

  get pending() {
    return this.#waiting.length;
  }

  async #acquire() {
    if (this.#active < this.limit) {
      this.#active++;
      return;
    }

    await new Promise((resolve) => this.#waiting.push(resolve));
  }

  // hand the slot straight to the next waiter, if any
  #release() {
    const next = this.#waiting.shift();
    if (next) {
      next();
    } else {
      this.#active--;
    }
  }
}
