package com.example.linkcheck;

import static com.example.linkcheck.Parse.findLinks;
import static com.example.linkcheck.Parse.htmlLinks;
import static com.example.linkcheck.Parse.markdownFiles;
import static com.example.linkcheck.Parse.unique;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/** Check every link in a folder of Markdown files. */
public final class Check {
  static final int MAX_CONCURRENCY = 8;

  /** What a check found. */
  static final class Report {
    int checked = 0;
    final List<Response> broken = new ArrayList<>();

    void add(Response response) {
      checked++;
      if (response.failed()) broken.add(response);
    }
  }

  static final class UsageException extends Exception {
    UsageException(String message) {
      super(message);
    }
  }

  static Report check(Path root, Prober prober) throws IOException, UsageException {
    if (!Files.isDirectory(root)) {
      throw new UsageException(root + " is not a directory");
    }

    var report = new Report();
    for (Path path : markdownFiles(root)) {
      String text = Files.readString(path);
      var found = Stream.concat(findLinks(text).stream(), htmlLinks(text).stream());
      var links = unique(found.toList());

      // a virtual thread per link; the prober limits how many run at once
      var futures = new ArrayList<Future<Response>>();
      try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
        for (var url : links) {
          futures.add(executor.submit(() -> prober.head(url)));
        }
      } // close() waits for every task

      for (var future : futures) {
        report.add(future.resultNow());
      }

      System.err.printf("%s: %d links%n", path.getFileName(), links.size());
    }

    return report;
  }

  static String summary(Report report) {
    Map<LinkStatus, Long> statuses =
        report.broken.stream()
            .collect(Collectors.groupingBy(Response::status, TreeMap::new, Collectors.counting()));

    var lines = new ArrayList<String>();
    lines.add("%d links, %d broken".formatted(report.checked, report.broken.size()));
    statuses.forEach((status, count) -> lines.add("  %s: %d".formatted(status, count)));

    report.broken.stream()
        .sorted(Comparator.comparing(Response::url))
        .forEach(
            r ->
                lines.add(
                    "  %s %s"
                        .formatted(r.code().isPresent() ? r.code().getAsInt() : "---", r.url())));

    return String.join("\n", lines);
  }

  public static void main(String[] args) throws IOException {
    var root = Path.of(args.length > 0 ? args[0] : "docs");

    try {
      var report = check(root, new Fetcher(MAX_CONCURRENCY));
      System.out.println(summary(report));
      System.exit(report.broken.isEmpty() ? 0 : 1);
    } catch (UsageException e) {
      System.err.println(e.getMessage());
      System.exit(2);
    }
  }
}
