### Fixed

- Keep bevel joins, and miter joins beyond the limit, at corners where the pen
  of a path starts to change. They were drawn round.
- End the stroke straight across where the pen of a closed path changes abruptly
  at its start. The wider pen bulged out on both sides.
