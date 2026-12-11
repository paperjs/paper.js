### Added

- Add the `PaperScript.Globals` type of the globals that scripts see, for
  editors that complete PaperScript.

### Changed

- PaperScript and `PaperScope#install()` no longer expose `agent` and
  `support` as globals. They remain on the scope as `paper.agent` and
  `paper.support`.

### Removed

- Remove `Base` from the scope, and with it from the globals of PaperScript.
  It is still exported by the `paper` module.
