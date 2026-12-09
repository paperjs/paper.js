### Fixed

- Fix the preview bounds and compositing of clipped groups whose clip mask has
  effects.
- Fix `Raster#load()` rejecting with the error of an image the raster had
  replaced, and copies of loading rasters never loading.
- Fix `TextItem#runs` set to plain objects dropping the text's style for the
  properties they leave out, such as its fill color.
- Fix `Path#flatten(0)` subdividing to the limit instead of using the default
  flatness.
- Fix `path.segments = null` and `path.pathData = null` throwing instead of
  emptying the path, and `smooth()` and `simplify()` throwing on `from: null`
  or `to: null`.
- Fix `Project#invalidate()` throwing on columns with `keys: null`.
- Fix false double-clicks between events from `View#dispatchMouseEvent()` and
  the DOM, by timing dispatched events with `performance.now()`.

### Changed

- Return the path itself, resolved, from `PathItem#intersect([])`, as
  `subtract([])` and `intersect()` from `paper/boolean` do.
- Ignore transformations of the view by singular matrices, such as
  `view.scale(0)`.
- Emit a load event on copies of loaded rasters too, as setting
  `Raster#image` does.
- List all values passed in the error for invalid `Matrix` arguments.
