# Architecture reference

How the cards work now and why. Read the section for an area before changing it. History lives in `CHANGELOG.md` and git; if this file and the code disagree, the code is right and this file needs fixing. Section numbers are referenced from code and other docs, so keep them stable.

## 1. Entity resolution

Entities resolve by **`translation_key`**, scoped to a device (`resolveEnvironmentEntities`/ `resolveContainerEntities`/`resolveStackEntities` in `entity-resolver.ts`, thin wrappers around `resolveEntities<K>()`), never by parsing `unique_id`, which is ha-dockhand's implementation detail. `translation_key` is the contract: renaming one in ha-dockhand breaks the cards.

**Disabled entities aren't in `hass.entities`.** It's Home Assistant's display registry (`config/entity_registry/list_for_display`), which skips disabled entries, so a card sees a disabled sensor exactly as one that doesn't exist (`not_found`). Editors, which only admins open, load the full registry once (`config/entity_registry/list`, `disabled-entities.ts`, trusted for 30 seconds) so `resolveEntities()` can report those as `disabled` and the editor can name the sensors to turn on. Live cards never make that call; since every supported ha-dockhand has the sensors the cards read, a card that's missing one says it needs turning on.

**Lookups go through indexes.** Home Assistant hands a card a new `hass` whenever any state anywhere changes, so anything a render does over the whole registry runs many times a second. A device's entities come from `entitiesOnDevice()` (`registry-index.ts`), indexed once per `hass.entities` object: Home Assistant replaces that object when the registry changes, so tests that change the registry assign a new one too. Controllers that measure layout (`RowFitController`, `PairGridController`) skip a render that changed nothing in the card's DOM (`DomChanges`), since measuring forces a layout of every row.

A few ha-dockhand entities have **no `translation_key`**: those whose name is the device's name (a container's or stack's running switch, a container's `update` entity). `findPrimaryEntityByDomain()` finds them by domain + device, matching only entities of that domain *without* a `translation_key`, since a device can carry other same-domain entities that have one (a container's `container_auto_update` switch beside its running switch). ha-dockhand guarantees one untranslated entity per domain per device for these. Don't use it for anything that has a `translation_key`.

**Values come from entity states, names from devices.** ha-dockhand 2.0 makes every count and size that changes its own sensor, as Home Assistant's guidance asks, so the cards read states, not attributes: the Environment card's container, stack, update, memory, disk and today's-event counts, the Vulnerability card's severities and scanned images, a stack's update count and running containers. Several are disabled by default in ha-dockhand; the editors name the ones a card would use (`availability_hint`). Attributes the cards still read describe a state (recent events, top containers, an image, tags, a schedule's type). A container's or stack's name comes from its device identifier (`getContainerName()`, `getStackName()`), a schedule's from its device name (`getScheduleName()`), an environment's from its device.

## 2. Editors are `<ha-form>` schemas

Every editor builds its fields as a schema for HA's own `<ha-form>`: one `_valueChanged` handler, labels and helpers through `computeLabel`/`computeHelper` backed by this repo's `t()`. Minimal schema types live in `common/ha-form-types.ts`, extended only as shapes are needed and checked against HA's source.

Native schema features in use:

- **`type: 'expandable'`** (`ha-form-expandable.ts`): a collapsible section with `icon`, `title`, `expanded` and `flatten` (children write onto the parent's data). Every card's Content section uses it. It doesn't forward `warning` to its nested form, so a field with a warning stays in the outer schema (the Environment card's `mode`; `docs/editor-design.md` rule 2).
- **`type: 'grid'`** (`ha-form-grid.ts`): `repeat(auto-fit, minmax(column_min_width ?? 200px, 1fr))`, so toggles sit side by side. Same `warning` limitation.
- **`selector: { entity_name: {} }`**: HA's Name field (Composed or Custom), as in the Tile, Area and Heading editors. `common/card-name.ts` supplies the entity to compose from and the fallback (`docs/editor-design.md` rule 3).
- **`type: 'multi_select'`**: checkboxes from a `Record<string, string>`, saved as `string[]` in the order they were ticked. Card code only checks membership, so the order doesn't matter.
- **`.warning`/`computeWarning`**: an `<ha-alert>` at a field. The Container, Stack and Environment editors use it to flag a missing or disabled entity where it matters.

Not schema fields, and hand-built:

- **The environment order/exclude section** of every multi-environment card (`renderEnvironmentOrderSection()`, `common/environment-scope-editor.ts`): drag-reordering and eye toggles have no `ha-form` model. Its optional `onEdit` hook gives the Overview editor its per-environment "pencil" button without a second copy of the rows.
- **The Updates card's `visibility:` condition**: derived from several fields after `ha-form` returns the merged data (`_applyValueChange()`), beside any conditions the user added on the card's Visibility tab.

Rules:

- **Set `mode: 'dropdown'` on every `select` selector.** Without it HA picks `list` for fewer than six options and `dropdown` otherwise (`ha-selector-select.ts`), so the look flips as option counts change.
- **Every schema field needs a `computeLabel` case**, or the raw field name shows as its label. A `multi_select`'s option labels come from its `options` map, separately from the field label. The interaction tests (`src/interactions.dom.test.ts`) compute every field's label and helper.
- **A field that depends on another field's value uses `visible:`** (HA 2026.8+, `conditions.ts`), as HA's own editors do: `custom_sections` shows only in `mode: 'custom'`. A hidden field keeps its value. Fields that depend on the editor rather than the data (hidden when embedded in the Overview, §3) are left out of the schema in code, since a condition only sees form data.
- **A field that only filters another field's options can simply be saved** if saving it is harmless (§5).

## 3. Embedding a card's editor in another editor

The Overview editor mounts the real `dockhand-*-card-editor` elements (environment, vulnerability, stacks, containers, schedules, updates) for its per-environment overrides and its section defaults (§4), and the dashboard settings do the same for every card, the Stack and Container cards included (§22), listening to their `config-changed`, so a field added to any of them works there too.

What that needs:

- **`cardIsEmbedded` and `hideTitle`** (both default `false`). `cardIsEmbedded` hides the environment/device picker and anything environment-scoping (on the Stack and Container editors, also the name); `hideTitle` hides the name, which makes no sense shared across environments. The list editors also take **`scopeFixed`**, which hides only their Environments section: for a card that still spans environments, but whose environments its host decides (the dashboard's overview). Decide per field what to hide, and check the rendered result when adding these to an editor.
- **Mount with `ref()`**, since `setConfig()` is a method a template can't bind: set `.hass`, then the flags, then call `setConfig()`, so the first render already hides what it should. The per-environment view is wrapped in `keyed()` on the device id, so switching environments mounts fresh editors. Later `hass` updates are passed to every mounted embedded editor by the Overview editor's `hass` setter.
- **`ev.stopPropagation()` first in every handler for an embedded editor's `config-changed`.** Otherwise the embedded editor's own event (its own card type, perhaps an empty `device_id`) reaches HA's card dialog, which previews it instead of the Overview. When testing these handlers, a listener on the Overview element can catch both events; read the editor's resulting config rather than whichever event arrived last.
- **Take everything the embedded editor emits except `type`/`device_id`** rather than picking fields, so a new field is saved without changes here. Override types follow the same idea: `Omit<DockhandXCardConfig, 'type' | 'device_id'>`, also omitting `environments_order`/ `exclude_device_ids` for Stacks and Containers (the Overview decides the environment). Schedules' and Updates' override types are declared by hand, since their configs carry scoping fields (`scope`, `visibility`) a plain `Omit` wouldn't exclude.

## 4. Overview: config naming and section defaults

The Overview renders environment, vulnerability, stacks, containers, updates and schedules cards for each environment. Each generated card's config comes from, in priority order: the environment's override (§3), the section's default, then the card's own default.

**Naming:** a setting of one environment's card is singular and section-prefixed, matching the card's own field (`environment_mode`, `stacks_visible_badges`); a key about the section or list as a whole is plural (`show_environments`, `environments_overrides`, `environments_order`).

**Section defaults** use the real editors too (§3, with both flags set). Field names map mechanically: `${prefix}_${field}`, where the prefix is the section name except `environments` → `environment` (`SECTION_PREFIX`). `sectionSettings()` (`types.ts`) reads them for the card and the editor alike: the section's prefixed defaults, then the environment's override; the card adds the keys a column decides itself (`type`, the environment scope, Schedules' `include_global: false`). Nothing here changes when a card gains a field. The scan is safe only because the plural `environments_overrides`/`environments_order` can't match the singular `environment_` prefix: **no new top-level key may start with a section prefix.** The embedded Updates editor never writes a `visibility:` condition (it can't reach a card inside the Overview's shadow DOM, §9); the Overview applies `hide_when_no_updates` itself.

**An embedded editor shows what applies and saves only what differs.** `ha-form` emits its whole data, the defaults its editor filled in included, so saving that as an environment's override would pin every field to the card's defaults and hide the section's. The Overview editor mounts each editor with `CARD_DEFAULTS`, then `sectionSettings()`, and `fieldsToSave()` keeps the emitted fields that differ from what applies without them: from the card's defaults for a section, from the section's settings for an environment. A field an editor leaves out at its default (`filters`, `show_filtered_count`) is still saved where the section says otherwise. `CARD_DEFAULTS` must match what the editors show for an unset field; `overview.dom.test.ts` re-emits every editor's form unchanged and expects nothing saved.

**Don't pass `undefined` for a field the target card defaults with `{ default, ...config }`.** Spread copies `undefined` and overrides the default (`{ show_settings_link: true, ...{ show_settings_link: undefined } }` hides the link). Include a key only when it has a value: `...(x !== undefined ? { x } : {})`. Fields read with `??` at use are unaffected.

## 5. `environment_device_id`: saving a filter field

The Container and Stack editors' environment picker filters the container or stack picker, and is saved as `environment_device_id`, cascading like the Tile card's entity-dependent schema. When it's missing (older configs) or names a device that's gone, the editor derives the environment from the chosen device's identifiers. A saved value can go stale in ways in-memory state can't, so it's checked against `hass.devices` before use.

## 6. The Dockhand link: off, or unavailable

Each card's Dockhand link (`.header-icon`, §11) has three states: `show_settings_link` on with a URL that parses → a clickable icon; on but no usable URL → `mdi:link-off` with `.header-icon.link-unavailable` (additive) and a tooltip saying what's wrong; off → nothing. The icon and tooltip are shared constants (`SETTINGS_LINK_UNAVAILABLE_*`, `common/format.ts`). Every card with a link validates it the same way. `getDockhandBaseUrl()` returns only the origin and is for validation: navigate to the full `configuration_url`, which deep-links (Environment, Container, Stack).

## 7. HA frontend components: check the source

- `ha-select` has `.helper` and `ha-input` has `hint`; `ha-formfield`/`ha-switch` have nothing similar, so a hint beside a switch, or a section intro, uses the `.hint` class (`editor-styles.ts`).
- `ha-expansion-panel` has `secondary` (a description line, unused so far) and `no-collapse` (permanently open; set on the environment section in card editors, `docs/editor-design.md` rule 4).
- **Two kinds of expansion panel:** Content sections are the native `expandable` schema type. Hand-built panels (environment order, the Overview's Sections and per-environment wrapper) use `<ha-icon slot="leading-icon">` + `<h3 slot="header">`, as HA's own hand-built Features panels do, and rely on the slotted-header reset (`margin: 0; font-size: inherit; font-weight: inherit`) that HA's `configElementStyle` has and `sortableRowStyles` repeats. The icon is a slotted sibling of the `h3`, not inside it.
- No HA chip component suits a static label (`ha-assist-chip`, `ha-filter-chip`, `ha-input-chip` all imply interaction), so the Overview's "Overrides from default" badge is a plain span.
- When an HA component seems broken, check whether its API changed before working around it: `ha-select` now takes `.options` and fires `selected` with `detail.value` instead of slotted list items.
- `getConfigForm()` can't drive these editors: its callbacks see only the static schema, not live `hass` or config, so no cascading pickers or per-field warnings.

**Font sizes use HA's tokens** (`--ha-font-size-*`, `typography.globals.ts`), which scale with the user's text-size setting through `--ha-font-size-scale`; `em` values off the fixed 14px root don't. Section headings stay at body size and use weight, as HA's panel headers do.

**Switch or checkbox:** an independent on/off setting is `selector: { boolean: {} }` (a switch, what HA's own config screens use); picking several from one set is `multi_select` (checkboxes), like the Environment card's custom sections.

## 8. CSS: container queries and custom properties

The Environment card's full mode responds to the card's own width with a container query, so it also works inside the Overview's columns.

- An element can't query a container context it establishes itself: `container-type` and the `@container` rule go on different elements. Getting it wrong fails silently.
- A selector like `.status-icons ha-icon` doesn't reach the `<ha-icon>` inside `<ha-state-icon>`'s shadow root. Set custom properties on a wrapper; they inherit through shadow boundaries.

## 9. HA constraints with no card-side hook

- **`preview` means dashboard edit mode**, set on every card in the view; the card picker never sets it and has no size cap. The only picker hook is `getStubConfig()`, which is why the Overview's stub shows environments only.
- **HA's `visibility:` hides a standalone card properly** (`hui-card.ts` sets `display: none` on the wrapper, edit mode included). The Updates editor writes one `numeric_state` condition per environment, OR'd, when `hide_when_no_updates` is on, and removes it when off; `updateVisibility()` (`common/updates-visibility.ts`) recognizes its own condition, earlier releases' included, and leaves the user's.
- **Neither reaches a card nested in another card's template.** The Overview checks `hasPendingUpdates()` itself and leaves the Updates card out of its column.

**Hiding and counting read one sensor per environment:** ha-dockhand's Pending updates sensor (`pending_updates`), not each container's update entity. A `visibility:` condition is saved in YAML, so it has to reference something stable; per-container entities churn as containers are recreated, and an environment can have dozens. ha-dockhand counts updates by kind, each its own sensor: Installable (eligible for bulk update, no system containers), System container, Newer version tags, and Pending, every update entity that's on. The cards want Pending, since their rows show system containers. The Updates card's header count reads the same sensors (`getTotalPendingUpdates()`); its rows and its "everything up to date" state come from the rows themselves, so if the two ever disagree a mismatch shows instead of rows hiding. A disagreement means ha-dockhand's counts and its update entities have drifted: fix it there.

## 10. CSS design tokens

Spacing and font sizes use HA's `--ha-space-*`/`--ha-font-size-*` (`core.globals.ts`, `typography.globals.ts`) wherever a value is on HA's scale:

```
--ha-space-1: 4px   --ha-space-2: 8px   --ha-space-3: 12px  --ha-space-4: 16px
--ha-space-6: 24px  --ha-space-9: 36px  --ha-space-12: 48px
--ha-font-size-xs: 10px  -s: 12px  -m: 14px (base)  -l: 16px  -xl: 20px  -2xl: 24px
```

They're set on `<html>` and inherit into shadow DOM. Always write a px fallback (`var(--ha-space-2, 8px)`), never `em` (nested `em` sizes multiply). The screenshot harness defines the real values (`scripts/screenshot-harness/index.html`) so tests use the token path. A round number isn't necessarily a token: match HA's actual rule (`ha-form-expandable`'s content padding is a literal `12px`).

## 11. Shared classes

Everything shared lives in `common/shared-styles.ts`; cards use it rather than local copies. §18 lists every class.

**Rows:**

- **`.row`**: the default data row — flex, centered, `space-between`, `8px` gap.
- **`.row-left`** / **`.row-right`**: the grouped left part (icon, name, pills) and trailing part of a row.
- **`.row-actions`**: a list row's controls (`controls` in `visible_badges`), its last column (§13): the same number of 16px slots on every row of a card, the most any row needs and at least two (`rowControlSlots()`, set as `--row-control-slots` on the card; `.row-control-slot` fills an unused one; a row without controls gets an empty column). Buttons follow Dockhand's own list order: a stack's deploy, start or resume, restart, pause, stop (`controlButtons()` in `device-controls.ts`, shared with the Stack and Container card headers), so the buttons line up within the column.
- **`.header-left`** / **`.header-right`**: a card header's groups, separate from the row classes because their gaps differ. `.header-icon` is a 32×32 box around a 24px icon (4px invisible padding each side), so `.header-right` has `gap: 0` (4 + 4 = 8px between visible icons) and `.header-left` keeps `8px` with `.header-left .header-icon { margin: 0 -4px }`. The Stack card's `.header-right .label-pill { margin-right: 4px }` does the same where a pill meets an icon. Spacing is measured between visible glyphs.
- **`.row-icon`**: a small non-shrinking icon with optional text — a row's leading state icon, or one of the trailing badges in `.row-right`.
- **`.hero-row`**: a card's most prominent value, centered, `12px` padding.
- **`.stacked-pair`**: a line plus secondary content `2px` apart, owning its outer spacing as one unit (a stacked header; a metric label over its bar).

**Spacing:** `.body`, `.section`, `.list` and `.grid-2` have no `gap`. Every direct child gets 4px top and bottom padding (`.body > *:not(.section):not(.grid-2):not(.divider):not(.hero-row), .section > *, .list > *, .grid-2 > *`), so adjacent rows are 8px apart. `.section` and `.grid-2` are excluded as `.body` children because they pass padding to their own children (8px otherwise); `.divider` and `.hero-row` because they set their own, and the more specific context rule would override it. Padding, not margin: margin on a flex child adds to the parent's spacing.

**Dividers belong to the caller, not a section.** `joinWithDividers()` (`common/section-join.ts`) puts a `.divider` between sections that rendered, never first, last or doubled, whatever is hidden or empty; `mergeSections()` groups sections that sit together with no divider (a metrics section and its grid) and still collapses to `nothing` when all are empty. This matters wherever any section can come first (the Environment card's custom mode).

**Lists:** `.list` is `display: contents`; `.list.aligned` (`renderAlignedList()`, §13) is the list cards' grid.

**Color:** `.status-banner` (one prominent message per card) and the icon tiers take `.ok`/`.warn`/`.error`/`.accent`(/`.neutral`), reading HA's `--success-color`/`--warning-color`/ `--error-color` and `--dockhand-accent-color`. A state with its own vocabulary maps to these in a local table (`HEALTH_STATUS_CLASS` in the Container card) rather than adding a modifier. Neither a banner nor a colored icon signals "clickable"; real actions are header icons with `.filled` (§17).

**Names:** short generic class names collide across cards, and a lower-specificity rule that sets a property beats inheritance from a more specific parent. Use specific names (`.item-name`) and grep before reusing a short one.

**Using HA's own elements:** Home Assistant documents none of them as public API ([Custom cards and more](https://contributors.home-assistant.io/frontend/custom-ui/)), with `ha-card` the exception in practice. Cards use only `ha-card`, `ha-icon` and `ha-state-icon` (why `ha-icon` stays: `docs/backlog.md`); editors use more, and only those guaranteed loaded in a dashboard. `ha-form`, `ha-selector`, `ha-expansion-panel`, `ha-icon`, `ha-icon-button`, `ha-alert`, `ha-input` and `ha-sortable` are (the dashboard root imports `ha-icon-button`; `ha-form` imports `ha-alert`, `ha-input` and, through `ha-selector`, `ha-sortable`). `ha-assist-chip` and `ha-automation-row-event-chip` aren't, so their look is matched in plain CSS. `ha-relative-time` loads only through the entities card, so `formatRelativeTime()` (`common/format.ts`) is used instead. Cards render no `ha-button`; editors may. The question for any HA element: is it part of the always-loaded dashboard shell?

## 12. Text color

`--primary-text-color` is set once on `ha-card` and everything inherits it, so an unstyled element can't end up a different color from its neighbors. `--secondary-text-color` is only for what's meant to be quieter: `.card-subheader`, `.filtered-note`, neutral and off states. Explicit colors stay where they're the point: `.label-pill` (its own background), color-modifier sets (`.row-icon.neutral`, `.sync-status.pending`), and hover/unavailable states of `.header-icon`. Themes and card_mod work through the custom properties either way.

## 13. Spacing and lists

The rhythm is 8px between rows and sections, built from padding (§11) and measured with `getBoundingClientRect()`, not by eye. Everything under the header, header included, is inside `.body`. Rows that need more space (`.hero-row`) add their own padding.

List cards line their row details up in columns (`common/aligned-list.ts`, `.list.aligned`): one grid for the whole list, groups included, with `minmax(var(--dockhand-name-min, 0px), 1fr)` for the name side and an `auto` column per detail shown that some row has (`shownColumns()`), so a column is as wide as its widest value and a hidden or absent detail takes no space. Rows are `display: grid; grid-template-columns: subgrid` and keep a `.cell` in every column, empty when they have nothing for it; group headers and dividers span every column. Cells are left-aligned so a column's icons line up (`.cell.end` right-aligns one: the Containers card's two update icons, so a row with one lines up with the rest's last, and the Updates card's versions). The name, type, environment and tags stay on the name side (`.row-left`, which loses `.row`'s `margin-right: auto` there, since that shrink-wraps a grid item). The cost: a row with nothing for a detail keeps an empty cell, and every row gives up each column's widest value, so on a narrow card RowFitController folds tags sooner. On a narrow card RowFitController folds the tags, then drops the name's other pills (`.no-labels`), then gives the name track a minimum (`--dockhand-name-min` on the card: each row's lead plus 6em of its name, or all of a shorter one) and, if the columns don't fit beside it, makes the list scroll sideways with `.row-actions` sticky at its right edge (`.overflowing`, only then, since a scrolling box clips). Single-value lists (resource sections, recent events, the Vulnerability card's own grid) keep `.row-right`. A newer version tag is an icon on the Containers card, its tag in the tooltip, so its column stays two icons wide; on the Updates card it's a pill before the version text, which keeps only its icon when the version would be cut (`.compact-version`).

## 14. CSS and rendering facts

- SVG elements default to `transform-origin: 0 0`; set it before rotating.
- Templated children inside `<svg>` need Lit's `svg` tag; the outer `<svg>` can stay in `html`.
- Specificity beats source order: `.row-icon.warn` beats a one-class rule wherever it's defined.
- A flex item's `min-width` defaults to `auto`; use `min-width: 0` (and `overflow-wrap` where needed) for content that should truncate or wrap.

## 15. Icon sizes

| Context | Size |
|---|---|
| Section titles, `.stats-row .stat`, `.status-banner`, `.row-icon`, `.row` | 16px |
| `.card-badge`, `.header-icon`'s icon, the hero word's icon | HA's default (24px) |
| `.header-icon`'s box | 32×32px; doesn't change the header-to-divider spacing, which comes from `.body` padding and the divider's margin |

An element holding an icon needs `line-height: 1`, or it takes the parent's text line height and grows taller than a sibling with the same icon.

## 16. Donut chart (Environment disk usage)

Wedges and rounded corners come from `d3-shape`'s `arc()`, the one dependency besides Lit and `custom-card-helpers` (events, number formatting, types). Its `padAngle` makes angular gaps, narrower toward the center, as Dockhand's chart has. The cards' gaps are a constant width instead: each boundary is a straight "eraser" line in the card's background color along the segment edge (which passes through the center), drawn over the wedges.

## 17. Shared helpers

- **`multiEnvCardNameFallback`** (`common/card-name.ts`): the default name for a card covering several environments ("Nebula — Stacks" for one environment, "Stacks" otherwise).
- **`resolveEffectiveGroupBy`** (`common/environment-scope.ts`): whether a list card groups by environment; grouping by environment becomes none when only one is included.
- **`renderIcon`** (`common/icon.ts`): every small icon, clickable or static — header icons, the Dockhand link, row badges, `.card-badge`, `.stat`. `baseClass` picks the tier (`header-icon`/`row-icon`/`card-badge`/`stat`). `.filled` (appended to `baseClass`) gives a header icon a visible background and room for text, for the Updates card's Update all and Check for updates; `busy: true` swaps the icon for a CSS `.spinner` (not `ha-spinner`, which may not be loaded). `onClick` is required unless `disabled: true` (a known muted state, such as the unavailable Dockhand link; still swallows clicks) or `static: true` (never interactive; clicks pass through) — a discriminated union, so there's no clickable-looking icon without an action. Enter/Space activate it like a click. `renderSettingsLink` builds the Dockhand link on top.
- **`onKeydownActivate`** (`common/icon.ts`): the Enter/Space handler for clickable elements that aren't `renderIcon()` icons (a whole `.row`, a `.hero-row`).
- **`renderResourceMetrics` / `renderResourceIo`** (`common/resource-sections.ts`): CPU/memory bars and the network/disk grid, for the Container and Stack cards (each with its own `PairGridController`). A stack has no memory percentage (`STACK_RESOURCE_KEYS`), so its bar is usage over limit, as on Dockhand's Stacks page.
- **`newerVersionTag` / `isVersionTagOnly` / `versionTagTooltip`** (`common/version-tag.ts`): ha-dockhand's newer-version-tag attributes, for the Updates, Containers and Stack cards. The tooltip follows Dockhand's `VersionUpdateBadge.svelte`.
- **`updateStatus` / `updateKindIcon` / `renderUpdateKindIcon`** (`common/update-kind.ts`): what an update entity that's on means — `installable`, `tag` (newer tag only), `pinned` (moved digest on a digest-pinned image) or `held` (`update_held_hours`); the last three have nothing to install. Orange arrow, grey tag, orange pin, grey clock, as in Dockhand's containers list.
- **`renderTagPills` / `containerTags`** (`common/tag-pills.ts`): Dockhand tags as colored pills, plus the count pill `RowFitController` swaps in; the pill group shrinks before the name does. `containerTags()` adds a container's stack's tags after its own, read from the stack's Status sensor through the container device's parent, so ha-dockhand stores each only once: outlined when only the stack has one, filled and outlined when both do. `stackTags()` outlines a stack's own tags on the Stacks and Stack cards too, so an outline means a stack's tag everywhere. The container Tags filter uses it too.
- **`PairGridController`** (`common/pair-grid.ts`): stacks every `.grid-2` pair at once when the widest item won't fit in half the width, measured from content.
- **`RowFitController`** (`common/row-fit.ts`): on a list row whose name would be cut, tags that don't fit fold into one count pill (`.compact-tags`), or are left out when even that doesn't fit (`.no-tags`); then the name's environment, type and instance pills (`.name-label`) when the name would show less than 6em (`.no-labels`). A name counts as cut by its fractional widths (a range around its text against its box): the browser draws an ellipsis for any overflow, which whole-pixel `scrollWidth`/`clientWidth` can miss. For an aligned list it then sets the name track's minimum, drops an Updates row's tag pill text when its version would be cut (`.compact-version`) and makes the list scroll sideways if it still doesn't fit (`.overflowing`); §13. In the header, a button's text (`.button-text`, the Updates card's Update all) gives way to its icon when the card's name would show less than 6em (`.compact-action`). Measured with the classes off each time, so rows don't flip back and forth.

## 18. CSS classes

Every class in use. `docs/styling.md`'s card_mod section is the public subset.

### Shared (`common/shared-styles.ts`)

| Class | Purpose |
|---|---|
| `.body` | A card's content wrapper; children contribute their own padding (§11). |
| `.card-header`, `.header-left`, `.header-right` | The header row and its groups (§11 for their gaps). |
| `.card-badge` | The header's 28×28 tinted icon identifying the card; static, via `renderIcon()`. |
| `.truncate` | One-line ellipsis; sits on the text element itself. |
| `.card-subheader` | The header's secondary line (host, image tag). |
| `.header-icon` (+ `.link-unavailable`, `.filled`, inner `.spinner`) | Any header icon: update chip, toggle, Dockhand link, connection type. 32×32 box around a 24px icon. Color modifiers. |
| `.clickable` | Hover/focus treatment, always added to an identity class (`.row.clickable`). |
| `.section`, `.section-title`, `.section-title-value` | A labeled sub-section, its title, and a count pushed right. |
| `.group-header`, `.column-title` | A group label in list cards; the Overview's column title (one step larger than a card header). |
| `.divider` | A separator, placed by `joinWithDividers()`/`mergeSections()` (§11). |
| `.hero-row`, `.hero-word` | A card's most prominent value (12px padded row) and the value itself (also the Container card's health chip). |
| `.stacked-pair` | A line plus secondary content, 2px apart. |
| `.list` | List row container, `display: contents`. |
| `.row`, `.row-left`, `.row-right` | The default data row and its groups. A value that doesn't fit beside its `.row-icon` label goes on its own line. |
| `.row-target` | The keyboard and screen-reader button within a row or card that's clickable as a whole with the mouse, so the row's own buttons aren't nested in it. |
| `.list.aligned`, `.cell` | A list whose row details line up in columns, and a row's cell in one (§13). |
| `.row-actions`, `.row-control`, `.row-control-slot` | A list row's controls column, its buttons, and an unused slot. |
| `.item-name` | A row's name: `flex: 1`, truncating. |
| `.row-icon` | Small icon with optional text: a row's state icon or a trailing badge. Color modifiers. |
| `.label-row`, `.label-pill` | A wrapping row of pills (8px gap; one wider than the line cuts its text) and the pill (12px text, `line-height: 1`). |
| `.tag-pills`, `.tag-pill` (+ `.from-stack`, `.also-stack`), `.tag-summary` | A row's or header's Dockhand tags, shrinking before the name; outlined where a stack has them; the count that replaces them when they don't fit. |
| `.compact-tags`, `.no-tags`, `.no-labels`, `.name-label` | What `RowFitController` sets on a row, and the pills it can leave out (§17). |
| `.filtered-note` | Under a filtered list: how many rows filters hide. |
| `.status-banner` | One prominent colored message per card. |
| `.card-message` | A message replacing a card's content (missing entity, nothing to show, all clear); `.warn`/`.error`. |
| `.grid-2` (+ `.stacked`) | Two self-contained items side by side; `.stacked` from `PairGridController`. |
| `.fit-parts` | A value of pieces (`8.1%`, `· 41.5 MB`, `/ 512.0 MB`) that drops pieces from the end when narrow, via `renderFitParts()` (`common/fit-parts.ts`). |
| `.bar-track`, `.bar-fill` | A CPU/memory bar; `.bar-fill` takes `.ok`/`.warn`/`.error`. |
| `.stats-row`, `.stat` | Centered icon+count items spread evenly, wrapping when they don't fit; `.stat` colored per instance. |
| `.ok`, `.warn`, `.error`, `.accent`, `.neutral` | The shared color modifiers. |

### Card-specific

The Container, Containers, Schedules and Stacks cards have no local classes; `.chips` and its parts are in `common/chips.ts` (§24).

- **Environment** (`dockhand-environment-card/styles.ts`): the disk donut and legend (`.disk-chart-row`, `.disk-donut`, `.disk-dot`, `.disk-legend`); the CPU/memory sparklines and tooltip (`.sparkline`, `.sparkline-wrap`, `.chart-tooltip` with `-dot`/`-time`/`-value`, `.chart-value`); the full-mode layout (`.full-container`, `.full-layout`, `.full-left`, `.full-right`); the resource grid's breakdown (`.breakdown` with `.running`/`.partial`/ `.stopped`).
- **Stack** (`dockhand-stack-card/styles.ts`): `.sync-status` (`.synced`/`.syncing`/`.pending`/ `.error`) and `.sync-error-banner` (top-aligned for multi-line errors), and `.pill-state`, a container pill's state icon.
- **Updates** (`dockhand-updates-card/styles.ts`): `.update-row` with `.update-icon` (`.held`), `.version-text` (`.version-old`, `.version-arrow`, `.version-new`) and `.version-tag-pill`; `.compact-version` from `RowFitController`.
- **Vulnerability** (`dockhand-vulnerability-card/styles.ts`): `.severity-grid` (4-up) and `.severity-pill` (`.critical`/`.high`/`.medium`/`.low`); the rows' counts (`.severity-counts`, `.sev-count`).
- **Overview** (`dockhand-overview-card/styles.ts`): `.overview` (a grid of `repeat(auto-fill, minmax(320px, 1fr))`, or flex-wrap with `.no-align`), `.env-column`, and `.section-wrapper`. The Overview only composes other cards.

**Aligned columns (`align_columns`, default on):** each section in a column is wrapped in `.section-wrapper[data-section]`, rendered even when the section is empty. One animation frame after each update, `_equalizeColumnHeights()` clears the wrappers' `min-height`, groups columns into visual rows by their top (±4px), skips rows with a single column (so a lone column never gets dead space), and gives each section in a row the tallest height of that section in the row. A `ResizeObserver` on `.overview` reruns it when the width changes. CSS subgrid would be the natural tool, but Chrome's subgrid sizing widened the second column. With `align_columns: false`, `.no-align` switches to flex-wrap, no wrappers are rendered and the observer is removed.

## 19. Device lookups: a bare env_id is never enough

Container, stack and schedule devices are found by the env_id inside ha-dockhand's identifiers (`{entry_id}_container_{env_id}_{name}`, ha-dockhand's `helpers.py`). The patterns are anchored at the start (`device-utils.ts`): a name can hold anything Docker allows, `my_env_2` and `x_stack_3_y` included, so only what stands before the env_id says what a device is. Every Dockhand instance numbers its first environment `1`, so two instances both have an env 1, and a lookup by number alone mixes their devices (ha-dockhand-cards#1). **Every lookup also requires `sameConfigEntry()`**: the candidate has the reference device's `config_entry_id`. HA sets it on every device, whatever its identifier format. That's why `get*DevicesForEnvironment`, `getEnvDeviceForEnvId` and `getScheduleGroupDeviceForEnvironment` take the environment's device, not a number: don't simplify them to `envId: number`.

Schedules resolve through `via_device_id`, an HA-assigned unique id, which is better wherever a parent link exists; `sameConfigEntry` covers containers and stacks, which have none end to end.

## 20. Naming a Dockhand instance: the `configuration_url` host

To tell a person which instance something belongs to (the Schedules card's global schedules when several instances have them, the dashboard's instance picker), use `getInstanceName()` (`common/device-utils.ts`): the name of the entry's instance device (`<entry_id>_instance`), which the user controls (renaming the device, or the entry, whose title ha-dockhand 2.2+ names it after), falling back to `getInstanceLabel()` (`common/format.ts`), the host of the device's `configuration_url`, without one. Environment names and numbers can repeat across instances and an instance has no single environment to name it by; two entries share a host only if they point at the same server.

Two Dockhands can each have an environment of the same name, and the cards don't try to tell them apart: an environment's own address is unique but not readable, and a Dockhand's host says little more. The docs say to give environments distinct names instead (README, "Several Dockhand instances").

## 21. List card filters

The Stacks, Containers, Updates and Schedules cards take `filters:`, a map from filter to values: a list means "is one of", `{ not: [...] }` "is none of". Values within a filter are alternatives; every filter set applies (`applyFilters()`, `common/filters.ts`). Filtering happens after the environment scope and before grouping and sorting; a group left empty disappears.

- **Always show problems** (`always_show_problems`, Containers, Stacks and Schedules): a row the card's `isProblem()` picks out shows whatever the filters say (`applyFilters()`'s `alwaysShow`). Each editor's helper text says what counts, and must match `isProblem()`.
- **Card side** (`common/list-filters.ts` and each card's `FILTERS`): a function per filter giving a row's values, read from what ha-dockhand provides (entities, attributes, the device tree: a container's stack is its parent device). An empty list means the value isn't known, which fails "is" and passes "is not". Where having no value is worth choosing (no stack, no tags, no health check, never run), the row's value is `NONE` (`(none)`), which neither a Compose project name nor a Dockhand tag can be. Unknown filter keys are ignored, so a newer config still loads.
- **Editor side** (`common/filters-editor.ts`): one `<ha-form>` per editor, between Environments and Content, with a `grid` row per filter (a multi-select and an "is / is not" select shown via `visible:` once values are picked). The form uses flat `filter_<key>` fields mapped to and from `filters:`, keeping keys this editor doesn't show. Option labels reuse `stateLabel()`, so they match the cards and Home Assistant's own translated states.
- **On the card:** "Nothing matches" (Updates: "No updates match") rather than the card's empty state, and a `.filtered-note` line counting hidden rows unless `show_filtered_count: false`. The Updates card counts listed rows in its header when filtered. Its Update all calls `update.install` on the listed rows Home Assistant can install (`canInstall()`: the entity offers Install, which ha-dockhand withholds where Dockhand's own Update all skips a container), in one call; ha-dockhand's installer turns Installs that start together into one Dockhand job per environment. Filtered, it reads "Update listed"; with nothing installable it stays, disabled, with a tooltip saying why. *Hide when no updates* still reads the unfiltered aggregate (§9).
- **Schedules' Where filter** (`scope`) replaces `include_global`. The card still honours `include_global: false`, which the Overview sets for its columns; the standalone editor rewrites it as `scope: { not: [global] }` (`migrateIncludeGlobal()`), and doesn't offer Where when embedded.

## 22. The Dockhand dashboard (strategies)

`src/dockhand-strategy/strategy.ts` holds three Home Assistant strategies: code that writes a dashboard configuration each time the dashboard loads (frontend `get-strategy.ts`; developer docs "Custom strategies").

- **`ll-strategy-dashboard-dockhand`** (`custom:dockhand`), registered in `window.customStrategies` (`index.ts`), so it's offered under Add dashboard → Community dashboards. The overview view: one section per column of `overview_layout` (default Environments | Vulnerabilities, Updates | Schedules). Environments are Environment cards, with no headings since their tabs open their views; from three environments their column is a `column_span: 2` section with them two to a row and its other cards full width. Vulnerabilities is one card adding up the environments. `max_columns` is the columns used. Then, per environment, a tab for the environment, so moving between environments is one click, and two subviews for its Stacks and Containers pages (`back_path` to the environment's view; titled like the list cards, "Nebula — Stacks", since both share the back arrow). The overview and environment tabs have an icon for their kind (`mdi:view-dashboard`, `mdi:server`) and `show_icon_and_title`: a view's icon alone, Home Assistant's default when it has one, doesn't say which environment a tab is. (Before 2.0.0 the environments were subviews too, opened from the overview's headings above each Environment card with a back arrow to it: `subview: true` on them, and the headings, bring that back.) Each view only names its view strategy, so it's built when opened. With one environment (after exclusions) there's nothing to choose: its view is the first, with `alone` set so its Schedules card keeps the global schedules.
- **Version badges:** above the overview, a Home Assistant entity badge for each Dockhand the environments belong to, showing ha-dockhand's `dockhand_version` sensor on that Dockhand's own device (identifier `<entry_id>_instance`, `INSTANCE_TRANSLATION_KEYS`), named (`show_name`, the device's name as `getInstanceName()` gives it) only when there's more than one. Found from the registry alone (`versionBadges()`), so states never rebuild the dashboard. With a single environment there's no overview, so its page shows the badge first. The badge has no icon of its own: the sensor's is Dockhand's ship, `dockhand:logo`, an icon set ha-dockhand loads on every page, so a user's own icon for the sensor shows too.
- **`ll-strategy-view-dockhand-environment`**: one environment's cards, one section per column of `environment_layout` (default Environment | Vulnerabilities, Updates, Schedules | Stacks | Containers). List cards are solo'd with `exclude_device_ids` as the editors' solo action writes it; Vulnerabilities only where the environment has the vulnerabilities sensor. The Stacks and Containers lists get a heading above them that opens their page. Above them, Home Assistant view badges for the environment's host details (`DETAIL_KEYS`: host platform, uptime, Hawser agent version, Docker version), those the `environment_badges` setting lists (all when unset; the editor writes it only once one is unticked) that exist and are enabled. They're disabled by default in ha-dockhand, and no card shows them. Icon and value only, as Home Assistant's entity badges default to, so the badges need no strings of their own.
- **`ll-strategy-view-dockhand-devices`**: one environment's stacks or containers (`kind`), a Stack or Container card each, sorted by name, each in its own section. Its `shouldRegenerate()` follows that environment's stack or container devices.
- View strategies can't be picked in Home Assistant's UI, so they aren't in `customStrategies`.
- **Settings:** `config_entry_id` (one instance: every other instance's environments join the exclusions), `environments_order`, `exclude_device_ids`, `overview_layout`/`environment_layout` (lists of columns; `cleanLayout()` drops unknown or repeated cards and keeps four columns; a card in no column isn't shown), and `cards`: each card's settings by kind of page (`overview` and `environment` by card, `stack` and `container`), so every page of a kind shares them. `cardSettings()` puts them over `CARD_DEFAULTS` (the overview's Environment cards standard, its Schedules card with counts; the environment pages' Environment card full).
- **Editor** (`editor.ts`, editor bundle, from `getConfigElement()`): the instance picker, the environment list (`renderEnvironmentOrderSection`, collapsible here), a column board per page and a panel for the Stack and Container cards (all folded at first; the overview's left out while only one environment is shown) (`ha-sortable`s sharing a `group`, so cards drag between columns and to Hide (Hidden once it holds any); `item-added` places a card, `item-moved` reorders one), and a pencil on every card, which replaces the editor with that card's own editor (a static-html tag) and saves what it emits under `cards`, minus what the dashboard decides (device, environments). Cards about one environment, stack or container get `cardIsEmbedded` (no device or environment pickers, no name); the overview's list cards span environments, so they get `scopeFixed` instead, which only leaves out their Environments section.
- **Regenerating:** by default HA rebuilds a strategy whenever the entity, device, area or floor registry changes. The dashboard and environment views' `shouldRegenerate()` narrows that to the set of environments (and their names) and, for the dashboard, its version badges (`dashboardKey`, worked out once per pair of `hass.devices` and `hass.entities`, since Home Assistant asks on every state change): the cards already follow containers and stacks themselves. A settings change rebuilds it anyway. The environment view also rebuilds when its detail badges or its vulnerability scanning come or go (`environmentPageKey`), so turning one on shows without a reload.
- View paths come from the device id, not the name, since names repeat across instances.
- A section strategy and free layout: see `docs/backlog.md`.

## 23. Sorting text

Names and labels people read sort with `compareText()` (`common/compare.ts`), as Home Assistant's own lists do: in the language chosen in Home Assistant (which it puts on `<html lang>`, so no `hass` needs passing to a sort), case ignored. Never `localeCompare()` without a locale or a bare `.sort()` on names: those follow the browser's language, or put every capital first.

## 24. Chips: tap, hover and hold

`layout: chips` (`common/chips.ts`) keeps a row's three ways in: a tap opens the entity, as on a row; hovering shows the state and the chosen row details that read as text as the tooltip; and holding a chip (500 ms, as Home Assistant's hold action, cancelled by a 10 px move so scrolling never opens it) shows the item's own row under the group's chips, since a phone has no hover. The hold is our own pointer timer, not `contextmenu`, which iOS never fires; `contextmenu` (right-click, Android's long press) and the menu key or Shift+F10 open it too, so it's reachable without touch. A click that ends a hold is swallowed so it doesn't also open the entity. The panel renders the row through the card's own `_renderRow()`, with the configured row details, which the editor keeps for chips (with a helper saying what they do there) and the tooltip's text follows too; it's inline rather than floating, so `ha-card`'s rounded clipping and the dashboard's columns never cut it off. `ChipDetails` listens on `document` for Escape and presses outside only while a panel is open.

## 25. Links when Dockhand runs as a Home Assistant app

ha-dockhand sets every `configuration_url` to `homeassistant://app/<slug>` (plus the page's path) when Dockhand runs as a Home Assistant app that opens inside Home Assistant, since the address it reaches the app at is internal to Supervisor (ha-dockhand's architecture §13). `getDockhandBaseUrl()` keeps `homeassistant://app/<slug>` as the base (a `URL`'s origin is `"null"` for that scheme), `getInstanceLabel()` returns the slug, and `openDockhandLink()` opens it as a page of Home Assistant, `/app/<slug>`, in the same window, rather than a new tab. Home Assistant opens an app at its start whatever follows the slug, so the card's page path is dropped there: a link to schedules or a stack lands on Dockhand's dashboard.
