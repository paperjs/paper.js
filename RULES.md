# Paper.js Style Guide

Prettier with [Penere](https://github.com/ditojs/prettier-plugin-penere), ESLint and TypeScript check what they can. This covers the rest.

## Principles

1. **Everything has its owner:** matrix math in `values/matrix.ts`, the parsing of colors next to `Color`.
2. **Derive, don't repeat:** a formula used twice moves to its owner (`getCurveControlBounds()`); one piece of state lives in one field.
3. **The new replaces the old** in the same change.
4. **Code reads like its meaning:** `evaluate(v, t, 'tangent')`, not `evaluate(v, t, 1)`.
5. **Paper.js's own words:** a curve's `time` isn't its `offset`; `point`, `handleIn`, `location`, `bounds`, `values`.
6. **Same thing, same shape:** sibling methods take the same arguments.
7. **Fail loudly at the boundary, trust inside:** `Point.from()` throws; an item always has its `_project`.
8. **Less machinery:** fewer parts, places and names. Keep lines and bundle size low, without clever density.
9. **Objects are open:** `item._parent`, `path._segments`.
10. **Fix inside the design,** with the smallest diff.

## Code

- Match the surrounding code: its idioms, names and comment voice.
- TypeScript with erasable syntax only (no `enum`, use string unions). No `any` where a precise type exists, `!` only where the flow guarantees it.
- `const`, `for…of`, `at(-1)`, `??=`, `||=`, destructuring, one `const { min, max } = Math` per module, its names in alphabetical order except `min` right before `max`.
- Layers: the foundation (`constants`, `util`, `core`, `basic`, `values`) and, on it, `boolean`, `offset` and `smoothing` import their modules directly, from their own layer and below. Everything else imports through `src/internal.ts`, in load order.
- Classes register with `registerClasses()` in a static block. Constructor forms are overloads. Fields that subclasses override with accessors are `declare`d.
- Functions do the whole job. Helpers for one function are closures inside it; shared ones are `function`s at the bottom of the module. No one-line wrappers, no flag arguments, no hidden `_param`s.
- Search for an existing helper before writing one: `isClose()`, `clamp()`, `at(-1)`.
- Wrap short work in a positive condition; a single-line guard `return` is fine. Positive case first in `if`/`else`; ternaries for values; `&&`/`||` by precedence; `forEach` only with a named function; `?.` only where a value can be missing.
- New errors start with "Invalid", "Unknown", "Unsupported" or "Unable to", values in quotes.
- Hot paths create no needless objects; refactors there stay bit-identical and as fast.
- Line breaks are deliberate, as Penere keeps them: one line where it fits, else break right after the opener. Multi-line conditions go in parentheses, with the operators at the line ends.

## Internal Members: `#` and `_`

- `#name` is for state and helpers that only the class itself uses.
- `_name` is for internals that other classes, modules or subclasses reach, such as `item._parent` or `path._segments`. They are not documented, but not hidden either.
- Items and their subclasses use `_name` throughout, also for what only the class itself uses: hosted projects create items without running their constructors, so private fields and methods don't exist on them.

## Naming

- Full words (`location`, `result`, `context`), except loop indices and the variables of a formula.
- `is*`, `has*`, `should*` for predicates; plain adjectives for options (`closed`, `insert`).
- Functions start with a verb, factories too (`createPathItem()`). Collections by content and key (`itemsByKey`).
- camelCase constants; UPPER_CASE only for shared numerical ones (`EPSILON`).

## Comments

- Say why, briefly; never restate the code. No narration ("now", "simply") or history.
- API docs (JSDoc, with `@param`, `@option`, `@values`, `@return`, `@example {@paperscript}`) and the headers of internal functions start with what the function does: "Returns the …", "Adds the …". Properties are nouns.
- Comments inside code are imperative, or use "we". A colon ends one that introduces the next line.
- American English: `color`, `neighbor`, `optimize`.

## Changes

- Behavior changes go in `changelog/unreleased/<branch>.md`, never `CHANGELOG.md`.
- Every fix gets a test, through the public API, that fails without it.
- One commit per pull request, based on `main`. Branches start with `fix/`, `feature/`, `refactor/`, `chore/`, `update/`, `deps/` or `release/`.
- Commit subjects: imperative, capitalized, no period, at most 70 characters, with an area where it helps (`Boolean:`, `SVG Import:`, `Path:`, …). The body is optional and short, never hard-wrapped; issues go there (`Closes #2008`).
