import puppeteer from "puppeteer";
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE = path.resolve(__dirname, "../../templates/vocab.html");
const FONTS_DIR = path.resolve(__dirname, "../../fonts");

const FONT_CANDIDATES = [
  { file: "NotoSansBengali.woff2", mime: "woff2", format: "woff2" },
  { file: "NotoSansBengali-Regular.woff2", mime: "woff2", format: "woff2" },
  { file: "NotoSansBengali.ttf", mime: "ttf", format: "truetype" },
  { file: "NotoSansBengali-Regular.ttf", mime: "ttf", format: "truetype" }
];

async function loadFont() {
  for (const c of FONT_CANDIDATES) {
    const full = path.join(FONTS_DIR, c.file);
    try {
      const buf = await fs.readFile(full);
      return { ...c, buf };
    } catch {
      // try next
    }
  }
  throw new Error("No Bengali font found in backend/fonts (expected NotoSansBengali.woff2 or .ttf)");
}

export async function generatePdf(entries) {
  const [htmlRaw, font] = await Promise.all([
    fs.readFile(TEMPLATE, "utf8"),
    loadFont()
  ]);

  const fontB64 = font.buf.toString("base64");
  const dataScript =
    `<script>window.__DATA__ = ${JSON.stringify(entries).replace(/</g, "\\u003c")};</script>`;

  const html = htmlRaw
    .replace("__FONT_MIME__", font.mime)
    .replace("__FONT_B64__", fontB64)
    .replace("__FONT_FORMAT__", font.format)
    .replace("</head>", dataScript + "</head>");

  const browser = await puppeteer.launch({
    headless: true,
    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu"
    ]
  });

  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "networkidle0" });

    return await page.pdf({
      format: "A4",
      printBackground: true,
      margin: { top: 0, right: 0, bottom: 0, left: 0 },
      preferCSSPageSize: true
    });
  } finally {
    await browser.close();
  }
}