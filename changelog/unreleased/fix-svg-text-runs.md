### Fixed

- SVG import reads the styles of `<tspan>` elements into the runs of the text, so rich text keeps its fonts, sizes and colors when it goes out to SVG and back (#2665).
