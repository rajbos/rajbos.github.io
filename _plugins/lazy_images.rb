# frozen_string_literal: true

require "addressable/uri"

# Lazy-loads the images inside post content. The first image of a post stays eager,
# because it is often the largest element in the first view.
#
# Local PNG files also get their width and height, so the page does not jump when a
# lazy image comes in.
#
# New attributes go at the end of the tag: _includes/head.html finds the og:image by
# looking for '<img src="'.
module LazyImages
  IMG_TAG = %r!<img\b[^>]*>!i.freeze
  PNG_SIGNATURE = "\x89PNG\r\n\x1A\n".b.freeze

  def self.process(html, source)
    index = -1
    html.gsub(IMG_TAG) do |tag|
      index += 1
      attributes = size_attributes(tag, source)
      attributes += %( loading="lazy" decoding="async") if index.positive? && tag !~ %r!\sloading=!i
      tag.sub(%r!\s*/?>\z!) { |ending| "#{attributes}#{ending}" }
    end
  end

  def self.size_attributes(tag, source)
    return "" if tag =~ %r!\s(?:width|height|style)=!i

    src = tag[%r!\ssrc="(/[^/"][^"?#]*)!i, 1]
    return "" unless src

    width, height = png_size(File.join(source, Addressable::URI.unencode(src)))
    return "" unless width

    # height:auto keeps the aspect ratio when max-width shrinks the image
    %( width="#{width}" height="#{height}" style="height:auto")
  end

  # Width and height are in the first 24 bytes of a PNG file
  def self.png_size(path)
    return unless File.file?(path)

    header = File.binread(path, 24)
    return unless header && header.bytesize == 24 && header.start_with?(PNG_SIGNATURE)

    header[16, 8].unpack("N2")
  end
end

Jekyll::Hooks.register :posts, :post_convert do |post|
  post.content = LazyImages.process(post.content, post.site.source)
end
