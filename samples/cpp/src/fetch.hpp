// HEAD requests, a limited number at a time.
#pragma once

#include <chrono>
#include <optional>
#include <span>
#include <string>
#include <string_view>
#include <vector>

namespace linkcheck {

using namespace std::chrono_literals;

constexpr auto TIMEOUT = 10s;

enum class LinkStatus { Ok, Redirect, Broken, Error };

std::string_view to_string(LinkStatus status);

/// The outcome for one URL; no code when nothing answered.
struct Response {
    std::string url;
    std::optional<long> code;
    LinkStatus status;

    [[nodiscard]] bool failed() const {
        return status == LinkStatus::Broken || status == LinkStatus::Error;
    }
};

/// Anything that can check one link; called from several threads.
class Prober {
  public:
    virtual ~Prober() = default;
    virtual Response head(const std::string &url) = 0;
};

/// Checks links over HTTP with libcurl.
class Fetcher final : public Prober {
  public:
    explicit Fetcher(std::chrono::seconds timeout = TIMEOUT);
    Response head(const std::string &url) override;

  private:
    std::chrono::seconds timeout_;
};

/// Check every URL, at most limit at a time; responses in URL order.
std::vector<Response>
probe_all(Prober &prober, std::span<const std::string> urls, std::size_t limit);

} // namespace linkcheck
