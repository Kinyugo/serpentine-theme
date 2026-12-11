// Command linkcheck checks every link in a folder of Markdown files.
package main

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strings"

	"example.com/linkcheck/fetch"
	"example.com/linkcheck/parse"
)

const maxConcurrency = 8

// Report collects what a check found.
type Report struct {
	Checked int              `json:"checked"`
	Broken  []fetch.Response `json:"broken"`
}

func (r *Report) add(response fetch.Response) {
	r.Checked++
	if response.Failed() {
		r.Broken = append(r.Broken, response)
	}
}

// ErrNotDir is returned when the root to check is not a directory.
var ErrNotDir = errors.New("not a directory")

func check(ctx context.Context, root string, p fetch.Prober) (*Report, error) {
	info, err := os.Stat(root)
	if err != nil {
		return nil, fmt.Errorf("check %s: %w", root, err)
	}
	if !info.IsDir() {
		return nil, fmt.Errorf("check %s: %w", root, ErrNotDir)
	}

	files, err := parse.MarkdownFiles(root)
	if err != nil {
		return nil, err
	}

	report := &Report{}
	for _, path := range files {
		data, err := os.ReadFile(path)
		if err != nil {
			return nil, err
		}

		text := string(data)
		found := append(parse.FindLinks(text), parse.HTMLLinks(text)...)
		links := parse.Unique(found)

		// one request per unique link; ProbeAll limits how many run at once
		for _, response := range fetch.ProbeAll(ctx, p, links, maxConcurrency) {
			report.add(response)
		}

		name := filepath.Base(path)
		fmt.Fprintf(os.Stderr, "%s: %d links\n", name, len(links))
	}

	return report, nil
}

func summary(report *Report) string {
	counts := map[fetch.LinkStatus]int{}
	for _, response := range report.Broken {
		counts[response.Status]++
	}

	lines := []string{
		fmt.Sprintf("%d links, %d broken", report.Checked, len(report.Broken)),
	}

	for status := fetch.OK; status <= fetch.Error; status++ {
		if counts[status] > 0 {
			line := fmt.Sprintf("  %v: %d", status, counts[status])
			lines = append(lines, line)
		}
	}

	byURL := func(a, b fetch.Response) int { return cmp.Compare(a.URL, b.URL) }
	sorted := slices.SortedFunc(slices.Values(report.Broken), byURL)
	for _, r := range sorted {
		code := "---"
		if r.Code != 0 {
			code = fmt.Sprint(r.Code)
		}
		lines = append(lines, fmt.Sprintf("  %s %s", code, r.URL))
	}

	return strings.Join(lines, "\n")
}

func main() {
	asJSON := flag.Bool("json", false, "print the report as JSON")
	flag.Parse()
	root := cmp.Or(flag.Arg(0), "docs")

	report, err := check(context.Background(), root, fetch.NewFetcher())
	if errors.Is(err, ErrNotDir) || errors.Is(err, fs.ErrNotExist) {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(2)
	} else if err != nil {
		panic(err)
	}

	if *asJSON {
		json.NewEncoder(os.Stdout).Encode(report)
	} else {
		fmt.Println(summary(report))
	}

	if len(report.Broken) > 0 {
		os.Exit(1)
	}
}
