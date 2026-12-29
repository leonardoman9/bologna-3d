## Cosa cambia

...

## Release plan

- [ ] Se questa PR chiude una voce di `piani/release/*.json`, la voce è aggiornata con `node tools/release-plan.mjs done <id> --changelog "..."` e `ROADMAP.md` è rigenerato.
- [ ] Se una voce slitta, è stata spostata con `node tools/release-plan.mjs move <id> <versione>` (non cancellata).
- [ ] `node tools/changelog.mjs --check <base> <head> develop` e `node tools/release-plan.mjs --check <base> <head> develop` passano.
