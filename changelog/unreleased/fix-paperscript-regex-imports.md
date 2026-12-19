### Fixed

- PaperScript: Leave regular expressions out of the `imports` that
  `PaperScript.compile()` lists, which made scripts with one fail to run in
  hosts that load the imports first.
