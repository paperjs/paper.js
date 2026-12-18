### Changed

- Draw the selections of paths faster where many are selected: views leave out
  those of the items that they don't draw, also in partial updates, points
  inside the square of the point before them are drawn once, and paths
  smaller than the square of a point draw one square in their middle instead
  of their outline and points.
