### Security

- Read invalid SVG arcs and `hsl()` colors, and long white space in SVG text,
  without blocking for seconds, or much longer with more data. This matters
  above all on servers that import SVG from others. Arcs with missing values are
  now left out, instead of splitting a number to fill them in.
