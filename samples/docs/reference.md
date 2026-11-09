# Reference

| Setting | Default | Meaning |
|---|---|---|
| `MAX_CONCURRENCY` | 8 | Requests in flight at once |
| `TIMEOUT` | 10 s | How long to wait for each reply |

A link counts as **broken** when the server answers 400 or above, and as an **error** when there is no answer at all
(a [host that doesn't exist](https://no-such-host.invalid/) or a timeout).

Links inside raw HTML are checked too: <a href="https://www.w3.org/TR/html52/">HTML 5.2</a>.

See the [HTTP semantics](https://www.rfc-editor.org/rfc/rfc9110) for what each status code means.
