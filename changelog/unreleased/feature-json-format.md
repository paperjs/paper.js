### Added

- Add `paper/legacy` with `convertJson()`, which converts JSON of versions before
  1.0, e.g. `project.importJson(convertJson(json))`.

### Changed

- Write types in JSON as objects instead of lists, e.g. `{ "$Path": { … } }` for
  `["Path", { … }]`, and references as `{ "$": 0 }`. JSON of older versions needs
  to be converted with `convertJson()`, and throws an error if it isn't.
- Throw an error when JSON refers to unknown classes or definitions. They came
  back as lists or `undefined`.
- Throw an error in `registerClasses()` for names with a meaning in JSON.

### Fixed

- Keep lists in `item.data`, and in other data that `exportJson()` writes, that
  look like references or types in JSON. `['#ff0000']` came back as `undefined`,
  and `['Path', {}]` as a path.
- Import gradients and symbol, pattern and swatch definitions again that were
  exported on their own or in `item.data`, which threw.
- Keep the colors of runs when setting `TextItem#runs` to those of another text.
