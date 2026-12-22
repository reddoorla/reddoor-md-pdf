import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RendererTimeoutError, renderMarkdownToPdf } from "../../src/lib/server/renderer";

const chromiumPath =
  process.env.PUPPETEER_EXECUTABLE_PATH ??
  (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : null) ??
  (existsSync("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
    ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    : null);

const skipIfNoChromium = chromiumPath ? describe : describe.skip;

skipIfNoChromium("renderMarkdownToPdf", () => {
  it("returns a buffer that begins with %PDF- and is > 1 KB", async () => {
    process.env.PUPPETEER_EXECUTABLE_PATH = chromiumPath!;
    const buf = await renderMarkdownToPdf("# Hello\n\nSome body text.");
    expect(buf.length).toBeGreaterThan(1024);
    expect(buf.slice(0, 5).toString("utf-8")).toBe("%PDF-");
  }, 30_000);

  it("rejects with RendererTimeoutError when the deadline is exceeded", async () => {
    process.env.PUPPETEER_EXECUTABLE_PATH = chromiumPath!;
    await expect(renderMarkdownToPdf("# tiny doc", { timeoutMs: 1 })).rejects.toBeInstanceOf(
      RendererTimeoutError,
    );
  }, 10_000);

  // md-to-pdf merges a document's front matter over its config, so on this
  // unauthenticated endpoint a paste could name files to read and write.
  it("does not read a local file named by front matter", async () => {
    process.env.PUPPETEER_EXECUTABLE_PATH = chromiumPath!;
    const dir = mkdtempSync(join(tmpdir(), "md-pdf-"));
    const secret = join(dir, "secret.txt");
    writeFileSync(secret, "front-matter-canary");
    const buf = await renderMarkdownToPdf(
      `---\nas_html: true\nstylesheet: ${secret}\n---\n# Hello\n`,
    );
    expect(buf.slice(0, 5).toString("utf-8")).toBe("%PDF-");
    expect(buf.toString("latin1")).not.toContain("front-matter-canary");
  }, 30_000);

  it("does not write to a path named by front matter", async () => {
    process.env.PUPPETEER_EXECUTABLE_PATH = chromiumPath!;
    const dir = mkdtempSync(join(tmpdir(), "md-pdf-"));
    const dest = join(dir, "written.pdf");
    const viaPdfOptions = join(dir, "written-by-pdf-options.pdf");
    const buf = await renderMarkdownToPdf(
      `---\ndest: ${dest}\npdf_options:\n  path: ${viaPdfOptions}\n---\n# Hello\n`,
    );
    expect(buf.slice(0, 5).toString("utf-8")).toBe("%PDF-");
    expect(existsSync(dest)).toBe(false);
    expect(existsSync(viaPdfOptions)).toBe(false);
  }, 30_000);

  it("ignores JSON front matter too", async () => {
    process.env.PUPPETEER_EXECUTABLE_PATH = chromiumPath!;
    const dir = mkdtempSync(join(tmpdir(), "md-pdf-"));
    const dest = join(dir, "written.pdf");
    await renderMarkdownToPdf(`---json\n{"dest": ${JSON.stringify(dest)}}\n---\n# Hello\n`);
    expect(existsSync(dest)).toBe(false);
  }, 30_000);

  // Passing gray_matter_options replaces md-to-pdf's own guard on the JS
  // engine, so the `javascript` entry is all that keeps a paste from eval.
  it("does not run JavaScript front matter", async () => {
    process.env.PUPPETEER_EXECUTABLE_PATH = chromiumPath!;
    const dir = mkdtempSync(join(tmpdir(), "md-pdf-"));
    for (const lang of ["js", "javascript"]) {
      const ran = join(dir, `ran-${lang}`);
      const body = `{x: require("fs").writeFileSync(${JSON.stringify(ran)}, "x")}`;
      await renderMarkdownToPdf(`---${lang}\n${body}\n---\n# Hello\n`);
      expect(existsSync(ran)).toBe(false);
    }
  }, 30_000);
});
