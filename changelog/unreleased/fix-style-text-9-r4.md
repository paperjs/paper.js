### Fixed

- Fix `Color#type` to notify the color's owner, so that the colors of group
  children and the drawn color change with it.
- Fix `TextItem#unlink()` to keep the style of the item's first character,
  not of the one before it.
- Fix the SVG export of right-to-left text, which was anchored on the wrong
  side.
