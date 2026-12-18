### Fixed

- Swap handle selection flags and invalidate cached `CurveLocation` instances
  when reversing a `Path`.
- Keep `Path#curves` in sync after `Path#removeSegments()` with an end beyond
  the last segment.
- Close the loop at the start of the path when `Path#join()` prepends a closed
  path instead of closing it at the end.
- Clear a path's `strokeProfile` when setting `Path#segments` to an empty array.
- Mark the resulting `Path` as closed when `PathItem#resolveCrossings()` resolves
  an open path to a single closed loop.
