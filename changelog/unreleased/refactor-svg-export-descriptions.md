### Added

- Add the `groupStyles` option to `exportSvg()`: with `false`, styles are
  written on the leaf items only instead of on the groups that share them.

### Changed

- Pass `processNode` in `exportSvg()` a plain description of each node,
  `{ tag, attributes, children }`, instead of an `SVGElement`, and let it
  return one.

### Fixed

- Export SVG as a string without a document, e.g. in workers.
