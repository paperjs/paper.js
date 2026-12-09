### Fixed

- Fix PaperScript passing `paper` and `tool` twice to the code, which
  failed in strict evaluators, and gave the code the scope's active tool
  instead of the one created for it.
- Fix the first press of a view near the origin counting as a double-click
  when the event times start near 0.
- Fix `exportJSON()` of a `Line`, which exported `{}`.

### Changed

- Name and document the second parameter of `Matrix#apply()`,
  `setApplyMatrix`.
