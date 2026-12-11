defmodule LinkcheckTest do
  use ExUnit.Case, async: true

  alias Linkcheck.{Parse, Response}

  test "finds Markdown and HTML links" do
    text = ~s|[a](https://a.example) <a href="https://b.example">b</a>|

    assert Parse.find_links(text) == ["https://a.example"]
    assert Parse.html_links(text) == ["https://b.example"]
  end

  test "unique keeps first-seen order" do
    assert Parse.unique([2, 1, 2]) == [2, 1]
  end

  test "a response prints as its code and URL" do
    assert to_string(%Response{url: "https://x", status: :error}) ==
             "--- https://x"
  end
end
