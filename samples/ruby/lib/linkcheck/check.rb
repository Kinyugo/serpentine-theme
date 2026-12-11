# frozen_string_literal: true

# Check every link in a folder of Markdown files.
module Linkcheck
  MAX_CONCURRENCY = 8

  class UsageError < Error; end

  # What a check found.
  class Report
    attr_reader :checked, :broken

    def initialize
      @checked = 0
      @broken = []
    end

    def add(response)
      @checked += 1
      @broken << response if response.failed?
    end

    def to_s
      counts = broken.map(&:status).tally.sort_by do |status, _|
        STATUSES.index(status)
      end

      lines = ["#{checked} links, #{broken.size} broken"]
      lines.concat(counts.map { |status, count| "  #{status}: #{count}" })
      lines.concat(broken.sort_by(&:url).map { |response| "  #{response}" })
      lines.join("\n")
    end
  end

  module_function

  def check(root, prober = Fetcher.new)
    raise UsageError, "#{root} is not a directory" unless File.directory?(root)

    Parse.markdown_files(root).each_with_object(Report.new) do |path, report|
      text = File.read(path)
      links = Parse.unique(Parse.find_links(text) + Parse.html_links(text))

      # one request per unique link, at most MAX_CONCURRENCY at once
      prober.probe_all(links, limit: MAX_CONCURRENCY).each { report.add(_1) }

      warn "#{File.basename(path)}: #{links.size} links"
    end
  end

  # The command line: prints the report, returns the exit status.
  def main(args)
    report = check(args.first || "docs")
    puts report
    report.broken.empty? ? 0 : 1
  rescue UsageError => e
    warn e.message
    2
  end
end
