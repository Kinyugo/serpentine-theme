# frozen_string_literal: true

require "net/http"

module Linkcheck
  TIMEOUT = 10.0
  STATUSES = %i[ok redirect broken error].freeze

  # The outcome for one URL; code is nil when nothing answered.
  Response = Data.define(:url, :code, :status) do
    def failed? = %i[broken error].include?(status)

    def to_s = "#{code || "---"} #{url}"
  end

  # Anything that can check one link. Include it and define #head.
  module Prober
    def head(url) = raise NotImplementedError, "#{self.class} must define head"

    # Check every URL with at most limit threads; responses in URL order.
    def probe_all(urls, limit:)
      queue = Queue.new
      urls.each_with_index { |url, index| queue << [url, index] }
      queue.close

      responses = Array.new(urls.size)
      workers = Array.new([limit, urls.size].min) { worker(queue, responses) }
      workers.each(&:join)

      responses
    end

    private

    # take the next unclaimed URL until none are left
    def worker(queue, responses)
      Thread.new do
        while (url, index = queue.pop)
          responses[index] = head(url)
        end
      end
    end
  end

  # Checks links over HTTP.
  class Fetcher
    include Prober

    def initialize(timeout: TIMEOUT)
      @timeout = timeout
    end

    def head(url)
      uri = URI(url)
      options = { use_ssl: uri.scheme == "https", open_timeout: @timeout,
                  read_timeout: @timeout }

      code = Net::HTTP.start(uri.host, uri.port, **options) do |http|
        http.head(uri).code.to_i
      end

      Response.new(url:, code:, status: classify(code))
    rescue StandardError
      Response.new(url:, code: nil, status: :error)
    end

    private

    def classify(code)
      case code
      when ...300 then :ok
      when 300...400 then :redirect
      else :broken
      end
    end
  end
end
