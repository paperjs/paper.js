### Changed

- Call the `processItem()` option of SVG imports only with items, no longer
  with the `SymbolDefinition` of a `<symbol>` element.
- Declare that `Item#exportSVG()` returns `null` for items that SVG has no
  element for, such as `HostItem`.

### Fixed

- Leave out items that SVG has no element for, such as `HostItem`, in SVG
  exports, instead of failing in symbols, patterns and with `bounds`.
- Import `vector-effect` as a boolean `strokeScaling`, not as a string.
