### Fixed

- SVG export writes the `letterRotation` of point text as `rotate`, and SVG import reads `rotate` back, as one angle or as a list of angles for one letter each, so rotated letters keep their rotation when a text goes out to SVG and back (#2784).
