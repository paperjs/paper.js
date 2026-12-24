### Fixed

- Keep text sharp at any zoom in the WebGPU renderer when its letters are drawn
  by the browser. Large text and many texts turned blurry when zooming in.
- Stop the WebGPU renderer from pausing while zooming with many texts, and use
  less memory for them. Text that is drawn again for a new zoom level is
  sent over several frames, and replaces the previous one once it is complete.
  While zooming fast, text is drawn coarser until the zoom slows down.
- Stop text from jumping by up to a pixel in the WebGPU renderer when it is
  drawn again for a new zoom level.
- Draw small text smoothly in the WebGPU renderer when zooming out. Its letters
  turned jagged below about half their size.
