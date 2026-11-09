package com.example.linkcheck;

public enum LinkStatus {
  OK,
  REDIRECT,
  BROKEN,
  ERROR;

  static LinkStatus classify(int code) {
    if (code < 300) return OK;
    if (code < 400) return REDIRECT;
    return BROKEN;
  }

  @Override
  public String toString() {
    return name().toLowerCase();
  }
}
