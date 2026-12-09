### Fixed

- Fix `Raster#size` set to an empty size, which kept the old bounds and
  canvas.
- Fix `Raster#opacity` with blend modes that canvas lacks, such as `'add'`,
  which applied the opacity twice.
