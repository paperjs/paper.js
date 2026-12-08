### Added

- Add the functions `exportJSON(value, options)` and `importJSON(json)`,
  which replace `Base.exportJSON()` and `Base.importJSON()`, and are also
  available on scopes and in PaperScript.

### Removed

- Remove `Base.exportJSON()` and `Base.importJSON()`, and `#exportJSON()` of
  all other objects than items and projects, such as `Point`, `Color`,
  `Segment` and `SymbolDefinition`: use `exportJSON(value)`.
