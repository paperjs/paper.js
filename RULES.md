# Paper.js Style Guide

Coming _soon_.

## Internal Members: `#` and `_`

- `#name` is for state and helpers that only the class itself uses.
- `_name` is for internals that other classes, modules or subclasses reach, such as `item._parent` or `path._segments`. They are not documented, but not hidden either.
- Items and their subclasses use `_name` throughout, also for what only the class itself uses: hosted projects create items without running their constructors, so private fields and methods don't exist on them.
