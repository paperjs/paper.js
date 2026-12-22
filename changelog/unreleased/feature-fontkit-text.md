### Added

- Add `paper/fontkit`, to shape text with fontkit in the fonts added with
  `fonts.add()`, for `use(fontkit)`: it lays out the same in every renderer,
  and the WebGPU renderer draws its letters as paths, sharp at any zoom,
  instead of as bitmaps. Text in other fonts is set by the browser as before,
  and so are runs that mix directions, such as Hebrew with numbers.
- Add `TextItem#createOutlines()`, to turn text in fonts that fontkit shapes
  into paths, a compound path for each run in its style, with its underline
  and strikethrough in a path of their own.

### Changed

- The WebGPU renderer uploads the outline of each letter and the geometry of
  each symbol definition once, however often they are placed.
