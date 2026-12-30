### Added

- Add `Project#definitions`, with the lists of the definitions that a project
  uses: `project.definitions.symbols`, `patterns` and `swatches`.

### Deprecated

- Deprecate `Project#symbolDefinitions` and `Project#patternDefinitions`, use
  `Project#definitions.symbols` and `Project#definitions.patterns` instead.

### Removed

- Remove `Project#swatchDefinitions`, which only the release candidates had, use
  `Project#definitions.swatches` instead.
