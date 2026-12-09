### Fixed

- Fix clip masks with effects ignoring the matrix of the effects' output, as
  that of shapes, rasters, symbol items and text.
- Fix `StrokeProfileStop` losing its offset in JSON when it isn't on a path.
- Fix `PathText` throwing on text paths without length.
- Fix `Numerical.solveQuartic()` returning 0 instead of -1 when all
  coefficients are 0.
