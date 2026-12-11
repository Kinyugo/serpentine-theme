package com.example.linkcheck;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.OptionalInt;
import java.util.concurrent.Semaphore;

/** Checks links over HTTP, at most {@code limit} at a time. */
public final class Fetcher implements Prober {
  public static final Duration TIMEOUT = Duration.ofSeconds(10);

  private final HttpClient client;
  private final Semaphore slots;

  public Fetcher(int limit) {
    client = HttpClient.newBuilder().connectTimeout(TIMEOUT).build();
    slots = new Semaphore(limit);
  }

  @Override
  public Response head(String url) {
    var request =
        HttpRequest.newBuilder(URI.create(url))
            .method("HEAD", HttpRequest.BodyPublishers.noBody())
            .timeout(TIMEOUT)
            .build();

    try {
      slots.acquire();
      try {
        int code = client.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
        return new Response(url, OptionalInt.of(code), LinkStatus.classify(code));
      } finally {
        slots.release();
      }
    } catch (IOException | InterruptedException e) {
      return new Response(url, OptionalInt.empty(), LinkStatus.ERROR);
    }
  }
}
