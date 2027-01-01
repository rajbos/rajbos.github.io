# DevOps Journal

Using GitHub Pages for blogging on [https://devopsjournal.io](https://devopsjournal.io) with the things I needed in my DevOps journey.

## Tests

The tests in [`_tests`](_tests) check the built site: internal links and images, post metadata, the sitemap and feed, the archive and tag pages, plus a browser smoke test for the home page, a post and search, and a check that no page scrolls sideways on a phone. They run on every pull request in the `site-tests` job of [pages.yml](.github/workflows/pages.yml), and the site is only deployed when they pass. External links are not checked.

To run them locally you need Node 22 or newer and a built site in `_site`. Every run of the workflow uploads its build, so you can download one instead of installing Ruby. Use the run for the commit you have checked out, because the tests compare the build with the files in `_posts`:

```
gh run download <run-id> --name github-pages --dir _site
tar -xf _site/artifact.tar -C _site
cd _tests
npm ci
npx playwright install chromium
npm test
```

Use `npm run test:content` or `npm run test:browser` to run one part, and set `SITE_DIR` to test a build in another folder.
