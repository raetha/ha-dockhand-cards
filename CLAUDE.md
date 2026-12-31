# Notes for Claude sessions

Dockhand Cards: Lovelace cards (Lit 3, TypeScript 6 strict, Rollup 5, vitest) for the [ha-dockhand](https://github.com/raetha/ha-dockhand) Home Assistant integration, installed through HACS as a Dashboard (plugin) repository. Real users install it, so changes to config keys or behavior need care. The canonical guide is `docs/development.md`; how the cards work and why is `docs/architecture.md`; the release checklist is `docs/quality.md`; ideas already evaluated and set aside are in `docs/backlog.md`. Read the guide, and the relevant part of the architecture doc, before changing anything. This file is the short version.

## How we work

- **Branches** (`docs/development.md` → "Branches and releases"): never push to `main`; it gets one squash-merged pull request per release, which the owner merges. Claude runs `dev`: small, safe changes go straight to it, anything else through a `try/<topic>` branch and pull request that Claude squash-merges once CI is green. `dev` must stay releasable, so after every push to it check that its CI run went green (`gh api "repos/raetha/ha-dockhand-cards/actions/runs?branch=dev&per_page=3"`) and fix a red one first; a change that needs the owner's decision waits on its `try/` branch. No zip packages.
- Every change adds a line under `## [Unreleased]` in `CHANGELOG.md`, written for people installing the cards (`docs/development.md` → "Changelog"; non-user-facing changes under `### Internal`). A change from someone else's pull request credits them in its line (`thanks to @login`). Released sections are frozen.
- **`dev` holds the expected next version:** with the first change after a release, set `package.json` (`npm version X.Y.Z --no-git-tag-version`) to what that change calls for under the semver policy, and raise it when a later change calls for more; say what and why in a line. Never date the changelog or open the release pull request unless the owner asks: that pull request (`dev` → `main`) dates the section; CI then tags, publishes the release, and resets `dev`.
- Each push to `dev` that changes what ships publishes a test build (`<version>-dev.<n>` pre-release, numbered by test builds of that version; docs, tests and CI alone don't) that the owner installs through the Marketplace's pre-release option to test on a real dashboard.
- The cards and ha-dockhand are tightly coupled: when fixing a card problem, consider whether the integration should change too, and fix the same bug everywhere it occurs.
- Push back when a requested change looks like a lot of complexity for little gain, or out of step with the project's goals; the owner sometimes explores an idea to see whether it makes sense.

## Validate

- `npm ci` once, then `npm run verify` (typecheck, lint, tests, build, audit of shipped dependencies): what CI runs. Batch related edits and verify once; prose-only changes need no test run.
- After markup, color or style changes, `scripts/screenshot-harness/a11y.py` (axe-core, content clipped by rounded corners, names crowded by pills; both themes) and `extremes.py` (narrow cards, large text, keyboard).
- For geometry or layout claims, measure (DOM sizes, path data) rather than trusting a look at a screenshot; when the owner reports something different from what a screenshot seemed to show, believe the report and re-check numerically.

## Hard-won facts (details in docs/architecture.md)

- Cards never call Dockhand's API: they only read `hass.states`, `hass.entities` and `hass.devices`. Entities resolve by `platform: "dockhand"` + `translation_key`, scoped to a device; devices are found by identifier patterns that must match ha-dockhand's `helpers.py` exactly (`<entry_id>_env_<id>`, `<entry_id>_container_<env_id>_<name>`, `<entry_id>_stack_<env_id>_<name>`), anchored at the start, since a name can look like any of them.
- `translation_key` is a cross-repo contract (`src/common/const.ts`): renaming one in ha-dockhand breaks the cards silently; adding one is free.
- Every Dockhand instance numbers its first environment `1`, so a bare env_id never identifies an environment: device lookups must also require the same config entry (`sameConfigEntry` in `src/common/device-utils.ts`, §19). Name an *instance* with `getInstanceName()` (§20).
- A contributed translation's existing strings are never machine-retranslated; only new or substantially reworded ones are (`docs/development.md` → "Translations" records contributions).
- "Would show more with X enabled" hints belong in the visual editor, not the live card, except when a core sensor or device is missing entirely (`.card-message`).
- Colors: HA's theme colors unchanged, Dockhand's meaning mapped onto them, every color a CSS custom property listed in `docs/styling.md` (`docs/development.md` → "Accessibility and colors").
- Don't bump `typescript` to 7.x until typescript-eslint supports it (typescript-eslint#10940); Dependabot ignores it until then.
- `@lit-labs/rollup-plugin-minify-html-literals` 0.2.0's peer range stops at Rollup 4, so `package.json`'s `overrides` points its `rollup` at ours (`$rollup`); it builds the same bundle on Rollup 5. Drop that override once a release of it allows Rollup 5. The `overrides` for `css-what`/`css-select` (its svgo's, past css-what's advisories) go when their dependents allow the fixed versions. Its minifier, `html-minifier-next`, is deprecated and unpatched, so an override installs its continuation `html-minifier` (5.6.4+ fixes its advisories) under the old name (`docs/development.md` → "Dependencies").
- Sessions can't read Actions settings, secrets, or code scanning and secret scanning alerts through the proxy: ask the owner. Dependabot's alerts may be readable (`gh api "repos/raetha/ha-dockhand-cards/dependabot/alerts?state=open"`); they follow `main`, so one fixed on `dev` stays open until `main` has the fix. A "full review" follows the checklist at the top of `docs/audits.md`.
- HACS not showing the cards' icon in its store panel is an upstream HACS bug (hacs/integration#5171, #5223): nothing to fix here. The Marketplace (HA 2026.11+) is HACS built in, same catalog and `hacs.json`; HA 2026.10 and older still need HACS installed.
