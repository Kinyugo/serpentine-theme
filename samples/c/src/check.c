/** Check every link in a folder of Markdown files. */
#include <curl/curl.h>
#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>

#include "fetch.h"
#include "parse.h"

#define MAX_CONCURRENCY 8

struct report {
    size_t checked;
    struct response *broken;
    size_t broken_len;
};

static void report_add(struct report *report, struct response response) {
    report->checked++;
    if (!failed(&response)) {
        free(response.url);
        return;
    }

    report->broken =
        realloc(report->broken, (report->broken_len + 1) * sizeof response);
    report->broken[report->broken_len++] = response;
}

static char *read_file(const char *path) {
    FILE *file = fopen(path, "rb");
    if (!file) return NULL;

    fseek(file, 0, SEEK_END);
    long size = ftell(file);
    rewind(file);

    char *text = malloc(size + 1);
    text[fread(text, 1, size, file)] = '\0';
    fclose(file);
    return text;
}

/** 0 on success; -1 with errno set when root can't be read. */
static int check(const char *root, struct prober *prober,
                 struct report *report) {
    struct stat info;
    if (stat(root, &info) != 0) return -1;
    if (!S_ISDIR(info.st_mode)) return errno = ENOTDIR, -1;

    struct strings files = {0};
    if (markdown_files(root, &files) != 0) return -1;

    for (size_t i = 0; i < files.len; i++) {
        char *text = read_file(files.items[i]);
        if (!text) continue;

        struct strings links = {0};
        find_links(text, &links);
        html_links(text, &links);
        unique(&links);

        // one request per unique link, at most MAX_CONCURRENCY at once
        struct response responses[links.len ? links.len : 1];
        probe_all(prober, links.items, links.len, MAX_CONCURRENCY, responses);
        for (size_t j = 0; j < links.len; j++) {
            report_add(report, responses[j]);
        }

        const char *name = strrchr(files.items[i], '/');
        fprintf(stderr, "%s: %zu links\n", name ? name + 1 : files.items[i],
                links.len);

        strings_free(&links);
        free(text);
    }

    strings_free(&files);
    return 0;
}

static int by_url(const void *a, const void *b) {
    const struct response *left = a, *right = b;
    return strcmp(left->url, right->url);
}

static void print_summary(struct report *report) {
    printf("%zu links, %zu broken\n", report->checked, report->broken_len);

    size_t counts[LINK_ERROR + 1] = {0};
    for (size_t i = 0; i < report->broken_len; i++) {
        counts[report->broken[i].status]++;
    }

    for (enum link_status s = LINK_OK; s <= LINK_ERROR; s++) {
        if (counts[s]) printf("  %s: %zu\n", status_name(s), counts[s]);
    }

    qsort(report->broken, report->broken_len, sizeof *report->broken, by_url);
    for (size_t i = 0; i < report->broken_len; i++) {
        struct response *r = &report->broken[i];
        if (r->code)
            printf("  %ld %s\n", r->code, r->url);
        else
            printf("  --- %s\n", r->url);
    }
}

int main(int argc, char **argv) {
    const char *root = argc > 1 ? argv[1] : "docs";
    curl_global_init(CURL_GLOBAL_DEFAULT);
    struct prober prober = fetcher();
    struct report report = {0};

    if (check(root, &prober, &report) != 0) {
        fprintf(stderr, "%s: %s\n", root, strerror(errno));
        return 2;
    }

    print_summary(&report);
    curl_global_cleanup();
    return report.broken_len > 0 ? 1 : 0;
}
