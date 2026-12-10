### Fixed

- Fix `new Color()`, `Color#set()` and the color operators, which didn't
  clamp the alpha between `0` and `1` as the `alpha` setter does.
- Fix `Color#set()`, which didn't notify the color's owner, so
  `group.fillColor.set()` didn't reach the children or redraw.

### Changed

- Make `Color#toCanvasStyle()`, which was never documented, internal.
