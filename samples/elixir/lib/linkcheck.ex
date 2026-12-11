defmodule Linkcheck do
  @moduledoc "Check every link in a folder of Markdown files."

  import Linkcheck.Parse

  alias Linkcheck.{Fetcher, Response}

  @max_concurrency 8

  defmodule Report do
    @moduledoc "What a check found."
    defstruct checked: 0, broken: []

    def add(%__MODULE__{} = report, response) do
      broken =
        if Response.failed?(response),
          do: [response | report.broken],
          else: report.broken

      %{report | checked: report.checked + 1, broken: broken}
    end
  end

  @spec check(Path.t(), module) :: {:ok, %Report{}} | {:error, String.t()}
  def check(root, prober \\ Fetcher) do
    if File.dir?(root) do
      {:ok,
       Enum.reduce(markdown_files(root), %Report{}, &check_file(&1, &2, prober))}
    else
      {:error, "#{root} is not a directory"}
    end
  end

  defp check_file(path, report, prober) do
    text = File.read!(path)
    links = unique(find_links(text) ++ html_links(text))

    IO.puts(:stderr, "#{Path.basename(path)}: #{length(links)} links")

    # one request per unique link, at most @max_concurrency at once
    links
    |> Task.async_stream(&prober.head/1, max_concurrency: @max_concurrency)
    |> Enum.reduce(report, fn {:ok, response}, acc ->
      Report.add(acc, response)
    end)
  end

  @spec summary(%Report{}) :: String.t()
  def summary(%Report{checked: checked, broken: broken}) do
    counts =
      broken
      |> Enum.frequencies_by(& &1.status)
      |> Enum.sort()
      |> Enum.map(fn {status, count} -> "  #{status}: #{count}" end)

    rows = broken |> Enum.sort_by(& &1.url) |> Enum.map(&"  #{&1}")

    Enum.join(
      ["#{checked} links, #{length(broken)} broken" | counts ++ rows],
      "\n"
    )
  end

  @doc "The escript entry point."
  def main(args) do
    case check(List.first(args, "docs")) do
      {:ok, report} ->
        IO.puts(summary(report))
        if report.broken != [], do: System.halt(1)

      {:error, message} ->
        IO.puts(:stderr, message)
        System.halt(2)
    end
  end
end
