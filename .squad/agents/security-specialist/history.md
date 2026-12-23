# Security-Specialist — History

## Core Context

- **Role:** Security Specialist
- **Joined:** 2026-12-23

## Learnings

<!-- Append new learnings below -->

- 2026-12-23: Took over the Draf app tests (mobile/tests, A56 checklist) after Lead's rejection. The native mock (tests/support/native.ts) now models failing GPS requests, a stopping session and session options. Every test was checked by breaking the source on a scratch copy; mutants that survive are either equivalent or a missing test.

- 2026-12-23 (correction to the entry above): not every test was checked by breaking the source; 31 deliberate breaks were tried. Only "recover keeps the row across segments" survives, and it cannot change behaviour, because the first usable fix of a segment always clears the row.
