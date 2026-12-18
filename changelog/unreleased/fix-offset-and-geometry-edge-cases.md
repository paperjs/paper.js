### Fixed

- Fix `Path#offset()` dropping straight segments in line with the cap of an
  open path.
- Fix missed cusps in offsets of symmetric curves.
- Fix an error in `Path#outline()` of paths with stroke profiles that end in
  very short curves.
- Fix `Path#smooth({ type: 'geometric' })` producing `NaN` handles where
  segments coincide.
