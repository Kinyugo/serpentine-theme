#define _DEFAULT_SOURCE
#include "parse.h"

#include <dirent.h>
#include <regex.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static const char *const LINK = "\\[[^]]*\\]\\((https?://[^) \t\n]+)\\)";
static const char *const HREF = "<a[ \t\n][^>]*href=\"(https?://[^\"]+)\"";

void strings_push(struct strings *list, const char *text, size_t len) {
    if (list->len == list->cap) {
        list->cap = list->cap ? list->cap * 2 : 8;
        list->items = realloc(list->items, list->cap * sizeof *list->items);
    }

    list->items[list->len++] = strndup(text, len);
}

void strings_free(struct strings *list) {
    for (size_t i = 0; i < list->len; i++) {
        free(list->items[i]);
    }

    free(list->items);
    *list = (struct strings){0};
}

// every first capture group of pattern in text
static int captures(const char *pattern, int flags, const char *text,
                    struct strings *out) {
    regex_t regex;
    if (regcomp(&regex, pattern, REG_EXTENDED | flags) != 0) return -1;

    regmatch_t match[2];
    for (const char *at = text; regexec(&regex, at, 2, match, 0) == 0;
         at += match[0].rm_eo) {
        strings_push(out, at + match[1].rm_so, match[1].rm_eo - match[1].rm_so);
    }

    regfree(&regex);
    return 0;
}

int find_links(const char *text, struct strings *out) {
    return captures(LINK, 0, text, out);
}

int html_links(const char *text, struct strings *out) {
    return captures(HREF, REG_ICASE, text, out);
}

static int by_name(const void *a, const void *b) {
    return strcmp(*(char *const *)a, *(char *const *)b);
}

static int walk(const char *dir, struct strings *out) {
    DIR *handle = opendir(dir);
    if (!handle) return -1;

    struct dirent *entry;
    while ((entry = readdir(handle)) != NULL) {
        if (entry->d_name[0] == '.') continue;

        char path[4096];
        snprintf(path, sizeof path, "%s/%s", dir, entry->d_name);
        size_t len = strlen(entry->d_name);

        if (entry->d_type == DT_DIR) {
            if (walk(path, out) != 0) break;
        } else if (len > 3 && strcmp(entry->d_name + len - 3, ".md") == 0) {
            strings_push(out, path, strlen(path));
        }
    }

    closedir(handle);
    return 0;
}

int markdown_files(const char *root, struct strings *out) {
    if (walk(root, out) != 0) return -1;

    qsort(out->items, out->len, sizeof *out->items, by_name);
    return 0;
}

void unique(struct strings *list) {
    size_t kept = 0;

    for (size_t i = 0; i < list->len; i++) {
        bool seen = false;
        for (size_t j = 0; j < kept && !seen; j++) {
            seen = strcmp(list->items[i], list->items[j]) == 0;
        }

        if (seen) {
            free(list->items[i]);
        } else {
            list->items[kept++] = list->items[i];
        }
    }

    list->len = kept;
}
