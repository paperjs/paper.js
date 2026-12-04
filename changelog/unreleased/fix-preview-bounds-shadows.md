### Added

- Add the `shadow` option to `Item#getBounds()`, which includes the shadows
  of the item and its children.

### Fixed

- Include shadows in `Item#previewBounds`, so that `Item#rasterize()`, pattern
  tiles and groups with an opacity no longer cut them off.
