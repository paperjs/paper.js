### Fixed

- Keep the points, `delta`, `velocity`, `elapsed` and `count` of tool events as they were when fired, rather than those of the tool's latest event, so that scripts can keep events and read them later.
