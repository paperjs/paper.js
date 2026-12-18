### Fixed

- Fix errors with items and segments named like the properties of objects, e.g.
  `'constructor'` or `'toString'`.
- Fix an error in `getItems()` when matching an object against a property
  without a value, e.g. `{ pivot: { x: 0 } }` with items without a pivot.
- Return the `point` in the hit results of strokes of `Shape` items.
- Hit-test the `position` of items at a pivot outside their bounds.
- Fix `strokeBounds` of items without a parent that have `strokeScaling` set to
  `false`, which scaled their strokes.
