### Fixed

- Type the style properties of `TextRange`, as `text.words[0].fontSize = 24`, and the text style properties of `Group`, which passes them on to its children.

### Changed

- Type the color properties of `Style` as `Color | null`, as they are for items, since a style without a fill or stroke has `null`.
