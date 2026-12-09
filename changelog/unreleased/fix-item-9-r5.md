### Fixed

- Fix `Item#tween()` with a duration of `0`, which dropped the target state
  and never completed: such tweens now apply their end state when they start.
- Fix `Item#insertAbove()` and `#insertBelow()` of an item inside the item,
  which removed it and still returned it instead of `null`.
- Fix `Raster#image` and `#source`, which switched back to an image they
  replaced, when that one loaded last.
