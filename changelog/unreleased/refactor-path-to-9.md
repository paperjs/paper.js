### Changed

- `Path#firstSegment`, `#lastSegment`, `#firstCurve` and `#lastCurve`
  return `null` on empty paths, as on compound paths, and are typed so.
- `Path#arcTo()`, `#arcBy()` and those of `CompoundPath` are typed by
  their documented forms only.
- `new PathFlattener(path, options)` takes `flatness`, `maxRecursion`,
  `ignoreStraight` and `matrix` as options.
