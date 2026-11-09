# frozen_string_literal: true

module Linkcheck
  # Find the links in Markdown text and in the HTML inside it.
  module Parse
    LINK = %r{\[[^\]]*\]\((https?://[^)\s]+)\)}
    HREF = %r{<a\s[^>]*href="(https?://[^"]+)"}i

    module_function

    # The target of every Markdown link to an http(s) URL.
    def find_links(text) = text.scan(LINK).flatten

    def html_links(text) = text.scan(HREF).flatten

    # Every .md file under root, sorted.
    def markdown_files(root)
      Dir.glob("**/*.md", base: root).sort.map { File.join(root, _1) }
    end

    # The items in first-seen order, without repeats.
    def unique(items) = items.uniq
  end
end
