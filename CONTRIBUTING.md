# Contributing to Collection Manager Lite

Thank you for helping. This guide covers how to set up, how to make a change, and the code documentation standard that keeps the code base readable for the next person. The standing rules in [CLAUDE.md](CLAUDE.md) apply to everyone, people and Claude alike; this page explains how to follow them day to day.

## Before you start

1. Read [ARCHITECTURE.md](ARCHITECTURE.md) for the map, then the [Architecture Decision Records](docs/adr/README.md) that touch your change.
2. Set up a machine with [docs/development.md](docs/development.md) (Node 22.12 or newer, PostgreSQL 16, `npm install` in `/app`).
3. If you are less than 95% sure what is wanted, ask the Team first (CLAUDE.md rule 7).

## Making a change

- **Branches:** commit straight to `main` for now (no pull requests). This may change as more people join.
- **Commit messages:** say what changed and why, in plain words. No em dashes, and no `Co-Authored-By`, `Claude-Session` or other attribution lines.
- **Credit:** when a plan, doc, help topic or comment records a decision, write "the Team" (for example "(the Team, 5 December 2026)"), never a person's name.
- **Help ships with the feature:** every user facing change updates its help topic in `app/collection-mgr/src/help/en`, its empty state text and its field hints in the same commit.
- **Schema changes** update [plans/data-model.md](plans/data-model.md) in the same commit. **Design changes** update [plans/design-plan-v1.0.md](plans/design-plan-v1.0.md).
- **Install, setup or bootstrap changes** update [docs/getting-started.md](docs/getting-started.md) (and [docs/install.md](docs/install.md) where it applies).
- **Defaults** go in the settings registry (`app/packages/db/src/settings.ts`) with a Settings page, never in code.
- **Deletes** are logical: change a status or an `active` flag. The app's database role cannot delete collection data.
- **Public output** reads only the `public_*` views.
- **Dependencies** must be compatible with AGPL-3.0-only (no proprietary or GPL-2.0-only code). Check the licence before adding one.
- **Spectrum:** say "inspired by Spectrum 5.1" and link to Collections Trust; never copy or reword Spectrum's text.

## Code style

- TypeScript everywhere, run directly by Node's type stripping for scripts. Import shared code with `#lib/...` and include the file extension.
- Svelte 5 with runes. UI components come from shadcn-svelte (`src/lib/components/ui`); tables use `DataTable`.
- Tabs for indentation, single quotes, and the formatting of the file you are in.
- Keep routes thin. Put rules in a module under `src/lib/server` and throw that module's `...RuleError` with a message written for the person using the app.
- UI text, help and docs use plain, friendly words and metric units. No em dashes anywhere.

## Code documentation

Write for a developer who is new to the project and has only the code in front of them. Five habits, two of them checked by `npm run lint`:

### 1. A module header on every TypeScript module (checked)

Every `.ts` file in the staff app, the db package, the website library and the scripts opens with a block comment that gives:

- **Purpose:** what the module is for, in one or two sentences.
- **Logic:** the main steps or rules, as a short list when there are several.
- **Links:** the matching ADR, plan section, data model table or help topic, when there is one.

```ts
/**
 * Loans in and out (Spectrum: Loans in, Loans out), simplified.
 *
 * One loan covers any number of objects. Statuses, with no approval step:
 *   requested > agreed > active (Out or In) > returned > closed
 * Mark as out moves each object to the system On loan location and remembers
 * where it was; Mark as returned puts it back. Nothing is ever deleted.
 */
```

Route files (`+page.server.ts`, `+server.ts`) say what the page or endpoint is for and list its actions. Svelte components do not need a header, but a component with non obvious behaviour should have a short comment at the top of its script.

### 2. TSDoc on every exported function and class (checked)

Outside the route files, every exported function, arrow function and class has a `/** ... */` comment. One sentence saying what it does is usually enough, because TypeScript already shows the types. Add more when it helps:

- `@param name` when a parameter's meaning is not clear from its name and type.
- `@returns` when the return value has a special case (for example "null when not found").
- `@throws` when it throws something the caller should catch, such as a `...RuleError`.

```ts
/**
 * Move a loan to a new status, moving its objects and recording the change history.
 * @throws LoanRuleError when the step is not allowed from the current status.
 */
export async function changeStatus(loanId: number, to: LoanStatus, input: StatusInput, userId: string) {
```

Do not write types in braces (`{string}`); TypeScript holds them. Editors show these comments on hover.

### 3. Comment why, not what

Comment non obvious decisions, security checks, workarounds and anything a reader might "fix" by mistake. Do not narrate code that reads clearly. Credit decisions to the Team with a date, and cite the security review finding where one applies (for example "security review M3").

Mark a known shortcut or debt with `TODO(debt):` and say what the better version would be, so debt can be found with one search:

```ts
// TODO(debt): one shared limiter backed by PostgreSQL would survive restarts (docs/SECURITY-REVIEW.md, Technical debt 3).
```

### 4. Architecture Decision Records for big choices

A change that adds, replaces or reverses an architectural choice (a new service, storage approach, sign in method, public data path and so on) adds an ADR in [docs/adr](docs/adr/README.md) in the same commit. Copy the template, number it, and mark any record it replaces as Superseded.

### 5. Keep the maps current

- A new folder under `/app` gets a short README.
- A new server module gets a row in [the server module index](app/collection-mgr/src/lib/server/README.md).
- A change to how the parts fit together updates [ARCHITECTURE.md](ARCHITECTURE.md).

## Checks before you commit

Run these from `/app`; CI runs them all on every push to `main`:

```
npm run lint              # module headers and TSDoc
npm run check             # type check
npm test                  # unit tests
npm run check:help -w collection-mgr   # help topics and screenshots
npm run build             # runs the help check, then builds
```

Never skip, disable or delete a test to make a check pass. If a check fails for a reason outside your change, say so in the commit message.

## Licence

By contributing you agree that your work is released under the project's licence, [AGPL-3.0-only](LICENSE), © 2026 The Collection Mgr - Lite Team.
