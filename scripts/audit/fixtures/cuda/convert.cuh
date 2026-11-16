// Header for convert.cu: a CUDA probe for the TextMate audit (`.cuh` is `cuda-cpp` too).
#pragma once

#include <cstddef>

namespace convert {

constexpr int BLOCK_SIZE = 256;

template <typename T>
struct Span {
    T* data;
    std::size_t size;

    __host__ __device__ T& operator[](std::size_t i) const { return data[i]; }
};

void scale(Span<float> out, Span<float> in, float factor);

}  // namespace convert
