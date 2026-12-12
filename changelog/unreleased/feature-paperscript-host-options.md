### Added

- PaperScript: Add the options `globals` and `install` to
  `PaperScript.execute()`, for hosts that run several scripts in one scope:
  `globals` gives the code further globals for the run, ahead of the scope's,
  and the `tool` that its tool handlers are for, and `install: false` leaves
  installing the exported handlers and activating the tool to the host.
