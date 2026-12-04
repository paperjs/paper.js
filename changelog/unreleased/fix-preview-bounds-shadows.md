### Added

- Add the `shadow` option to `Item#getBounds()`, which includes the shadows
  of the item and its children.

### Fixed

- Include shadows in `Item#previewBounds`, so that `Item#rasterize()`, the
  tiles of patterns and groups drawn with an opacity don't cut them off.
