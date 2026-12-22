### Fixed

- Copies of items draw like the original again where the project's
  `currentStyle` is set: `Item#clone()`, `SymbolItem#embed()`,
  `Shape#toPath()`, `Path#toShape()`, `Item#copyAttributes()` and the boolean
  operations no longer take values from it that the original leaves unset.
