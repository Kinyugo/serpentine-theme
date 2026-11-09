/** Find the links in Markdown text and in the HTML inside it. */
#ifndef LINKCHECK_PARSE_H
#define LINKCHECK_PARSE_H

#include <stddef.h>

/** A growable list of owned strings. */
struct strings {
    char **items;
    size_t len;
    size_t cap;
};

void strings_push(struct strings *list, const char *text, size_t len);
void strings_free(struct strings *list);

/** Append the target of every Markdown link to an http(s) URL. */
int find_links(const char *text, struct strings *out);
int html_links(const char *text, struct strings *out);

/** Append every .md file under root, sorted; -1 with errno set on failure. */
[[nodiscard]] int markdown_files(const char *root, struct strings *out);

/** Drop repeats in place, keeping the first of each. */
void unique(struct strings *list);

#endif
