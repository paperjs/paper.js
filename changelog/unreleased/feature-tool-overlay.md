### Added

- Tool: Add `tool.onDraw` and `tool.draw()`, to draw over the project what
  belongs to the tool, such as a marquee, in the coordinates of the view. In
  a browser it draws into a canvas of its own over the view's, and hosts draw
  it last in `project.draw()`.
