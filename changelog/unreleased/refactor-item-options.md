### Changed

- Items keep their fill and stroke while they are clip masks. They still aren't
  drawn, but show again once the item isn't a mask anymore. Setting
  `Item#clipMask` or `Group#clipped` to `true` removed them for good before.

### Fixed

- Support `{ insert: false }` in `Shape#toPath()`, `Path#toShape()` and
  `TextItem#createOutlines()`, as in `Item#clone()`. They only took a boolean,
  and inserted the new item when options were passed.
- Fix the documentation of `Item#applyMatrix`: shapes, rasters, symbol items
  and text always keep their matrix.
