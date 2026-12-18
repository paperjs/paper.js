### Changed

- Text: Speed up line wrapping for rectangular `AreaText` frames and long
  paragraphs by resolving rectangle spans directly and caching paragraph word
  boundaries.

### Fixed

- Compare `orientation`, `textPath`, and layout properties (`AreaText` and
  `PathText` fields) in `TextItem#equals()`.
