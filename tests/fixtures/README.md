# Test files for the run analysis

All runs here are made up. Never add a real GPX file.

- `synthetic/`: GPX files.
- `reference/`: the results that the analysis must give for them, plus small cases in
  `cases.json` with their results in `cases.expected.json`.
- `reference/generate.mjs` wrote part of the GPX files and `cases.json`, with fixed seeds.

The results come from the C# analysis that the TypeScript one replaced (intent-009), so
they cannot be generated again. `src/web/src/lib/reference.test.ts` compares with them:
counts, places, missing values, the start time, the name and the error must be equal; other
numbers may differ by 0.1.

If the analysis changes on purpose, update the affected results by hand or from the new
output, and explain the difference in the pull request.
