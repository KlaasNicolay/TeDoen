// Maakt de app-iconen (PNG): het tegeltje met het vinkje.
// Draaien met: NODE_PATH=$(npm root -g) node scripts/make-icons.mjs (vereist Playwright)
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');

const corner = `
  <path d="M8 33C21 31 31 21 33 8"/>
  <path fill="#2244b8" fill-opacity=".17" d="M9 9c9 1.5 13.5 6.5 13.5 13.5C15.5 22 10.5 18 9 9Z"/>
  <circle fill="#2244b8" stroke="none" cx="25" cy="9.5" r="1.9"/>
  <circle fill="#2244b8" stroke="none" cx="9.5" cy="25" r="1.9"/>`;

// De tekening van de tegel, in een vlak van 120 × 120.
const art = `
  <g fill="none" stroke="#2244b8" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
    <g>${corner}</g>
    <g transform="translate(120 0) scale(-1 1)">${corner}</g>
    <g transform="translate(0 120) scale(1 -1)">${corner}</g>
    <g transform="translate(120 120) scale(-1 -1)">${corner}</g>
    <path d="M38 62L54 78L84 42" stroke-width="11"/>
  </g>`;

// Egaal glazuurwit: een verloop maakt de PNG's tien keer zo groot zonder dat je het ziet.
const glaze = '';
const WHITE = '#fffdf8';

// Volledig gevuld vlak: iOS en Android snijden zelf de hoeken af. `scale` houdt de tekening binnen de veilige zone.
const full = (scale) => (size) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 120 120">
  ${glaze}
  <rect width="120" height="120" fill="${WHITE}"/>
  <g transform="translate(60 60) scale(${scale}) translate(-60 -60)">${art}</g>
</svg>`;

const rounded = (size) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 120 120">
  ${glaze}
  <rect x="3" y="3" width="114" height="114" rx="24" fill="${WHITE}" stroke="#2244b8" stroke-opacity=".3" stroke-width="1.5"/>
  <g transform="translate(60 60) scale(.9) translate(-60 -60)">${art}</g>
</svg>`;

const targets = [
  ['public/apple-touch-icon.png', 180, full(0.92)],
  ['public/icon-maskable-512.png', 512, full(0.72)],
  ['public/icon-192.png', 192, rounded],
  ['public/icon-512.png', 512, rounded],
];

const browser = await chromium.launch();
for (const [file, size, draw] of targets) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<body style="margin:0;background:transparent">${draw(size)}</body>`);
  await page.screenshot({ path: file, omitBackground: true });
  await page.close();
}
await browser.close();
console.log('Iconen gemaakt');
