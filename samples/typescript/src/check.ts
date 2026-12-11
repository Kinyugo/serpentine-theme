#!/usr/bin/env node
/** Check every link in a folder of Markdown files. */
import { readFile, stat } from "node:fs/promises";
import { basename } from "node:path";

import { failed, Fetcher, type Prober, type Response } from "./fetch.js";
import { findLinks, htmlLinks, markdownFiles, unique } from "./parse.js";

const MAX_CONCURRENCY = 8;

export class Report {
  checked = 0;
  readonly broken: Response[] = [];

  add(response: Response): void {
    this.checked++;
    if (failed(response)) this.broken.push(response);
  }
}

export class UsageError extends Error {
  override name = "UsageError";
}

export async function check(root: string, prober: Prober): Promise<Report> {
  if (!(await stat(root)).isDirectory()) {
    throw new UsageError(`${root} is not a directory`);
  }

  const report = new Report();
  for (const path of await markdownFiles(root)) {
    const text = await readFile(path, "utf8");
    const links = unique([...findLinks(text), ...htmlLinks(text)]);

    // one request per unique link; the prober limits how many run at once
    const responses = await Promise.all(links.map((url) => prober.head(url)));
    responses.forEach((response) => report.add(response));

    console.error(`${basename(path)}: ${links.length} links`);
  }

  return report;
}

export function summary(report: Report): string {
  const statuses = Map.groupBy(report.broken, (response) => response.status);
  const lines = [`${report.checked} links, ${report.broken.length} broken`];

  for (const [status, responses] of statuses) {
    lines.push(`  ${status}: ${responses.length}`);
  }

  const sorted = report.broken.toSorted((a, b) => a.url.localeCompare(b.url));
  for (const { code, url } of sorted) lines.push(`  ${code ?? "---"} ${url}`);

  return lines.join("\n");
}

async function main(): Promise<void> {
  const root = process.argv[2] ?? "docs";

  try {
    const report = await check(root, new Fetcher(MAX_CONCURRENCY));
    console.log(summary(report));
    process.exitCode = report.broken.length > 0 ? 1 : 0;
  } catch (error) {
    if (!(error instanceof UsageError)) throw error;
    console.error(error.message);
    process.exitCode = 2;
  }
}

await main();
