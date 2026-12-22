import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const chrome = process.env.PUPPETEER_EXECUTABLE_PATH ?? process.env.CHROME_PATH;

// The md-to-pdf CLI waits on stdin, renders stdin instead of the file when it
// carries text, and falls back to A4 when it cannot use the config. The
// script must do none of the three, so this run leaves stdin open with text.
(chrome ? describe : describe.skip)("scripts/render.mjs", () => {
  it("writes a letter PDF beside the file while stdin stays open", async () => {
    const dir = mkdtempSync(join(tmpdir(), "md-pdf-render-"));
    writeFileSync(
      join(dir, "doc.md"),
      "---\ndocument_title: from-the-file\n---\n# From the file\n",
    );
    const child = spawn("node", ["scripts/render.mjs", join(dir, "doc.md")], {
      env: { ...process.env, CHROME_PATH: chrome },
      stdio: ["pipe", "pipe", "inherit"],
    });
    try {
      child.stdin.write("# From stdin\n");
      const code = await new Promise((resolve) => child.on("exit", resolve));
      expect(code).toBe(0);
      expect(existsSync(join(dir, "doc.pdf"))).toBe(true);
      const pdf = readFileSync(join(dir, "doc.pdf")).toString("latin1");
      expect(pdf.slice(0, 5)).toBe("%PDF-");
      expect(pdf.match(/\/MediaBox\s*\[([^\]]*)\]/)?.[1].trim()).toBe("0 0 612 792");
      // Only the file's own front matter can give the PDF this title.
      expect(pdf.match(/\/Title\s*\(([^)]*)\)/)?.[1]).toBe("from-the-file");
    } finally {
      child.kill();
    }
  }, 30_000);
});
