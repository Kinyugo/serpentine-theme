# Getting started

Install the toolchain for your language, then point `linkcheck` at a folder of Markdown files:

```sh
linkcheck docs
```

It reads every `.md` file under the folder, collects the links, and checks each one once.

- Python projects use [uv](https://github.com/astral-sh/uv).
- Rust projects use [Cargo](https://doc.rust-lang.org/cargo/).
- Node projects use [npm](https://docs.npmjs.com/).

Broken links are listed with their status code, like this one: [old page](https://example.com/this-page-was-moved).
