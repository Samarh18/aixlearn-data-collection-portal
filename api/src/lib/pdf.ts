import { createCanvas } from "@napi-rs/canvas";
import { createHash } from "node:crypto";
import { dirname, join, sep } from "node:path";

const MAX_PAGES = 200;
const MIN_TEXT = 200; // characters before the text is trusted to identify a file

export type PdfResult =
  | { ok: true; sha256: Buffer; textSha256: Buffer | null }
  | { ok: false; key: "vNotPdf" | "vPdfLocked" | "vPdfBroken" | "vPdfBlank" };

const hash = (data: Uint8Array | string) => createHash("sha256").update(data).digest();

export async function checkPdf(name: string, bytes: Buffer): Promise<PdfResult> {
  if (!/\.pdf$/i.test(name) || bytes.subarray(0, 5).toString("latin1") !== "%PDF-") return { ok: false, key: "vNotPdf" };
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const assets = (folder: string) => join(dirname(require.resolve("pdfjs-dist/package.json")), folder) + sep;
  const task = getDocument({
    data: new Uint8Array(bytes), standardFontDataUrl: assets("standard_fonts"), cMapUrl: assets("cmaps"),
    cMapPacked: true, wasmUrl: assets("wasm"), useSystemFonts: false, verbosity: 0,
  });
  try {
    const doc = await task.promise;
    const pages = Math.min(doc.numPages, MAX_PAGES);

    // Blank means a reader sees nothing: every page renders as one flat colour.
    let blank = true;
    for (let n = 1; n <= pages && blank; n++) {
      const page = await doc.getPage(n);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(1, 800 / Math.max(size.width, size.height)) });
      const canvas = createCanvas(Math.max(1, Math.ceil(viewport.width)), Math.max(1, Math.ceil(viewport.height)));
      await page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport }).promise;
      const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
      const pixels = new Uint32Array(data.buffer, data.byteOffset, data.length / 4);
      blank = pixels.every(p => p === pixels[0]);
    }
    if (blank) return { ok: false, key: "vPdfBlank" };

    let text = "";
    try {
      for (let n = 1; n <= pages; n++) {
        const content = await (await doc.getPage(n)).getTextContent();
        text += content.items.map(item => ("str" in item ? item.str : "")).join(" ") + " ";
      }
    } catch {
      text = ""; // unreadable text: the file's own fingerprint decides
    }
    const normal = text.normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
    return { ok: true, sha256: hash(bytes), textSha256: normal.length >= MIN_TEXT ? hash(normal) : null };
  } catch (error) {
    return { ok: false, key: (error as Error)?.name === "PasswordException" ? "vPdfLocked" : "vPdfBroken" };
  } finally {
    await task.destroy();
  }
}
