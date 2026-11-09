# frozen_string_literal: true

require_relative "linkcheck/version"

# Check every link in a folder of Markdown files.
module Linkcheck
  class Error < StandardError; end
end

require_relative "linkcheck/parse"
require_relative "linkcheck/fetch"
require_relative "linkcheck/check"
