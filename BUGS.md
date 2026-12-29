# Bugs

| Date | Symptom | Correct behavior | Test that proves it | Commit |
| --- | --- | --- | --- | --- |
| 2026-12-29 | `bun run test` fails in `apps/desktop/src/lib/changelog.test.ts` because `expectedReleases` lists only versions 0.2.0 through 0.2.2 while bundled `changelog.json` also contains the published 0.2.3 entry. | The bundled changelog test matches the current published history after every release. | `src/lib/changelog.test.ts` cases `contains the three published releases newest first` and `parses the bundled history`. | Open |
