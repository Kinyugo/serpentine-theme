# linkcheck (C)

Checks every link in a folder of Markdown files. C23, POSIX regex and threads, and libcurl for HTTP (the C standard
library has none).

```sh
cmake -S . -B build
cmake --build build
./build/linkcheck ../docs
```
