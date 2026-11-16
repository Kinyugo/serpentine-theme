// Scales a buffer on the GPU: a CUDA probe for the TextMate audit (VS Code's `cuda-cpp` grammar).
#include "convert.cuh"

#include <cstdio>
#include <vector>

#define CHECK(call)                                                \
    do {                                                           \
        cudaError_t err = (call);                                  \
        if (err != cudaSuccess) {                                  \
            std::fprintf(stderr, "%s\n", cudaGetErrorString(err)); \
            return;                                                \
        }                                                          \
    } while (0)

namespace convert {

template <typename T>
__global__ void scale_kernel(Span<T> out, Span<T> in, T factor) {
    __shared__ T tile[BLOCK_SIZE];
    const std::size_t i = blockIdx.x * blockDim.x + threadIdx.x;
    if (i >= in.size) {
        return;
    }
    tile[threadIdx.x] = in[i];
    __syncthreads();
#pragma unroll
    for (int k = 0; k < 4; ++k) {
        out[i] = tile[threadIdx.x] * factor;
    }
}

class Scaler {
public:
    explicit Scaler(float factor) : factor_(factor) {}

    void run(std::vector<float>& host) const {
        float* device = nullptr;
        CHECK(cudaMalloc(&device, host.size() * sizeof(float)));
        const Span<float> span{device, host.size()};
        scale(span, span, this->factor_);
        CHECK(cudaFree(device));
    }

private:
    float factor_;
};

void scale(Span<float> out, Span<float> in, float factor) {
    const unsigned blocks = (in.size + BLOCK_SIZE - 1) / BLOCK_SIZE;
    scale_kernel<float><<<blocks, BLOCK_SIZE>>>(out, in, factor);
    CHECK(cudaDeviceSynchronize());
}

}  // namespace convert
