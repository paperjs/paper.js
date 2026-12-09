### Fixed

- Fix `Item#previewBounds` of clipped groups, which measured all of their
  content instead of their clip item.
- Fix `Raster#load()` for images that already failed to load, which never
  settled instead of rejecting.
