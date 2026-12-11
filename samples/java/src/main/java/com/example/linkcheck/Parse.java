package com.example.linkcheck;

import java.io.IOException;
import java.io.StringReader;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import javax.swing.text.MutableAttributeSet;
import javax.swing.text.html.HTML;
import javax.swing.text.html.HTMLEditorKit;
import javax.swing.text.html.parser.ParserDelegator;

/** Find the links in Markdown text and in the HTML inside it. */
public final class Parse {
  public static final Pattern LINK = Pattern.compile("\\[[^\\]]*\\]\\((https?://[^)\\s]+)\\)");

  private Parse() {}

  /** The target of every Markdown link to an http(s) URL. */
  public static List<String> findLinks(String text) {
    return LINK.matcher(text).results().map(m -> m.group(1)).toList();
  }

  /** The href of every {@code <a>} tag, read by the JDK's HTML parser. */
  public static List<String> htmlLinks(String text) {
    var collector = new AnchorCollector();

    try {
      new ParserDelegator().parse(new StringReader(text), collector, true);
    } catch (IOException e) {
      throw new IllegalStateException(e); // a StringReader can't fail
    }

    return collector.links;
  }

  public static List<Path> markdownFiles(Path root) throws IOException {
    try (Stream<Path> paths = Files.walk(root)) {
      return paths.filter(path -> path.toString().endsWith(".md")).sorted().toList();
    }
  }

  /** The items in first-seen order, without repeats. */
  public static <T> List<T> unique(List<T> items) {
    return List.copyOf(new LinkedHashSet<>(items));
  }

  private static final class AnchorCollector extends HTMLEditorKit.ParserCallback {
    final List<String> links = new ArrayList<>();

    @Override
    public void handleStartTag(HTML.Tag tag, MutableAttributeSet attrs, int pos) {
      if (tag != HTML.Tag.A) return;

      if (attrs.getAttribute(HTML.Attribute.HREF) instanceof String href
          && href.matches("https?://.+")) {
        links.add(href);
      }
    }
  }
}
