# linkcheck (Rust)

Checks every link in a folder of Markdown files. The standard library has no HTTP client or regex, so it uses
[`ureq`](https://crates.io/crates/ureq) (blocking HTTP) and [`regex`](https://crates.io/crates/regex); concurrency is
`std::thread::scope`.

```sh
cargo run -- ../docs
cargo clippy
```
