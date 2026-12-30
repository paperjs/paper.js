### Fixed

- Keep the children of an item when setting `Item#children` to its own list,
  which removed them all.
- Find the strokes of selected compound paths when hit-testing with
  `selected: true`.
- WebGPU: Free the memory of drawn text, images and shadows once nothing uses
  it, and stop doing the work of the heaviest scene so far in each frame.
- WebGPU: Limit the size at which blurred shadows are drawn, as browsers can't
  create canvases large enough for those of very large items.
