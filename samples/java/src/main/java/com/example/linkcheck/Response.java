package com.example.linkcheck;

import java.util.OptionalInt;

/** The outcome for one URL; no code when nothing answered. */
public record Response(String url, OptionalInt code, LinkStatus status) {
  public boolean failed() {
    return status == LinkStatus.BROKEN || status == LinkStatus.ERROR;
  }
}
