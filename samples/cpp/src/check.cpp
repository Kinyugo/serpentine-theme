// Check every link in a folder of Markdown files.
#include <algorithm>
#include <curl/curl.h>
#include <expected>
#include <filesystem>
#include <format>
#include <fstream>
#include <iostream>
#include <map>
#include <sstream>

#include "fetch.hpp"
#include "parse.hpp"

namespace fs = std::filesystem;
using namespace linkcheck;

constexpr std::size_t MAX_CONCURRENCY = 8;

class Report {
  public:
    std::size_t checked = 0;
    std::vector<Response> broken;

    void add(Response response) {
        ++checked;
        if (response.failed()) broken.push_back(std::move(response));
    }
};

static std::string read_file(const fs::path &path) {
    std::ifstream file{path};
    std::ostringstream text;
    text << file.rdbuf();
    return text.str();
}

std::expected<Report, std::string> check(const fs::path &root, Prober &prober) {
    if (!fs::is_directory(root)) {
        return std::unexpected{
            std::format("{} is not a directory", root.string())};
    }

    Report report;
    for (const auto &path : markdown_files(root)) {
        auto text = read_file(path);
        auto found = find_links(text);
        std::ranges::copy(html_links(text), std::back_inserter(found));
        auto links = unique(found);

        // one request per unique link, at most MAX_CONCURRENCY at once
        for (auto &response : probe_all(prober, links, MAX_CONCURRENCY)) {
            report.add(std::move(response));
        }

        std::cerr << std::format("{}: {} links\n", path.filename().string(),
                                 links.size());
    }

    return report;
}

std::string summary(Report report) {
    auto text = std::format("{} links, {} broken\n", report.checked,
                            report.broken.size());

    std::map<LinkStatus, int> counts;
    for (const auto &response : report.broken) ++counts[response.status];
    for (const auto &[status, count] : counts) {
        text += std::format("  {}: {}\n", to_string(status), count);
    }

    std::ranges::sort(report.broken, {}, &Response::url);
    for (const auto &[url, code, status] : report.broken) {
        auto shown = code ? std::to_string(*code) : "---";
        text += std::format("  {} {}\n", shown, url);
    }

    return text;
}

int main(int argc, char *argv[]) {
    fs::path root = argc > 1 ? argv[1] : "docs";
    curl_global_init(CURL_GLOBAL_DEFAULT);
    Fetcher fetcher;
    auto report = check(root, fetcher);
    curl_global_cleanup();

    if (!report) {
        std::cerr << report.error() << '\n';
        return 2;
    }

    std::cout << summary(*report);
    return report->broken.empty() ? 0 : 1;
}
