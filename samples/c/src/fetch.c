#include "fetch.h"

#include <curl/curl.h>
#include <pthread.h>
#include <string.h>

const char *status_name(enum link_status status) {
    static const char *const names[] = {
        [LINK_OK] = "ok",
        [LINK_REDIRECT] = "redirect",
        [LINK_BROKEN] = "broken",
        [LINK_ERROR] = "error",
    };

    return names[status];
}

bool failed(const struct response *response) {
    return response->status == LINK_BROKEN || response->status == LINK_ERROR;
}

static enum link_status classify(long code) {
    if (code < 300) return LINK_OK;
    if (code < 400) return LINK_REDIRECT;
    return LINK_BROKEN;
}

static struct response curl_head(struct prober *self, const char *url) {
    (void)self;
    struct response response = {.url = strdup(url), .status = LINK_ERROR};

    CURL *curl = curl_easy_init();
    if (!curl) return response;

    curl_easy_setopt(curl, CURLOPT_URL, url);
    curl_easy_setopt(curl, CURLOPT_NOBODY, 1L);
    curl_easy_setopt(curl, CURLOPT_TIMEOUT, TIMEOUT_SECONDS);
    curl_easy_setopt(curl, CURLOPT_NOSIGNAL, 1L);

    if (curl_easy_perform(curl) == CURLE_OK) {
        curl_easy_getinfo(curl, CURLINFO_RESPONSE_CODE, &response.code);
        response.status = classify(response.code);
    }

    curl_easy_cleanup(curl);
    return response;
}

struct prober fetcher(void) { return (struct prober){.head = curl_head}; }

struct job {
    struct prober *prober;
    char *const *urls;
    size_t count;
    size_t next;
    pthread_mutex_t lock;
    struct response *out;
};

// take the next unclaimed url until none are left
static void *worker(void *arg) {
    struct job *job = arg;

    for (;;) {
        pthread_mutex_lock(&job->lock);
        size_t index = job->next++;
        pthread_mutex_unlock(&job->lock);

        if (index >= job->count) return NULL;
        job->out[index] = job->prober->head(job->prober, job->urls[index]);
    }
}

void probe_all(struct prober *prober, char *const *urls, size_t count,
               size_t limit, struct response *out) {
    struct job job = {.prober = prober,
                      .urls = urls,
                      .count = count,
                      .lock = PTHREAD_MUTEX_INITIALIZER,
                      .out = out};

    size_t threads = limit < count ? limit : count;
    pthread_t workers[threads ? threads : 1];

    for (size_t i = 0; i < threads; i++) {
        pthread_create(&workers[i], NULL, worker, &job);
    }

    for (size_t i = 0; i < threads; i++) {
        pthread_join(workers[i], NULL);
    }
}
