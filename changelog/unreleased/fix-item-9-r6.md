### Changed

- Return `null` from `Item#index` and `Project#index` once the item or
  project is removed, instead of `undefined`, as their types say.
- Type `Raster#image` as `HTMLImageElement | null`: rasters backed by a
  canvas return `null` there, see `Raster#canvas` and `Raster#element`.
