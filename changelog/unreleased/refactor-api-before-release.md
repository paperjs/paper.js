### Changed

- `PathItem#reorient()` takes an options object, `reorient({ fillRule, clockwise })`, and uses the item's own `fillRule` by default. Before, `reorient()` always applied the even-odd rule and took `reorient(nonZero, clockwise)`: pass `{ fillRule: 'evenodd' }` or set the item's `fillRule` for the old default.
