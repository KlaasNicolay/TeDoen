// Maakt de app-iconen (PNG) uit één SVG-tekening.
// Draaien met: NODE_PATH=$(npm root -g) node scripts/make-icons.mjs (vereist Playwright)
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');

// Volledig gevuld vlak: iOS en Android snijden zelf de hoeken af.
const tile = (size) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
  <rect width="64" height="64" fill="#2647c8"/>
  <g fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="1">
    <path d="M32 3 61 32 32 61 3 32Z"/>
    <path d="M0 0c9 4 14 9 16 16M64 0c-9 4-14 9-16 16M0 64c9-4 14-9 16-16M64 64c-9-4-14-9-16-16"/>
  </g>
  <path d="M19.5 33.5 28.5 42.5 45 22.5" fill="none" stroke="#fff" stroke-width="6.2" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

const rounded = (size) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
  <defs><clipPath id="c"><rect width="64" height="64" rx="14"/></clipPath></defs>
  <g clip-path="url(#c)">${tile(64).replace(/<\/?svg[^>]*>/g, '')}</g>
</svg>`;

const targets = [
  ['public/apple-touch-icon.png', 180, tile],
  ['public/icon-maskable-512.png', 512, tile],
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
