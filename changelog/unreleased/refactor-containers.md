### Changed

- The active layer stays active when it moves into another layer or group. When
  it is removed, or an item around it is, the next layer beside it becomes
  active, else the previous one, else the layer around it.
- Compound paths only take paths, compound paths and segment arrays as children.

### Fixed

- Fix `Item#replaceWith()` losing the items that replace the active layer.
- Fix new items not being inserted after removing or moving an active layer that
  is inside another layer.
- Fix `Project#onChange` not reporting added layers.
- Fix `Item#index` and `Item#reduce()` on top-level layers.
- Fix `Item#importJson()` failing with the JSON of a project.
- Fix items created with a `parent` that can't have children having no project.
- Fix `Item#addChild()` on text items, which hid the added item inside the text.
