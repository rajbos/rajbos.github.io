# DevOps Journal

Using GitHub Pages for blogging on [https://devopsjournal.io](https://devopsjournal.io) with the things I needed in my DevOps journey.

## Social preview images

Every page gets an image of 1200 x 630 for when its link is shared. Posts get one with their own title and date, other pages share `default.png`. To use your own image for a post, set `image:` in its front matter.

[`_plugins/social_images.rb`](_plugins/social_images.rb) adds the links to the pages, and [`_social/generate.js`](_social/generate.js) creates the images after the Jekyll build, from the design in [`_social/card.html`](_social/card.html). The images are part of the built site and are not committed. To try another design on a built site in `_site` (see below for how to download one):

```
cd _social
npm ci
npx playwright install chromium
npm run generate
```

## Tests

The tests in [`_tests`](_tests) check the built site: internal links and images, post metadata, the social preview images, the sitemap and feed, the archive and tag pages, plus a browser smoke test for the home page, a post and search, and a check that no page scrolls sideways on a phone. They run on every pull request in the `site-tests` job of [pages.yml](.github/workflows/pages.yml), and the site is only deployed when they pass. External links are not checked.

For posts that are new in a pull request, the job also shows warnings when the description is not 150-160 characters long, or when the text has no link to another post. Those don't block the merge.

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
