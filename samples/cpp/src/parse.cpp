#include "parse.hpp"

#include <algorithm>

namespace fs = std::filesystem;

namespace linkcheck {

const std::regex LINK{R"(\[[^\]]*\]\((https?://[^)\s]+)\))"};
static const std::regex HREF{R"re(<a\s[^>]*href="(https?://[^"]+)")re",
                             std::regex::icase};

static std::vector<std::string> captures(const std::regex &pattern,
                                         const std::string &text) {
    std::vector<std::string> found;
    for (std::sregex_iterator it{text.begin(), text.end(), pattern}, end;
         it != end; ++it) {
        found.push_back((*it)[1]);
    }

    return found;
}

std::vector<std::string> find_links(const std::string &text) {
    return captures(LINK, text);
}

std::vector<std::string> html_links(const std::string &text) {
    return captures(HREF, text);
}

std::vector<fs::path> markdown_files(const fs::path &root) {
    std::vector<fs::path> files;
    for (const auto &entry : fs::recursive_directory_iterator{root}) {
        if (entry.is_regular_file() && entry.path().extension() == ".md") {
            files.push_back(entry.path());
        }
    }

    std::ranges::sort(files);
    return files;
}

} // namespace linkcheck
