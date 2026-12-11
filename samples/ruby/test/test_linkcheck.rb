# frozen_string_literal: true

require "test_helper"

class TestLinkcheck < Minitest::Test
  def test_finds_markdown_and_html_links
    text = '[a](https://a.example) <a href="https://b.example">b</a>'

    assert_equal ["https://a.example"], Linkcheck::Parse.find_links(text)
    assert_equal ["https://b.example"], Linkcheck::Parse.html_links(text)
  end

  def test_unique_keeps_first_seen_order
    assert_equal [2, 1], Linkcheck::Parse.unique([2, 1, 2])
  end
end
