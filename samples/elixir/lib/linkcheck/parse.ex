defmodule Linkcheck.Parse do
  @moduledoc "Find the links in Markdown text and in the HTML inside it."

  @link ~r/\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/
  @href ~r/<a\s[^>]*href="(https?:\/\/[^"]+)"/i

  @doc "The target of every Markdown link to an http(s) URL."
  @spec find_links(String.t()) :: [String.t()]
  def find_links(text), do: captures(@link, text)

  @spec html_links(String.t()) :: [String.t()]
  def html_links(text), do: captures(@href, text)

  defp captures(pattern, text) do
    pattern
    |> Regex.scan(text, capture: :all_but_first)
    |> List.flatten()
  end

  @doc "Every `.md` file under `root`, sorted."
  @spec markdown_files(Path.t()) :: [Path.t()]
  def markdown_files(root) do
    root |> Path.join("**/*.md") |> Path.wildcard() |> Enum.sort()
  end

  @doc "The items in first-seen order, without repeats."
  @spec unique(Enumerable.t(item)) :: [item] when item: var
  def unique(items), do: Enum.uniq(items)
end
