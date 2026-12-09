### Changed

- Word error messages alike, starting with "Invalid", "Unknown",
  "Unsupported" or "Unable to".
- Make `ToolEvent#lastPoint` the current point when the mouse first enters the
  view, so `#delta` is zero there and `#middlePoint` the point, not `null`.
- Type `Project#host` and `#currentTextStyle` as `null` without one, and
  `Project#index` as `undefined` once removed.
