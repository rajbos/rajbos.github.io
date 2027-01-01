// Reads a built site from disk and resolves URLs the way GitHub Pages does.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export const ORIGIN = 'https://devopsjournal.io';
export const POSTS_DIR = join(repoRoot, '_posts');
// SITE_DIR points the tests at another build, for example a downloaded one
export const SITE_DIR = resolve(process.env.SITE_DIR || join(repoRoot, '_site'));

if (!existsSync(join(SITE_DIR, 'index.html'))) {
  throw new Error(`No built site in ${SITE_DIR}. Build or download one, or set SITE_DIR (see README.md).`);
}

// Every file in the build, with forward slashes. A Set of names instead of existsSync,
// because lookups have to be case-sensitive on Windows and macOS too.
export const files = new Set(
  readdirSync(SITE_DIR, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(SITE_DIR.length + 1).replaceAll('\\', '/')),
);

export const read = (file) => readFileSync(join(SITE_DIR, file), 'utf8');

/** The file GitHub Pages serves for a URL path, or undefined when that is a 404. */
export function resolvePath(pathname) {
  let path;
  try {
    path = decodeURIComponent(pathname).replace(/^\//, '');
  } catch {
    return undefined; // malformed percent-encoding
  }
  const candidates = path === '' || path.endsWith('/')
    ? [`${path}index.html`]
    : [path, `${path}.html`, `${path}/index.html`];
  return candidates.find((candidate) => files.has(candidate));
}

/** The public URL of a built HTML file, used as the base for its relative links. */
export const urlOf = (file) =>
  new URL(encodeURI(file).replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, ''), `${ORIGIN}/`);
