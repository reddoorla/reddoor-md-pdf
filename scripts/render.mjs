#!/usr/bin/env node
// Render markdown files to Reddoor-branded PDFs, each beside its source
// unless its front matter names a dest (a relative one is taken from the
// working directory):
//   node scripts/render.mjs <file.md> [more.md …]
//
// This calls md-to-pdf's API, not its CLI. The CLI waits on stdin before it
// does anything, renders stdin instead of the file when stdin carries text,
// and ignores a --config-file it cannot use with a warning at most: the .ts
// config loads without one and is never applied, so the PDF comes out A4.
// Here the config is imported (Node 22.18 or later), and the proxy is read on
// every run.
import path from "node:path";
import { mdToPdf } from "md-to-pdf";
import config from "../src/lib/server/pdf-config.ts";

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error("usage: node scripts/render.mjs <file.md> [more.md …]");
  process.exit(2);
}

const executablePath =
  process.env.CHROME_PATH ?? process.env.PUPPETEER_EXECUTABLE_PATH ?? "/usr/bin/chromium";
const proxy = process.env.HTTPS_PROXY;
const args = ["--no-sandbox", ...(proxy ? [`--proxy-server=${proxy}`] : [])];

for (const file of files) {
  const source = path.resolve(file);
  const dest = source.replace(/\.(md|markdown)$/i, "") + ".pdf";
  // Without a dest the API writes no file. Front matter may name another one,
  // so the line printed is the path md-to-pdf reports.
  const pdf = await mdToPdf(
    { path: source },
    { ...config, dest, launch_options: { executablePath, args } },
  );
  console.log(`${pdf.filename} (${pdf.content.length} bytes)`);
}
