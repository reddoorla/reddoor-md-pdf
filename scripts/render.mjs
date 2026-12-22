#!/usr/bin/env node
// Render markdown files to Reddoor-branded PDFs, each beside its source:
//   node scripts/render.mjs <file.md> [more.md …]
//
// This calls md-to-pdf's API, not its CLI. The CLI waits on stdin before it
// does anything, renders stdin instead of the file when stdin carries text,
// and only warns when it cannot read --config-file (the PDF then comes out A4
// in Inter). Here the config is imported, and the proxy is read on every run.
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
  // basedir is the document's folder, so its relative images load from there.
  const pdf = await mdToPdf(
    { path: source },
    { ...config, basedir: path.dirname(source), dest, launch_options: { executablePath, args } },
  );
  if (!pdf?.content?.length) throw new Error(`no PDF was produced for ${file}`);
  console.log(`${dest} (${pdf.content.length} bytes)`);
}
