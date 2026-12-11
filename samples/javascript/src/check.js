#!/usr/bin/env node
/** Check every link in a folder of Markdown files. */
import { readFile, stat } from "node:fs/promises";
import { basename } from "node:path";
import { parseArgs } from "node:util";

import { failed, Fetcher } from "./fetch.js";
import { findLinks, htmlLinks, markdownFiles, unique } from "./parse.js";

const MAX_CONCURRENCY = 8;

/** @import { Prober, Response } from "./fetch.js" */

export class Report {
  checked = 0;
  /** @type {Response[]} */
  broken = [];

  /** @param {Response} response */
  add(response) {
    this.checked++;
    if (failed(response)) this.broken.push(response);
  }
}

export class UsageError extends Error {
  name = "UsageError";
}

/**
 * @param {string} root
 * @param {Prober} prober
 */
export async function check(root, prober) {
  const info = await stat(root).catch(() => null);
  if (!info?.isDirectory()) {
    throw new UsageError(`${root} is not a directory`);
  }

  const report = new Report();
  for (const path of await markdownFiles(root)) {
    const text = await readFile(path, "utf8");
    const links = [...unique([...findLinks(text), ...htmlLinks(text)])];

    // one request per unique link; the prober limits how many run at once
    const responses = await Promise.all(links.map((url) => prober.head(url)));
    responses.forEach((response) => report.add(response));

    console.error(`${basename(path)}: ${links.length} links`);
  }

  return report;
}

/** @param {Report} report */
export function summary(report) {
  const statuses = Map.groupBy(report.broken, (response) => response.status);
  const lines = [`${report.checked} links, ${report.broken.length} broken`];

  for (const [status, responses] of statuses) {
    lines.push(`  ${status}: ${responses.length}`);
  }

  const sorted = report.broken.toSorted((a, b) => a.url.localeCompare(b.url));
  for (const { code, url } of sorted) lines.push(`  ${code ?? "---"} ${url}`);

  return lines.join("\n");
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { concurrency: { type: "string", short: "c" } },
  });

  const limit = Number(values.concurrency ?? MAX_CONCURRENCY);

  try {
    const report = await check(positionals[0] ?? "docs", new Fetcher(limit));
    console.log(summary(report));
    process.exitCode = report.broken.length > 0 ? 1 : 0;
  } catch (error) {
    if (!(error instanceof UsageError)) throw error;
    console.error(error.message);
    process.exitCode = 2;
  }
}

await main();
