# frozen_string_literal: true

# Keeps thin or duplicate listing pages out of search engines: tag pages with a single post, and
# year pages (the same list is on /blog/).
#
# `noindex` makes _includes/head.html write the robots meta tag, `sitemap` is read by jekyll-sitemap.
# They are set together, because a sitemap should only list pages that may be indexed.
class NoindexArchives < Jekyll::Generator
  safe true
  # After jekyll-archives, which adds these pages with the normal priority
  priority :low

  def generate(site)
    site.pages.grep(Jekyll::Archives::Archive).each do |archive|
      type = archive.type.to_s
      next unless type == "year" || (type == "tag" && archive.posts.size < 2)

      archive.data["noindex"] = true
      archive.data["sitemap"] = false
    end
  end
end
