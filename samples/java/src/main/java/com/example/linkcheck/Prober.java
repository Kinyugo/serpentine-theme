package com.example.linkcheck;

/** Anything that can check one link; called from many threads at once. */
@FunctionalInterface
public interface Prober {
  Response head(String url);
}
