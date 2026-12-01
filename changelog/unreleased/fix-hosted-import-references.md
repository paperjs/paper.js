### Fixed

- In hosted projects, `Project#importJSON()` and `Item#importJSON()` import references to the definitions of the host, as `['@pattern/Dots']`, as these definitions, where they stayed unresolved and failed later, e.g. in a current style with a pattern fill.
