// Package fetch checks links with HEAD requests, a limited number at a time.
package fetch

import (
	"context"
	"net/http"
	"sync"
	"time"
)

// Timeout is how long to wait for each reply.
const Timeout = 10 * time.Second

// LinkStatus is what checking a link found.
type LinkStatus int

const (
	OK LinkStatus = iota
	Redirect
	Broken
	Error
)

// String makes a LinkStatus print as its name (fmt.Stringer).
func (s LinkStatus) String() string {
	return [...]string{"ok", "redirect", "broken", "error"}[s]
}

// Response is the outcome for one URL. Code is 0 when nothing answered.
type Response struct {
	URL    string     `json:"url"`
	Code   int        `json:"code,omitempty"`
	Status LinkStatus `json:"status"`
}

// Failed reports whether the link is broken or unreachable.
func (r Response) Failed() bool {
	return r.Status == Broken || r.Status == Error
}

// Prober checks one link.
type Prober interface {
	Head(ctx context.Context, url string) Response
}

func classify(code int) LinkStatus {
	switch {
	case code < 300:
		return OK
	case code < 400:
		return Redirect
	default:
		return Broken
	}
}

// Fetcher checks links over HTTP.
type Fetcher struct {
	Client *http.Client
}

// NewFetcher returns a Fetcher that doesn't follow redirects.
func NewFetcher() *Fetcher {
	client := &http.Client{
		Timeout: Timeout,
		CheckRedirect: func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}

	return &Fetcher{Client: client}
}

// Head implements Prober.
func (f *Fetcher) Head(ctx context.Context, url string) Response {
	req, err := http.NewRequestWithContext(ctx, http.MethodHead, url, nil)
	if err != nil {
		return Response{URL: url, Status: Error}
	}

	reply, err := f.Client.Do(req)
	if err != nil {
		return Response{URL: url, Status: Error}
	}
	defer reply.Body.Close()

	return Response{
		URL:    url,
		Code:   reply.StatusCode,
		Status: classify(reply.StatusCode),
	}
}

// ProbeAll checks every URL, at most limit at a time, in order.
func ProbeAll(
	ctx context.Context, p Prober, urls []string, limit int,
) []Response {
	responses := make([]Response, len(urls))
	slots := make(chan struct{}, limit)
	var wg sync.WaitGroup

	for i, url := range urls {
		wg.Add(1)
		go func() {
			defer wg.Done()
			slots <- struct{}{} // wait for a free slot
			defer func() { <-slots }()
			responses[i] = p.Head(ctx, url)
		}()
	}

	wg.Wait()
	return responses
}
