### Fixed

- TypeScript: Type the `on()` and `off()` of classes, such as
  `Path.on('draw', handler)`, with the events that their classes handle and
  the class itself as the result, instead of any string and `Emitter`.
- TypeScript: Leave the internal `Item.NO_INSERT` and `events` of classes out
  of the declarations.
