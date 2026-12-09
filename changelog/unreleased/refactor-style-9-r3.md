### Fixed

- `new Color()`, `Color#set()` and the color operators clamp the alpha
  between `0` and `1`, as the `alpha` setter does.
- `Color#set()` notifies the color's owner, so `group.fillColor.set()`
  reaches the children and changed colors redraw.

### Changed

- `Color#toCanvasStyle()`, never documented, is internal now.
