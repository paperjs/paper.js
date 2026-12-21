### Fixed

- WebGPU rendering at far zoom no longer stalls the machine or queues frames
  faster than the GPU finishes them.
- WebGPU views no longer flash a partial first frame at the default 300×150
  canvas size before initialization finishes.
