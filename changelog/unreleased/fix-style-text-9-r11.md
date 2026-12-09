### Fixed

- Fix superscripts and subscripts with font sizes in units, such as `'24pt'`,
  which were set at full size instead of smaller.
- Fix `importSVG()` with `fetchImages: false` restoring items that SVG
  exported by Paper.js stores with rasters that link to files or URLs. These
  items are imported as drawn instead.
