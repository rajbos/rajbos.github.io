// Warns about things that are easy to forget in a new post, without failing the check.
// Usage: node new-post-warnings.js _posts/2026-01-31-title.md ... (paths from the repository root)
// The ::warning lines show up on the pull request.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';

const root = join(import.meta.dirname, '..');
const MIN_DESCRIPTION = 150;
const MAX_DESCRIPTION = 160;
// A Markdown or HTML link to a post: root-relative, absolute, or with a Liquid filter or tag
const POST_LINK = /(?:\]\(\s*|href=["'])(?:\{\{\s*["'])?(?:https:\/\/devopsjournal\.io)?\/blog\/\d{4}\/|\{%-?\s*post_url\s/;

const warn = (file, line, message) => console.log(`::warning file=${file},line=${line},title=New post::${message}`);

for (const file of process.argv.slice(2).filter((name) => /^_posts\/.+\.md$/.test(name))) {
  const source = readFileSync(join(root, file), 'utf8');
  const match = source.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) continue; // the tests report posts without front matter

  const description = parseYaml(match[1])?.description?.toString().trim();
  if (description && (description.length < MIN_DESCRIPTION || description.length > MAX_DESCRIPTION)) {
    const line = source.split('\n').findIndex((text) => text.startsWith('description:')) + 1;
    warn(file, line, `The description has ${description.length} characters, aim for ${MIN_DESCRIPTION}-${MAX_DESCRIPTION}.`);
  }

  const text = source.slice(match[0].length).replace(/^\s*(```|~~~)[\s\S]*?^\s*\1/gm, '');
  if (!POST_LINK.test(text)) {
    warn(file, 1, 'No links to your other posts in the text. Add one or two when there are related posts.');
  }
}
