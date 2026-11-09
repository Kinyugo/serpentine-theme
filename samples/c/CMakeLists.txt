cmake_minimum_required(VERSION 3.25)
project(linkcheck VERSION 0.1.0 LANGUAGES C)

set(CMAKE_C_STANDARD 23)
set(CMAKE_C_STANDARD_REQUIRED ON)
set(CMAKE_EXPORT_COMPILE_COMMANDS ON)

find_package(CURL REQUIRED)
find_package(Threads REQUIRED)

add_executable(linkcheck src/check.c src/fetch.c src/parse.c)
target_compile_options(linkcheck PRIVATE -Wall -Wextra -Wpedantic)
target_link_libraries(linkcheck PRIVATE CURL::libcurl Threads::Threads)
