### Fixed

- Draw items without allocating a scope object for each of them on every
  draw, also for those outside of the area that an update redraws. In a
  project of 3,000 items, a scroll update allocated about 1 MB, which made
  garbage collection interrupt scrolling and zooming.
