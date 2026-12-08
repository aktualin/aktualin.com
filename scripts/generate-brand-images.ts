// Regenerates the static brand assets the fallback share preview and the
// JSON-LD publisher logo point at:
//   - /og-default.png  (1200x630 social card, used when a story has no cover)
//   - /logo.png        (512x512 publisher mark)
//
// Run with: npm run brand:images

import sharp from "sharp";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

async function ogDefault() {
  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#121317"/>
  <rect width="1200" height="10" fill="#d21e2b"/>
  <text x="90" y="300" font-family="Arial, Helvetica, sans-serif" font-size="118" font-weight="700" fill="#ffffff" letter-spacing="2">AKTUALIN</text>
  <text x="92" y="360" font-family="Arial, Helvetica, sans-serif" font-size="34" fill="#c9cdd6">Berita terkini yang jelas, berimbang, dan tepercaya.</text>
</svg>`;
  const buffer = Buffer.from(svg);
  await sharp(buffer, { density: 300 }).png().toFile(join(root, "public", "og-default.png"));
}

async function logo() {
  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="96" fill="#d21e2b"/>
  <text x="50%" y="56%" dominant-baseline="middle" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="240" font-weight="700" fill="#ffffff">A</text>
</svg>`;
  const buffer = Buffer.from(svg);
  await sharp(buffer, { density: 300 }).png().toFile(join(root, "public", "logo.png"));
}

async function main() {
  await ogDefault();
  await logo();
  console.log("Brand assets written to public/og-default.png and public/logo.png");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
