### Fixed

- Preserve keyboard focus on the clicked view across subsequent `pointerleave`
  events, and update focus cleanly when removing a view.
- Preserve previously held keys in `Meta` release tracking across macOS `Meta`
  key-repeat events without duplicating `keyup` on window blur.
- Return the expected sign and quadrant in `Matrix#decompose()` when `a` and `b`
  are zero, and clamp the `acos` input domain to `[-1, 1]`.
- Keep `Tween` property snapshots independent from live objects mutated in
  place before the tween updates.
- Skip comment tokens when rewriting PaperScript binary operators and avoid
  shadowing top-level `let`, `const`, and `class` declarations with wrapper
  parameters.
