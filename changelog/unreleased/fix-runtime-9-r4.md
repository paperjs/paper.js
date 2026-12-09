### Fixed

- Fix `Tween#start()` after `stop()`, or after frames of a tween created
  with `start: false`, which left the tween standing still.
- Emit the view size and a `Size` delta in the first resize event of
  PaperScript, as `View#viewSize` does, instead of the visible area in
  project coordinates and a `Point`.
- Report moves dispatched through `View#dispatchMouseEvent()` with button
  `-1`, as the DOM does.
- Return `false` from `Matrix#isInvertible()` for matrices with infinite
  scaling or shearing values.

### Changed

- Let tweens created through `new Tween()` on items run on the item's
  frames, as the ones of `Item#tween()` do.
