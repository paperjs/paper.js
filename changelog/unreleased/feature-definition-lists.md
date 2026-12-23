### Changed

- List all definitions that a project uses in `Project#symbolDefinitions`,
  `Project#patternDefinitions` and `Project#swatchDefinitions`: also those inside
  of symbols and patterns, on ranges of text, and in gradients. Definitions come
  after those that they use.
- Hosted: These list what the items use if the host doesn't implement
  `getDefinitionKeys()`, not only what changed since the last `takeChanges()`.

### Fixed

- Hosted: `Project#takeChanges()` lists new swatches that are only used by the
  stops of gradients or the points of freeform ones.
- Hosted: Items that move to the project of another host bring copies of the
  swatches of their freeform gradients along.
