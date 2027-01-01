# frozen_string_literal: true

# Points every page to its generated social preview image, unless the front matter sets `image:`.
# jekyll-seo-tag turns this into the og:image and twitter:* meta tags.
#
# This only writes the links. After the Jekyll build, _social/generate.js reads them from the built
# pages and creates the images.
module SocialImages
  FOLDER = "/images/social"
  SIZE = { "width" => 1200, "height" => 630 }.freeze

  # Just before rendering, so the pages that other plugins generate are included
  Jekyll::Hooks.register :site, :pre_render do |site|
    site.posts.docs.each do |post|
      post.data["image"] ||= SIZE.merge("path" => "#{FOLDER}#{post.url}.png", "alt" => post.data["title"].to_s)
    end

    site.pages.select(&:html?).each do |page|
      page.data["image"] ||= SIZE.merge("path" => "#{FOLDER}/default.png", "alt" => site.config["title"])
    end
  end
end
