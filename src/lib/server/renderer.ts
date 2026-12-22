import { mdToPdf } from "md-to-pdf";
import pdfConfig from "./pdf-config";

export class RendererError extends Error {
  constructor(message = "Renderer error.", options?: { cause?: unknown }) {
    super(message, options);
    this.name = "RendererError";
  }
}

export class RendererTimeoutError extends RendererError {
  constructor(message = "Render timed out.") {
    super(message);
    this.name = "RendererTimeoutError";
  }
}

export type RenderOptions = { timeoutMs?: number };

const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_CHROMIUM = "/usr/bin/chromium";

// md-to-pdf merges a document's front matter over its whole config, so a
// pasted `dest`, `stylesheet`, `script` or `pdf_options.path` would write and
// read files on this server. The endpoint takes input from anyone with the
// URL, so every front-matter engine gray-matter ships parses to nothing: the
// block is still stripped from the page, and none of it reaches the config.
// Passing this option replaces md-to-pdf's own guard on the JS engine, so the
// `javascript` entry here is what keeps front matter from being evaluated.
const ignoreFrontMatter = () => ({});
const GRAY_MATTER_OPTIONS = {
  engines: { yaml: ignoreFrontMatter, json: ignoreFrontMatter, javascript: ignoreFrontMatter },
};

export async function renderMarkdownToPdf(
  markdown: string,
  opts: RenderOptions = {},
): Promise<Buffer> {
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const executablePath = process.env.PUPPETEER_EXECUTABLE_PATH ?? DEFAULT_CHROMIUM;

  const renderPromise = (async () => {
    try {
      const result = await mdToPdf({ content: markdown }, {
        ...pdfConfig,
        gray_matter_options: GRAY_MATTER_OPTIONS,
        launch_options: {
          executablePath,
          headless: true,
          args: ["--no-sandbox", "--disable-setuid-sandbox"],
        },
      } as never);
      if (!result || !result.content) {
        throw new RendererError("Renderer produced no output.");
      }
      return Buffer.from(result.content);
    } catch (err) {
      if (err instanceof RendererError) throw err;
      throw new RendererError("Renderer error.", { cause: err });
    }
  })();

  let timer: NodeJS.Timeout | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new RendererTimeoutError()), timeoutMs);
  });

  try {
    return await Promise.race([renderPromise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
