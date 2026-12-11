package com.example.linkcheck;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import org.junit.jupiter.api.Test;

class ParseTest {
  @Test
  void findsMarkdownAndHtmlLinks() {
    var text = "[a](https://a.example) <a href=\"https://b.example\">b</a>";

    assertEquals(List.of("https://a.example"), Parse.findLinks(text));
    assertEquals(List.of("https://b.example"), Parse.htmlLinks(text));
  }

  @Test
  void uniqueKeepsFirstSeenOrder() {
    assertEquals(List.of(2, 1), Parse.unique(List.of(2, 1, 2)));
  }
}
