### Changed

- Return `null` from `Path#firstSegment`, `#lastSegment`, `#firstCurve` and
  `#lastCurve` on empty paths, as on compound paths, and type them so.
- Type `Path#arcTo()`, `#arcBy()` and those of `CompoundPath` by their
  documented forms only.
- Take `flatness`, `maxRecursion`, `ignoreStraight` and `matrix` as options
  in `new PathFlattener(path, options)`.
