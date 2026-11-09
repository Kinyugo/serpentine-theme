# linkcheck (C++)

Checks every link in a folder of Markdown files. C++23 (`std::regex`, `std::filesystem`, `std::jthread`,
`std::expected`) and libcurl for HTTP.

```sh
cmake -S . -B build
cmake --build build
./build/linkcheck ../docs
```
