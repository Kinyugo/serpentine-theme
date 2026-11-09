/** HEAD requests, a limited number at a time. */
#ifndef LINKCHECK_FETCH_H
#define LINKCHECK_FETCH_H

#include <stddef.h>

#define TIMEOUT_SECONDS 10L

enum link_status { LINK_OK, LINK_REDIRECT, LINK_BROKEN, LINK_ERROR };

/** The outcome for one URL; code is 0 when nothing answered. */
struct response {
    char *url;
    long code;
    enum link_status status;
};

/** Anything that can check one link: a function and its state. */
struct prober {
    struct response (*head)(struct prober *self, const char *url);
    void *state;
};

const char *status_name(enum link_status status);
bool failed(const struct response *response);

/** A prober backed by libcurl. */
struct prober fetcher(void);

/** Check every url with at most limit threads; responses in url order. */
void probe_all(struct prober *prober, char *const *urls, size_t count,
               size_t limit, struct response *out);

#endif
