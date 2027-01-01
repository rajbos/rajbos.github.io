const fs = require('fs');
const path = require('path');

// The blog is the canonical source of every cross-posted article.
const SITE_URL = 'https://devopsjournal.io';
const POSTS_DIR = path.join(__dirname, '..', '..', '_posts');

// dev.to rate-limits article updates (HTTP 429 with a Retry-After header).
// Writes go one at a time with a pause in between, and a single run never
// does more than MAX_UPDATES_PER_RUN of them: the nightly run picks up the rest.
const WRITE_PAUSE_MS = 3500;
const MAX_UPDATES_PER_RUN = 30;
const MAX_RETRIES = 3;
const PAGE_SIZE = 100;

function sleep(milliseconds) {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}

// Read the front matter keys we need (title, date, permalink) from a post.
function readFrontMatter(content) {
  const match = content.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/);
  const result = {};
  if (!match) {
    return result;
  }
  for (const line of match[1].split(/\r?\n/)) {
    const keyValue = line.match(/^(title|date|permalink):\s*(.*?)\s*$/);
    if (keyValue) {
      result[keyValue[1]] = keyValue[2].replace(/^(["'])(.*)\1$/, '$2');
    }
  }
  return result;
}

// Build the URL of a post the way Jekyll does with
// `permalink: /blog/:year/:month/:day/:title` (see _config.yml):
// the date comes from the front matter when it is set there and from the file
// name otherwise, :title is the file name without date and extension, in its
// original casing, with spaces and other characters that do not belong in a
// URL replaced by a dash, and there is no trailing slash.
function postUrl(fileName, frontMatter) {
  const name = fileName.match(/^(\d{4})-(\d{2})-(\d{2})-(.+)\.(?:md|markdown|html)$/);
  if (!name) {
    return null;
  }
  if (frontMatter.permalink) {
    return SITE_URL + encodeURI(frontMatter.permalink);
  }
  let [, year, month, day] = name;
  const slug = name[4].replace(/[^\p{M}\p{L}\p{Nd}._~!$&'()+,;=@]+/gu, '-').replace(/^-+|-+$/g, '');
  const date = (frontMatter.date || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (date) {
    year = date[1];
    month = date[2].padStart(2, '0');
    day = date[3].padStart(2, '0');
  }
  return `${SITE_URL}/blog/${year}/${month}/${day}/${encodeURI(slug)}`;
}

function normalizeTitle(title) {
  return (title || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

// Compare URLs the way the blog has served them over time: any casing,
// with or without `.html` and with or without a trailing slash.
function normalizeUrl(url) {
  return (url || '').trim().toLowerCase().replace(/\/+$/, '').replace(/\.html$/, '');
}

function loadPosts(postsDir = POSTS_DIR) {
  const byUrl = new Map();
  const byTitle = new Map();
  for (const fileName of fs.readdirSync(postsDir).sort()) {
    const frontMatter = readFrontMatter(fs.readFileSync(path.join(postsDir, fileName), 'utf8'));
    const url = postUrl(fileName, frontMatter);
    if (!url) {
      continue;
    }
    byUrl.set(normalizeUrl(url), url);
    const title = normalizeTitle(frontMatter.title);
    if (title) {
      // a title used by more than one post cannot identify a post
      byTitle.set(title, byTitle.has(title) ? null : url);
    }
  }
  return { byUrl, byTitle };
}

// Find the blog post a dev.to article was cross-posted from: first by the
// canonical URL it already has, then by its title. Articles that were written
// on dev.to itself match nothing and are left alone.
function expectedCanonical(article, posts) {
  const current = normalizeUrl(article.canonical_url);
  if (posts.byUrl.has(current)) {
    return posts.byUrl.get(current);
  }
  if (current.startsWith(normalizeUrl(SITE_URL) + '/')) {
    // points at the blog, but not at a post we know: do not guess
    return null;
  }
  return posts.byTitle.get(normalizeTitle(article.title)) || null;
}

// An article that has front matter in its markdown (everything dev.to imported
// from the RSS feed) takes its canonical URL from that front matter and ignores
// the API parameter, so the front matter has to be changed as well.
function withCanonicalInFrontMatter(bodyMarkdown, canonicalUrl) {
  const match = (bodyMarkdown || '').match(/^(\s*---\r?\n)([\s\S]*?)(\r?\n---)/);
  if (!match) {
    return null;
  }
  const [whole, open, frontMatter, close] = match;
  const line = `canonical_url: ${canonicalUrl}`;
  const updated = /^canonical_url:.*$/m.test(frontMatter)
    ? frontMatter.replace(/^canonical_url:.*$/m, line)
    : `${frontMatter}${open.endsWith('\r\n') ? '\r\n' : '\n'}${line}`;
  return open + updated + close + bodyMarkdown.slice(whole.length);
}

// Work out which articles need a new canonical URL, without calling the API.
function planCanonicalUpdates(articles, posts) {
  const updates = [];
  const unmatched = [];
  for (const article of articles) {
    const canonicalUrl = expectedCanonical(article, posts);
    if (!canonicalUrl) {
      unmatched.push(article);
      continue;
    }
    const body = withCanonicalInFrontMatter(article.body_markdown, canonicalUrl);
    const bodyChanged = body !== null && body !== article.body_markdown;
    if (article.canonical_url === canonicalUrl && !bodyChanged) {
      continue;
    }
    const payload = { canonical_url: canonicalUrl };
    if (bodyChanged) {
      payload.body_markdown = body;
    }
    updates.push({ article, canonicalUrl, payload });
  }
  return { updates, unmatched };
}

async function getAllMyArticles(instance) {
  const articles = [];
  for (let page = 1; ; page++) {
    const response = await instance.get('/articles/me/all', { params: { page, per_page: PAGE_SIZE } });
    articles.push(...response.data);
    if (response.data.length < PAGE_SIZE) {
      return articles;
    }
    await sleep(1000);
  }
}

// PUT with a retry when dev.to answers 429, waiting as long as it asks for.
async function updateArticle(instance, id, payload) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await instance.put(`/articles/${id}`, { article: payload });
    } catch (error) {
      const status = error.response && error.response.status;
      if (status !== 429 || attempt > MAX_RETRIES) {
        throw error;
      }
      const retryAfter = Number(error.response.headers && error.response.headers['retry-after']);
      const waitSeconds = retryAfter > 0 ? retryAfter : 30;
      console.log(`Rate limited by dev.to, waiting ${waitSeconds} seconds (attempt ${attempt} of ${MAX_RETRIES})`);
      await sleep((waitSeconds + 1) * 1000);
    }
  }
}

// Make every cross-posted article, published or draft, name its post on the
// blog as the canonical URL.
async function syncCanonicalUrls(instance) {
  const posts = loadPosts();
  const articles = await getAllMyArticles(instance);
  const { updates, unmatched } = planCanonicalUpdates(articles, posts);

  console.log(`Canonical check: ${articles.length} articles on dev.to, ${updates.length} to update, ${unmatched.length} without a matching blog post`);
  unmatched.forEach(article => console.log(`No matching blog post, left as is: [${article.title}] canonical: ${article.canonical_url}`));

  const batch = updates.slice(0, MAX_UPDATES_PER_RUN);
  if (batch.length < updates.length) {
    console.log(`Updating ${batch.length} articles in this run, the other ${updates.length - batch.length} follow in the next runs`);
  }

  let failed = 0;
  for (const { article, canonicalUrl, payload } of batch) {
    console.log(`Setting canonical of [${article.title}] from [${article.canonical_url}] to [${canonicalUrl}]`);
    try {
      await updateArticle(instance, article.id, payload);
    } catch (error) {
      failed++;
      console.log(`Updating article ${article.id} failed: ${error.message}`);
    }
    await sleep(WRITE_PAUSE_MS);
  }
  if (failed > 0) {
    throw new Error(`${failed} canonical URL updates failed`);
  }
}

module.exports = async ({devtoToken, axios}) => {
  console.log(`devtoToken: ${devtoToken}`);

  const instance = axios.create({
    baseURL: 'https://dev.to/api',
    timeout: 10000,
    headers: {
                'api-key': `${devtoToken}`,
                'Accept': `application/vnd.forem.api-v1+json`,
                'User-Agent': `rajbos`
             },
    responseEncoding: 'utf8'
  });

  // first make sure the articles point at the blog as their canonical source
  try {
    await syncCanonicalUrls(instance);
  } catch (error) {
    // show the run as failed, but still handle the unpublished articles below
    console.log(`Canonical URL sync failed: ${error.message}`);
    process.exitCode = 1;
  }

  instance.get('/articles/me/unpublished')
  .then(async function (response) {
    console.log("API Response:");
    console.log(response);
    console.log('--------------------------------------------------------');
    console.log(response.data);
    console.log('--------------------------------------------------------');
    await handleUnpublished(response.data);
  })

  async function handleUnpublished(data) {
      console.log(`Unpublished articles: ${data.length}`);
      console.log(data);
      let filtered = data.filter(article => {
        if (article.title.toLowerCase().indexOf('github') > -1) {
          return true;
        }
        return false;
      })

      console.log(`Filtered articles: ${filtered.length}`);
      filtered.forEach(element => async function(element) {
          console.log(`Publishing article: [${element.title}]`)
          // replace the `published: false` to `true`
          let updated_markdown = element.body_markdown.replace(/published: false/, "published: true");

          // update the article to published
          instance.put(`/articles/${element.id}`, {
              article:
                {
                    body_markdown: `${updated_markdown}`
                }
        })
        // give the api some time to prevent ratelimiting:
        await sleep(2500);
      });
  }
}

// exported for local checks; the workflow only calls the function above
module.exports.loadPosts = loadPosts;
module.exports.planCanonicalUpdates = planCanonicalUpdates;
module.exports.withCanonicalInFrontMatter = withCanonicalInFrontMatter;
