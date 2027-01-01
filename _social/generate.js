// Creates the social preview images that the built pages link to (see _plugins/social_images.rb).
// Usage: node generate.js, after the Jekyll build. SITE_DIR points it at another build.
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'node-html-parser';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));
const siteDir = resolve(process.env.SITE_DIR || join(here, '../_site'));
const FOLDER = '/images/social/';
const DEFAULT_IMAGE = `${FOLDER}default.png`;
const WORKERS = 4;

const dataUrl = (type, file) => `data:${type};base64,${readFileSync(file).toString('base64')}`;

/** The text for every image, by path. It comes from the meta tags, so it matches the shared link. */
function findCards() {
  const cards = new Map();
  for (const entry of readdirSync(siteDir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.html')) continue;
    const page = parse(readFileSync(join(entry.parentPath, entry.name), 'utf8'));
    const meta = (property) => page.querySelector(`meta[property="${property}"]`)?.getAttribute('content');

    const image = meta('og:image');
    if (!image) continue;
    const path = decodeURIComponent(new URL(image).pathname);
    if (!path.startsWith(FOLDER) || cards.has(path)) continue;

    if (path === DEFAULT_IMAGE) {
      cards.set(path, { title: meta('og:site_name'), site: 'devopsjournal.io', detail: 'GitHub, DevOps and supply chain security' });
    } else {
      const date = new Date(meta('article:published_time'));
      cards.set(path, {
        title: meta('og:title'),
        site: meta('og:site_name'),
        detail: date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
      });
    }
  }
  return cards;
}

/** Runs in the browser: fill in the card, with the largest title that fits. */
function fillCard(card) {
  for (const id of ['title', 'site', 'detail']) document.getElementById(id).textContent = card[id];
  const title = document.getElementById('title');
  const room = document.getElementById('middle').clientHeight - 60;
  // Only break a word when it does not fit at the smallest size
  for (const wrap of ['normal', 'anywhere']) {
    title.style.overflowWrap = wrap;
    for (let size = 80; size >= 36; size -= 2) {
      title.style.fontSize = `${size}px`;
      if (title.scrollHeight <= room && title.scrollWidth <= title.clientWidth) return true;
    }
  }
  return false;
}

const cards = findCards();
if (cards.size === 0) throw new Error(`No pages in ${siteDir} link to an image in ${FOLDER}`);

const font = dataUrl('font/woff2', join(here, 'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'));
const photo = dataUrl('image/png', join(here, '../images/rob_photo.png'));
const template = readFileSync(join(here, 'card.html'), 'utf8');

const browser = await chromium.launch();
try {
  const queue = [...cards];
  await Promise.all(Array.from({ length: WORKERS }, async () => {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
    await page.setContent(template);
    await page.addStyleTag({ content: `@font-face { font-family: "Inter Variable"; font-weight: 100 900; src: url(${font}); }` });
    await page.evaluate(async (src) => {
      const image = document.getElementById('photo');
      image.src = src;
      await Promise.all([image.decode(), document.fonts.load('700 32px "Inter Variable"')]);
      await document.fonts.ready;
      if (!document.fonts.check('700 32px "Inter Variable"')) throw new Error('The font did not load');
    }, photo);

    for (let next = queue.shift(); next; next = queue.shift()) {
      const [path, card] = next;
      if (!await page.evaluate(fillCard, card)) throw new Error(`The title does not fit on ${path}: ${card.title}`);
      const file = join(siteDir, path);
      mkdirSync(dirname(file), { recursive: true });
      await page.screenshot({ path: file });
    }
  }));
} finally {
  await browser.close();
}
console.log(`Created ${cards.size} social preview images`);
