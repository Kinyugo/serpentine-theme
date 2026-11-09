cmake_minimum_required(VERSION 3.25)
project(linkcheck VERSION 0.1.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 23)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_EXPORT_COMPILE_COMMANDS ON)

find_package(CURL REQUIRED)

add_executable(linkcheck src/check.cpp src/fetch.cpp src/parse.cpp)
target_compile_options(linkcheck PRIVATE -Wall -Wextra -Wpedantic)
target_link_libraries(linkcheck PRIVATE CURL::libcurl)
