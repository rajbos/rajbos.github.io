// Smoke test in a real browser. Requests to the site are answered from the built files and all
// other requests (analytics, comments) are blocked, so nothing depends on the network.
import { expect, test as base } from '@playwright/test';
import { extname, join } from 'node:path';
import { files, ORIGIN, resolvePath, SITE_DIR, urlOf } from './lib/site.js';

// Playwright derives the content type of other files from their extension
const contentTypes = { '.wasm': 'application/wasm', '.pagefind': 'application/octet-stream' };

const test = base.extend({
  context: async ({ context }, use) => {
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== ORIGIN) return route.abort();
      const file = resolvePath(url.pathname);
      if (!file) return route.fulfill({ status: 404, body: 'Not found' });
      return route.fulfill({ path: join(SITE_DIR, file), contentType: contentTypes[extname(file)] });
    });
    await use(context);
  },
  page: async ({ page }, use) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await use(page);
    expect(errors, 'JavaScript errors on the page').toEqual([]);
  },
});

test('home page renders and paging works', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/DevOps Journal/);
  const titles = page.locator('.post-card .post-title');
  await expect(titles.first()).toBeVisible();
  const firstPage = await titles.allTextContents();

  await page.getByRole('link', { name: 'Older posts' }).click();
  await expect(page).toHaveURL(/\/page2\/$/);
  await expect(titles.first()).toBeVisible();
  const secondPage = await titles.allTextContents();
  expect(secondPage.filter((title) => firstPage.includes(title))).toEqual([]);

  await page.getByRole('link', { name: 'Newer posts' }).click();
  await expect(page).toHaveURL(`${ORIGIN}/`);
});

test('a post renders with related posts', async ({ page }) => {
  await page.goto('/');
  const link = page.locator('.post-card .post-title a').first();
  const title = (await link.textContent()).trim();
  await link.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
  await expect(page.locator('.panel-body.post p').first()).toBeVisible();

  const related = page.locator('.related-posts a');
  await expect(related).toHaveCount(5);
  const relatedTitle = (await related.first().textContent()).trim();
  await related.first().click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(relatedTitle);
});

test('search returns results with links that resolve', async ({ page }) => {
  await page.goto('/search/');
  await page.getByRole('textbox').fill('GitHub Actions');
  const results = page.locator('.pagefind-ui__result-link');
  await expect(results.first()).toBeVisible();

  const hrefs = await results.evaluateAll((links) => links.map((link) => link.href));
  for (const href of hrefs) {
    expect(new URL(href).origin).toBe(ORIGIN);
    expect(resolvePath(new URL(href).pathname), `search result ${href}`).toBeTruthy();
  }

  await results.first().click();
  await expect(page.locator('.panel-body.post')).toBeVisible();
});

test('no page scrolls sideways on a phone', async ({ context }) => {
  test.setTimeout(120_000);
  // testing/ is an old static page without the site layout
  const queue = [...files].filter((file) => file.endsWith('.html') && !file.startsWith('testing/'))
    // the redirect pages for trailing slashes navigate away while they are being measured
    .filter((file) => !/^blog\/\d{4}\/.+\/index\.html$/.test(file))
    // and so do the redirects for the marketplace that used to be here
    .filter((file) => !file.startsWith('actions-marketplace/'));
  expect(queue.length).toBeGreaterThan(100);
  const tooWide = [];
  await Promise.all([1, 2, 3, 4].map(async () => {
    const page = await context.newPage();
    await page.setViewportSize({ width: 375, height: 800 });
    for (let file = queue.shift(); file; file = queue.shift()) {
      await page.goto(urlOf(file).href);
      const width = await page.evaluate(() => document.documentElement.scrollWidth);
      if (width > 375) tooWide.push(`${file}: ${width}px`);
    }
  }));
  expect(tooWide, 'Pages wider than a 375px screen').toEqual([]);
});

test('old marketplace links go to the repository of the action', async ({ context, page }) => {
  const marketplace = 'https://rajbos-actions.github.io/actions-marketplace/';
  const targets = {
    '?repo=melos-action': 'https://github.com/rajbos/melos-action',
    '?repo=../../evil/repo': marketplace,
    '?repo=//evil.example': marketplace,
    '': marketplace,
  };
  await context.route(/^https:\/\/(github\.com|rajbos-actions\.github\.io)\//, (route) => route.fulfill({ body: 'ok' }));
  for (const [query, target] of Object.entries(targets)) {
    await page.goto(`/actions-marketplace/detail.html${query}`, { waitUntil: 'commit' });
    await page.waitForURL(target);
  }
});
