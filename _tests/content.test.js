// Checks on the generated files: links, post metadata, sitemap, feed, archive and tag pages.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { parse as parseHtml } from 'node-html-parser';
import { parse as parseYaml } from 'yaml';
import { files, ORIGIN, POSTS_DIR, read, resolvePath, SITE_DIR, urlOf } from './lib/site.js';

// Also parse what is inside <pre> and <noscript>, which this parser treats as plain text by default
const PARSE_OPTIONS = { blockTextElements: { script: true, style: true } };

const pages = new Map(
  [...files].filter((file) => file.endsWith('.html')).map((file) => [file, parseHtml(read(file), PARSE_OPTIONS)]),
);

// A post is built as blog/2026/01/31/title.html or blog/2026/01/31/title/index.html
const POST_FILE = /^blog\/\d{4}\/\d{2}\/\d{2}\/([^/]+?)(?:\/index)?\.html$/;
const posts = [...pages]
  .filter(([file]) => POST_FILE.test(file))
  // skip the redirect pages from _plugins/post_redirects.rb
  .filter(([, page]) => !page.querySelector('meta[http-equiv="refresh"]'))
  .map(([file, page]) => ({ file, page, slug: file.match(POST_FILE)[1] }));

const sources = readdirSync(POSTS_DIR).filter((name) => name.endsWith('.md')).map((name) => {
  const frontMatter = readFileSync(join(POSTS_DIR, name), 'utf8').match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/);
  const data = frontMatter ? parseYaml(frontMatter[1]) : {};
  const slug = name.slice('2026-01-31-'.length, -'.md'.length).replace(/\s+/g, '-');
  const date = String(data.date ?? name).slice(0, 10).replaceAll('-', '/');
  // Two posts can share a slug on different dates. The date in the URL can also differ a day from
  // the front matter because of time zones, so it is only used to choose between those.
  const candidates = posts.filter((post) => post.slug === slug);
  return { name, data, post: candidates.find(({ file }) => file.includes(`/${date}/`)) ?? candidates[0] };
});

/** Fail with the full list, so one run shows everything that has to be fixed. */
function assertNone(problems, message) {
  assert.ok(problems.length === 0, `${message} (${problems.length}):\n  ${problems.join('\n  ')}`);
}

/** The built file for a link on a page, or undefined when it is broken. */
const target = (href, file) => resolvePath(new URL(href, urlOf(file)).pathname);

const metaContent = (page, selector) => page.querySelector(selector)?.getAttribute('content')?.trim();

test('every post in _posts is built', () => {
  assert.ok(sources.length > 0, 'no posts found in _posts');
  // Jekyll leaves out posts with a date in the future and posts with published: false
  const expected = sources.filter(({ name, data }) =>
    data.published !== false && new Date(data.date ?? name.slice(0, 10)) <= new Date());
  assertNone(expected.filter(({ post }) => !post).map(({ name }) => name), 'Posts missing from the build');
});

test('a post also answers on the date in its file name', () => {
  // The URL uses the date in the front matter. Another date in the file name needs a redirect.
  const problems = [];
  for (const { name, post } of sources) {
    if (!post) continue; // reported by 'every post in _posts is built'
    const date = name.slice(0, 10).replaceAll('-', '/');
    if (post.file.includes(`/${date}/`)) continue;
    const url = new URL(`/blog/${date}/${post.slug}`, ORIGIN);
    const file = resolvePath(url.pathname);
    const canonical = file && pages.get(file)?.querySelector('link[rel="canonical"]')?.getAttribute('href');
    if (canonical !== urlOf(post.file).href) problems.push(`${url.pathname} -> ${canonical ?? '404'}`);
  }
  assertNone(problems, 'File name dates without a redirect to the post');
});

test('internal links and images resolve to a file in the build', () => {
  const broken = new Set();
  let checked = 0;
  for (const [file, page] of pages) {
    const urls = page.querySelectorAll('[href], [src], [poster]')
      .flatMap((el) => ['href', 'src', 'poster'].map((name) => el.getAttribute(name)));
    for (const el of page.querySelectorAll('[srcset]')) {
      urls.push(...el.getAttribute('srcset').split(/,\s+/).map((part) => part.trim().split(/\s+/)[0]));
    }
    urls.push(metaContent(page, 'meta[property="og:image"]'));

    for (const url of new Set(urls.filter((value) => value !== undefined))) {
      let resolved;
      try {
        resolved = new URL(url, urlOf(file));
      } catch {
        broken.add(`${file} -> ${url}`);
        continue;
      }
      // External links are not checked on purpose: they are flaky and would block merges
      if (resolved.hostname !== new URL(ORIGIN).hostname) continue;
      checked++;
      if (!resolvePath(resolved.pathname)) broken.add(`${file} -> ${url}`);
    }
  }
  assert.ok(checked > 0, 'no internal links found');
  assertNone([...broken], 'Broken internal links');
});

test('every post has a title and a description in its front matter', () => {
  // Checked in the source, because jekyll-seo-tag falls back to the excerpt or the site description
  assertNone(sources.filter(({ data }) => !data.title?.toString().trim()).map(({ name }) => name), 'Posts without a title');
  assertNone(sources.filter(({ data }) => !data.description?.toString().trim()).map(({ name }) => name),
    'Posts without a description (add one of 150-160 characters to the front matter)');
});

test('every post has at least one tag in its front matter', () => {
  // Jekyll accepts a list, or a string with the tags separated by spaces
  assertNone(sources.filter(({ data }) => ![data.tags ?? []].flat().some((tag) => String(tag ?? '').trim())).map(({ name }) => name),
    'Posts without tags (add them to the front matter, and reuse the tags of related posts)');
});

test('every built post has a title, description, canonical URL and og:image', () => {
  const problems = [];
  for (const { file, page } of posts) {
    if (!page.querySelector('head title')?.text.trim()) problems.push(`${file}: no <title>`);
    if (!page.querySelector('h1')?.text.trim()) problems.push(`${file}: no <h1>`);
    if (!metaContent(page, 'meta[name="description"]')) problems.push(`${file}: no meta description`);

    const canonical = page.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? '';
    if (!canonical.startsWith(`${ORIGIN}/`)) problems.push(`${file}: canonical is not on ${ORIGIN}: "${canonical}"`);
    else if (canonical.endsWith('.html')) problems.push(`${file}: canonical has a .html extension: ${canonical}`);
    else if (target(canonical, file) !== file) problems.push(`${file}: canonical is another page: ${canonical}`);

    // That the image exists is covered by the link test
    const image = metaContent(page, 'meta[property="og:image"]') ?? '';
    if (!/^https?:\/\/./.test(image)) problems.push(`${file}: og:image is not an absolute URL: "${image}"`);
  }
  assertNone(problems, 'Posts with incomplete metadata');
});

test('every page has a large social preview image', () => {
  const problems = [];
  const usedBy = new Map();
  for (const [file, page] of pages) {
    // Redirects and static pages do not use the layout with the meta tags
    if (!page.querySelector('meta[property="og:title"]')) continue;
    const images = page.querySelectorAll('meta[property="og:image"]').map((meta) => meta.getAttribute('content'));
    if (images.length !== 1) {
      problems.push(`${file}: ${images.length} og:image tags`);
      continue;
    }
    if (metaContent(page, 'meta[name="twitter:card"]') !== 'summary_large_image') problems.push(`${file}: not a large card`);

    // An image from the front matter can have any size. That it exists is covered by the link test.
    const { pathname } = new URL(images[0], ORIGIN);
    if (!pathname.startsWith('/images/social/')) continue;
    if (!metaContent(page, 'meta[property="og:image:alt"]')) problems.push(`${file}: no og:image:alt`);
    const image = resolvePath(pathname);
    if (!image) {
      problems.push(`${file}: ${pathname} does not exist`);
      continue;
    }
    // Width and height are at a fixed place in a PNG file
    const png = readFileSync(join(SITE_DIR, image));
    const size = [png.readUInt32BE(16), png.readUInt32BE(20)].join('x');
    const tags = ['width', 'height'].map((name) => metaContent(page, `meta[property="og:image:${name}"]`)).join('x');
    if (size !== '1200x630' || tags !== size) problems.push(`${file}: image is ${size}, the tags say ${tags}`);
    if (POST_FILE.test(file)) {
      if (usedBy.has(image)) problems.push(`${file}: same image as ${usedBy.get(image)}`);
      usedBy.set(image, file);
    }
  }
  assertNone(problems, 'Pages without a good social preview image');
});

const isNoindex = (page) => page.querySelectorAll('meta[name="robots"]')
  .some((meta) => /noindex|none/i.test(meta.getAttribute('content')));

test('no post is marked noindex', () => {
  assertNone(posts.filter(({ page }) => isNoindex(page)).map(({ file }) => file), 'Posts marked noindex');
});

test('sitemap.xml is well-formed and lists only existing, indexable pages, including every post', () => {
  const xml = read('sitemap.xml');
  assert.equal(XMLValidator.validate(xml), true);
  const urls = new XMLParser({ isArray: (name) => name === 'url' }).parse(xml).urlset.url.map((url) => url.loc);
  assertNone(urls.filter((url) => !url.startsWith(`${ORIGIN}/`) || !target(url, 'index.html')), 'Sitemap URLs without a page');

  const listed = new Set(urls.map((url) => target(url, 'index.html')));
  assertNone(posts.filter(({ file }) => !listed.has(file)).map(({ file }) => file), 'Posts missing from the sitemap');
  assertNone([...listed].filter((file) => pages.has(file) && isNoindex(pages.get(file))), 'Sitemap pages marked noindex');
});

test('feed.xml is well-formed and links to existing posts', () => {
  const xml = read('feed.xml');
  assert.equal(XMLValidator.validate(xml), true);
  const entries = new XMLParser({ ignoreAttributes: false, isArray: (name) => ['entry', 'link'].includes(name) })
    .parse(xml).feed.entry ?? [];
  assert.ok(entries.length > 0, 'the feed has no entries');
  const postFiles = new Set(posts.map(({ file }) => file));
  const links = entries.map((entry) => entry.link.find((link) => link['@_rel'] === 'alternate')['@_href']);
  assertNone(links.filter((link) => !link.startsWith(`${ORIGIN}/`) || !postFiles.has(target(link, 'index.html'))), 'Feed links without a post');
});

/** The built files that a listing page links to. */
function linkedFiles(file) {
  const links = pages.get(file)?.querySelectorAll('.post-list a.post-link') ?? [];
  return new Set(links.map((link) => target(link.getAttribute('href'), file)));
}

test('every post is listed on /blog/', () => {
  const listed = linkedFiles('blog/index.html');
  assertNone(posts.filter(({ file }) => !listed.has(file)).map(({ file }) => file), 'Posts missing from /blog/');
});

test('no two tags share a tag page', () => {
  // Jekyll sees "GitHub" and "github" as two tags, but builds both as /tag/github/index.html.
  // The last one wins, and the posts of the other tag disappear from the page.
  const tagsByPage = new Map();
  for (const { file, page } of posts) {
    for (const link of page.querySelectorAll('#tagList a')) {
      const tagPage = link.getAttribute('href');
      const tag = link.text.trim();
      if (!tagsByPage.has(tagPage)) tagsByPage.set(tagPage, new Map());
      const tags = tagsByPage.get(tagPage);
      tags.set(tag, [...(tags.get(tag) ?? []), file]);
    }
  }
  const problems = [...tagsByPage].filter(([, tags]) => tags.size > 1).map(([tagPage, tags]) =>
    `${tagPage}: ${[...tags].map(([tag, used]) =>
      `"${tag}" (${used.length === 1 ? used[0] : `${used.length} posts`})`).join(' and ')}`);
  assertNone(problems, 'Tags that differ only in case or punctuation, use one spelling');
});

test('every tag of a post has a tag page that lists the post', () => {
  const problems = [];
  const listedOn = new Map();
  for (const { name, data, post } of sources) {
    if (!post) continue; // reported by 'every post in _posts is built'
    // Jekyll accepts a list, or a string with the tags separated by spaces
    const tags = typeof data.tags === 'string' ? data.tags.split(/\s+/) : (data.tags ?? []).map(String);
    const links = new Map(post.page.querySelectorAll('#tagList a')
      .map((link) => [link.text.trim(), target(link.getAttribute('href'), post.file)]));
    for (const tag of tags.filter(Boolean)) {
      const tagPage = links.get(tag);
      if (!tagPage?.startsWith('tag/')) {
        problems.push(`${name}: no tag page for "${tag}"`);
        continue;
      }
      if (!listedOn.has(tagPage)) listedOn.set(tagPage, linkedFiles(tagPage));
      if (!listedOn.get(tagPage).has(post.file)) problems.push(`${name}: not listed on ${tagPage}`);
    }
  }
  assertNone(problems, 'Tags without a working tag page');
});
