// Find the links in Markdown text and in the HTML inside it.
#pragma once

#include <filesystem>
#include <regex>
#include <string>
#include <unordered_set>
#include <vector>

namespace linkcheck {

/// A Markdown link to an http(s) URL; the first group is the target.
extern const std::regex LINK;

/// The target of every Markdown link.
std::vector<std::string> find_links(const std::string &text);
std::vector<std::string> html_links(const std::string &text);

/// Every .md file under root, sorted.
std::vector<std::filesystem::path>
markdown_files(const std::filesystem::path &root);

/// The items in first-seen order, without repeats.
template <typename T> std::vector<T> unique(const std::vector<T> &items) {
    std::unordered_set<T> seen;
    std::vector<T> kept;

    for (const auto &item : items) {
        if (seen.insert(item).second) kept.push_back(item);
    }

    return kept;
}

} // namespace linkcheck
