### Fixed

- `PathText#bounds` no longer throws when a host lays out text with no lines.
- `SwatchDefinition#name` and `#project` types now match other definitions
  (`string | null` and `readonly`), and `PaperScript.compile()` always returns
  `declared` as an array.
