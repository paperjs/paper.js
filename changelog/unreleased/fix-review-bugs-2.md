### Fixed

- Fix `Color#set()` to release the gradient that it replaces, which kept
  notifying the color of its changes.
- Fix `Shape#type` to convert the radius and change the geometry.
- Fix `AreaText` with text wraps in its layer, which threw when scaled to
  nothing.
- Fix `PathText#strokeBounds`, which left out the stroke.
- Fix selecting points of rectangles, e.g. `rectangle.center.selected = true`,
  which threw.
- Fix `exportJSON(value, options)`, which added a formatter to the options.
- Fix `Item#name` and `Segment#name` to keep the old name in the lookup when
  they reject a numeric one.
- Fix `CurveLocation#segment`, which could return a segment from before a
  change of the path.
