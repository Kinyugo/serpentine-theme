#include "fetch.hpp"

#include <curl/curl.h>
#include <memory>
#include <semaphore>
#include <thread>

namespace linkcheck {

std::string_view to_string(LinkStatus status) {
    switch (status) {
    case LinkStatus::Ok:
        return "ok";
    case LinkStatus::Redirect:
        return "redirect";
    case LinkStatus::Broken:
        return "broken";
    case LinkStatus::Error:
        return "error";
    }
    return "?";
}

static LinkStatus classify(long code) {
    if (code < 300) return LinkStatus::Ok;
    if (code < 400) return LinkStatus::Redirect;
    return LinkStatus::Broken;
}

Fetcher::Fetcher(std::chrono::seconds timeout) : timeout_{timeout} {}

Response Fetcher::head(const std::string &url) {
    // the handle is freed on every return path
    std::unique_ptr<CURL, decltype(&curl_easy_cleanup)> curl{curl_easy_init(),
                                                             curl_easy_cleanup};
    if (!curl) return {url, std::nullopt, LinkStatus::Error};

    curl_easy_setopt(curl.get(), CURLOPT_URL, url.c_str());
    curl_easy_setopt(curl.get(), CURLOPT_NOBODY, 1L);
    curl_easy_setopt(curl.get(), CURLOPT_TIMEOUT, long(timeout_.count()));
    curl_easy_setopt(curl.get(), CURLOPT_NOSIGNAL, 1L);

    if (curl_easy_perform(curl.get()) != CURLE_OK) {
        return {url, std::nullopt, LinkStatus::Error};
    }

    long code = 0;
    curl_easy_getinfo(curl.get(), CURLINFO_RESPONSE_CODE, &code);
    return {url, code, classify(code)};
}

std::vector<Response> probe_all(Prober &prober,
                                std::span<const std::string> urls,
                                std::size_t limit) {
    std::vector<Response> responses(urls.size());
    std::counting_semaphore<> slots(static_cast<std::ptrdiff_t>(limit));

    {
        std::vector<std::jthread> threads;
        for (std::size_t i = 0; i < urls.size(); ++i) {
            threads.emplace_back([&, i] {
                slots.acquire();
                responses[i] = prober.head(urls[i]);
                slots.release();
            });
        }
    } // jthreads join here

    return responses;
}

} // namespace linkcheck
