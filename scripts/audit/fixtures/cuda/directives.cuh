// Preprocessor directives in a CUDA header: a probe for the TextMate audit.
#pragma once

#include <cstdint>

#ifdef __CUDACC__
#define HD __host__ __device__
#else
#define HD
#endif

#if defined(CONVERT_DEBUG) && CONVERT_DEBUG > 1
#warning "verbose kernels"
#elif !defined(NDEBUG)
#define CONVERT_CHECKS 1
#endif

#ifndef BLOCK_DIM
#error "BLOCK_DIM must be set by the build"
#endif

#pragma nv_diag_suppress 177
#pragma GCC diagnostic push
#pragma GCC diagnostic ignored "-Wunused-parameter"

HD inline float sum4(const float* xs) {
    float total = 0.f;
#pragma unroll 4
    for (int i = 0; i < 4; ++i) {
        total += xs[i];
    }
    return total;
}

#define UNROLL _Pragma("unroll")

#pragma GCC diagnostic pop
#undef HD
