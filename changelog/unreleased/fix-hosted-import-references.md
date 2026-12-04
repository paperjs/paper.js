### Fixed

- Resolve references to the host's definitions, such as `['@pattern/Dots']`,
  in `importJSON()` of hosted projects, where they stayed arrays and failed
  later, e.g. in a current style with a pattern fill.
