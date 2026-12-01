# Mutation report

at: 2026-11-01T08:00:00Z
caught: 5
escaped: 1
not-injected: 0
gate: node --test

## Escaped

- add-made-constant (lib.js) - add untested

## Not injected (anchor not found exactly once; fix the defect entry)

none

## Caught

- clamp-upper-inverted <- node --test (exit 1)
