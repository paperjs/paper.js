### Fixed

- Hosted: Update `length`, `area`, `bounds`, `rotation` and `clipped` after the
  host changes an item, or `Project#importContent()` restores one.
- Hosted: Update the bounds of groups when items move that a script added to
  them.
- Hosted: Host items without children are no longer empty once they are loaded.
- Hosted: Imported JSON and SVG text no longer takes
  `Project#currentTextStyle`.
- Hosted: `importJson()` finds the symbols, patterns and swatches of the host,
  as `Project#importJson()` does. If the host has any, a list with only one
  string that starts with `@` is a reference to them, not data.
- Hosted: `Project#hasChanges()` no longer reports changed data of removed items.
