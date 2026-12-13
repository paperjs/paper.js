### Changed

- Hosted: Views of projects whose host leaves drawing to Paper.js, with
  `draw: true`, only draw the areas again in which scripts changed items, as
  other views do. What the host changes still draws the whole view.
