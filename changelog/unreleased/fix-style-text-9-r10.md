### Fixed

- Fix unitless strings as `lineHeight`, such as `'1.5'`, which were read as
  pixels instead of factors of the font size, as numbers are.
- Fix setting `TextItem#runs` to the text's own runs, which gave every run
  the style of the first one where its own matched the defaults.
- Fix the bounds of a `PathText` without a text path, which threw for
  letters without width.
