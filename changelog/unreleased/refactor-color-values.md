### Changed

- `new Color('rgb', [red, green, blue], alpha)`, an undocumented internal
  form, no longer reads the alpha.
- `new Color()` no longer reads objects that aren't plain, such as class
  instances or `Object.create(null)`, by their property names, as
  `Color.from()` and `Color#equals()` already did.

### Fixed

- Fix the alpha of gradient and pattern colors in JSON and in
  `new Color(type, ...components)`, which dropped it. Their constructors take
  it after their components.
- Fix copies of gradient colors, whose items didn't redraw when their gradient
  changed.
