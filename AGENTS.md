# Repository conventions

Apply these rules to all future changes in Progressive Training.

## File names

- Use descriptive, stable names without application release numbers, e.g. `exercise-catalog.js`, `catalog-migration.test.cjs` and `verification.yml`.
- Use lowercase kebab-case for source, test and workflow files; conventional documentation files such as README.md and AGENTS.md are exceptions.
- Modify existing modules instead of creating versioned copies. Remove obsolete copies after checking references.
- Use only the stable LocalStorage key `progressive-training`; do not reintroduce legacy storage-key fallbacks. Preserve JSON import compatibility independently. Keep schema versions in the data, release versions in Git tags or release metadata, and cache-busting versions in resource query strings when needed.
- Never commit personal training data or JSON backups.

## Commit messages

Use Conventional Commits: `type(scope): concise description` (scope optional). Write clear English descriptions, in imperative mood. Do not use generic messages or release numbers as the sole description.

- `feat`: new functionality
- `fix`: bug fixes (do not use a separate bug type)
- `refactor`: internal restructuring without behavioral changes
- `perf`: performance improvements
- `docs`: documentation
- `test`: tests
- `style`: formatting-only changes
- `ci`: CI/workflows
- `build`: build/dependency changes
- `chore`: maintenance

Examples: `feat(catalog): add exercise search`, `fix(dialog): prevent background scrolling`, `test(storage): cover data schema migration`.

Use focused commits, preserve existing Git history, and avoid force-pushing main. Before merging functional changes, run `node --test tests/*.test.cjs` and the browser smoke test where applicable. Keep user data backward-compatible.

## Project layout

Keep `index.html` in the repository root. Put styles in `assets/css/`, business logic in `assets/js/domain/`, DOM and dialog code in `assets/js/ui/`, and application entry point and persistence in `assets/js/`. Keep tests in `tests/`. Preserve relative asset paths and script loading order; update all test and documentation references when moving files. Do not introduce a build step merely to reorganize files.

## Alpine UI

Prefer the simplest reliable implementation for each feature. Keep working Vanilla JavaScript views (including settings, recommendations, plan overview and print rendering) unless a concrete benefit justifies changing them. Keep existing tested Alpine components for complex interactive views; do not migrate code solely for framework consistency. Use the pinned, locally vendored Alpine CSP distribution in `assets/js/vendor/` when Alpine is useful. Do not add a framework or build step without a demonstrated need. Place component state and methods in `assets/js/components/` and use declarative markup in `index.html`. Keep business logic in `domain/` and persist only plain data through the existing storage layer. Do not mix imperative rendering with Alpine within the same component, do not introduce inline script or `unsafe-eval`, and do not load dependencies from a CDN. Keep the existing native dialog manager and server-free build/deployment. Vendor updates require the official pinned package, license, checksum and browser tests.

## Documentation for every change

- Treat FEATURES.md as the canonical German user handbook and business-rule catalog. Update it in the same pull request as any user-visible change. Document what the user can do, where to find it, defaults, why a rule applies, conditions, exceptions and what happens to existing data. Remove obsolete instructions. Add a short entry to the change history.
- Give each new rule a permanent BR-NNN identifier. Never renumber or reuse retired IDs. Use FAQ-NN for recurring questions and LOG-NN for history. Include a decision table for branching rules, a worked example with synthetic values for calculations, and regression tests for changed behavior. Keep the implementation and test map in README.md current.
- Use the Markdown subset documented in README.md. Run `node scripts/sync-handbook.cjs` after editing FEATURES.md. Commit the regenerated index.html together with the source. Never edit the generated block by hand. Keep the app usable offline without server-side builds.
- Run `node --test tests/*.test.cjs` and the browser smoke test for UI changes. In the PR, list affected rule IDs, checks performed and any limitations. For internal-only changes, explain why the handbook stays unchanged. Never merge without the user's approval.
