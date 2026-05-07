// Generates PWA icons (any + maskable) from a source SVG.
// Maskable icons reserve a 10% safe zone padding on every side per W3C spec
// so the launcher can mask the result to any shape (circle, squircle, etc.).
//
// Run: node scripts/generate-icons.mjs

import { Resvg } from "@resvg/resvg-js";
import fs from "node:fs";
import path from "node:path";

const SRC = path.resolve(process.cwd(), "client/public/images/ai-avatar.svg");
const OUT = path.resolve(process.cwd(), "client/public/icons");

const STANDARD_SIZES = [48, 72, 96, 128, 144, 192, 384, 512];
const MASKABLE_SIZES = [192, 512];
const MASKABLE_PAD_PCT = 10;
const BG = "#fb923c"; // theme orange — fills the maskable safe zone behind the logo

fs.mkdirSync(OUT, { recursive: true });

const sourceSvg = fs.readFileSync(SRC, "utf8");

function render(svg, size) {
  const resvg = new Resvg(svg, {
    fitTo: { mode: "width", value: size },
    background: "rgba(0,0,0,0)",
  });
  return resvg.render().asPng();
}

// Build a maskable wrapper: full-bleed bg color, source SVG inset by safe-zone padding.
function maskableSvg(inner, size) {
  const inset = (size * MASKABLE_PAD_PCT) / 100;
  const innerSize = size - inset * 2;
  // inner is rendered at its native viewBox; we wrap in a parent SVG to position it.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" fill="${BG}"/>
  <g transform="translate(${inset} ${inset})">
    <svg width="${innerSize}" height="${innerSize}" viewBox="0 0 64 64">${stripOuterSvg(inner)}</svg>
  </g>
</svg>`;
}

function stripOuterSvg(svg) {
  // Drop the outer <svg ...> and </svg> so we can re-embed the contents in a wrapper.
  return svg.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
}

let count = 0;
for (const size of STANDARD_SIZES) {
  const png = render(sourceSvg, size);
  const file = path.join(OUT, `icon-${size}.png`);
  fs.writeFileSync(file, png);
  count++;
  console.log(`  ${file} (${png.length.toLocaleString()} bytes)`);
}

for (const size of MASKABLE_SIZES) {
  const wrapped = maskableSvg(sourceSvg, size);
  const png = render(wrapped, size);
  const file = path.join(OUT, `icon-maskable-${size}.png`);
  fs.writeFileSync(file, png);
  count++;
  console.log(`  ${file} (${png.length.toLocaleString()} bytes)`);
}

// Apple touch icon — Safari uses this when added to home screen.
const apple = render(sourceSvg, 180);
fs.writeFileSync(path.join(OUT, "apple-touch-icon.png"), apple);
count++;
console.log(`  apple-touch-icon.png 180x180`);

console.log(`\nGenerated ${count} icons → ${OUT}`);
