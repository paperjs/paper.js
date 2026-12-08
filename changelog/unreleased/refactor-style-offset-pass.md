### Fixed

- Fix text with a font size in percent, such as `'50%'`, which canvas
  couldn't read.
- Type `GradientStop#offset` and `Style#fontVariations` as possibly `null`,
  as they are when unset.
