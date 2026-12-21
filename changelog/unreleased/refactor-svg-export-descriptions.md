### Changed

- Pass `processNode` in `exportSVG()` a plain description of each node,
  `{ tag, attributes, children }`, instead of an `SVGElement`, and let it
  return one.

### Fixed

- Export SVG as a string without a document, e.g. in workers.
