### Fixed

- Fix superscripts and subscripts with font sizes in units, such as `'24pt'`,
  which were set at full size instead of smaller.
- Fix `importSVG()` with `fetchImages: false` restoring items that SVG
  exported by Paper.js stores, which could hold rasters that link to files or
  URLs. They are imported as drawn instead.
