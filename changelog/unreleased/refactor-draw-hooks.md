### Added

- Add `event.pixelRatio` to the events of `Item#onDrawSelection`.

### Changed

- `event.matrix` of `Tool#onDraw` now goes from the coordinates of the project,
  which those of mouse events are in, to the pixels of the view. It was an
  identity matrix. The context still draws in the pixels of the view.
- SVG and WebGPU: Call the `onDraw` handlers of the same items as Canvas does:
  not in groups that are transparent, have effects or are replaced by their own
  handlers, but also in the content of symbols with SVG. They now draw at the
  opacity of their items.
- Hosted: Call the `onDraw` handlers in the content of symbols too, and leave
  out those that Canvas doesn't call. `Project#hasDrawHandlers()` includes them.

### Fixed

- Fix what `onDraw` handlers in the content of symbols draw staying behind when
  a placement moves.
- SVG: Fix items that their `onDraw` handlers replace showing up again on the
  next update without changes.
- Hosted: Don't load all items of a layer when its content is read, e.g. its
  opacity.
