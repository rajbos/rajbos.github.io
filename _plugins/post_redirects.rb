# frozen_string_literal: true

require "cgi"
require "json"

# Posts are served without an extension (/blog/2026/10/06/Title, from Title.html), so the same URL
# with a trailing slash is a 404 on GitHub Pages. This writes a small Title/index.html next to each
# post that sends visitors to the canonical URL.
#
# GitHub Pages serves Title.html for /Title even when a Title/ folder exists, so the canonical URL
# keeps answering 200 without a redirect.
#
# The same redirect is written for posts whose file name has another date than their front matter.
# The URL uses the front matter date, so links with the date from the file name were a 404 too.
module PostRedirects
  class RedirectPage < Jekyll::PageWithoutAFile
    def initialize(site, post, from)
      super(site, site.source, Jekyll::URL.unescape_path(from), "index.html")
      data["layout"] = nil
      data["sitemap"] = false
      data["render_with_liquid"] = false
      self.content = html(site, post)
    end

    private

    def html(site, post)
      path = "#{site.config["baseurl"]}#{post.url}"
      canonical = CGI.escapeHTML("#{site.config["url"]}#{path}")
      href = CGI.escapeHTML(path)
      title = CGI.escapeHTML(post.data["title"].to_s)

      # The script keeps the query string and #anchor; the meta refresh covers clients without
      # JavaScript. No data-pagefind-body here, so the search index skips these pages.
      <<~HTML
        <!DOCTYPE html>
        <html lang="en">
        <head>
        <meta charset="utf-8">
        <title>#{title}</title>
        <link rel="canonical" href="#{canonical}">
        <meta property="og:url" content="#{canonical}">
        <script>location.replace(#{JSON.generate(path)} + location.search + location.hash);</script>
        <noscript><meta http-equiv="refresh" content="0; url=#{href}"></noscript>
        </head>
        <body><p>This post lives at <a href="#{href}">#{title}</a>.</p></body>
        </html>
      HTML
    end
  end

  class Generator < Jekyll::Generator
    safe true
    priority :low

    def generate(site)
      taken = site.posts.docs.map(&:url)

      site.posts.docs.each do |post|
        next if post.url.end_with?("/", ".html")

        site.pages << RedirectPage.new(site, post, post.url)

        old_url = file_name_url(post)
        next if old_url.nil? || taken.include?(old_url)

        taken << old_url
        site.pages << RedirectPage.new(site, post, old_url)
      end
    end

    private

    # The post's URL with the date from its file name, or nil without such a date
    def file_name_url(post)
      date = File.basename(post.path)[/\A\d{4}-\d{2}-\d{2}(?=-)/]
      date && post.url.sub(%r{/\d{4}/\d{2}/\d{2}/}, "/#{date.tr("-", "/")}/")
    end
  end
end
