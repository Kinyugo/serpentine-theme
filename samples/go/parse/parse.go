// Package parse finds the links in Markdown text and in the HTML inside it.
package parse

import (
	"io/fs"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
)

// Link matches a Markdown link to an http(s) URL.
var Link = regexp.MustCompile(`\[[^\]]*\]\((https?://[^)\s]+)\)`)

var href = regexp.MustCompile(`(?i)<a\s[^>]*href="(https?://[^"]+)"`)

// FindLinks returns the target of every Markdown link.
func FindLinks(text string) []string {
	return submatches(Link, text)
}

// HTMLLinks returns the href of every <a> tag.
func HTMLLinks(text string) []string {
	return submatches(href, text)
}

func submatches(pattern *regexp.Regexp, text string) []string {
	var urls []string
	for _, match := range pattern.FindAllStringSubmatch(text, -1) {
		urls = append(urls, match[1])
	}

	return urls
}

// MarkdownFiles lists every .md file under root, sorted.
func MarkdownFiles(root string) ([]string, error) {
	var files []string
	visit := func(path string, entry fs.DirEntry, err error) error {
		if err != nil {
			return err
		}

		if !entry.IsDir() && strings.HasSuffix(path, ".md") {
			files = append(files, path)
		}

		return nil
	}

	err := filepath.WalkDir(root, visit)
	slices.Sort(files)
	return files, err
}

// Unique returns the items in first-seen order, without repeats.
func Unique[T comparable](items []T) []T {
	seen := make(map[T]bool, len(items))
	var kept []T

	for _, item := range items {
		if !seen[item] {
			seen[item] = true
			kept = append(kept, item)
		}
	}

	return kept
}
