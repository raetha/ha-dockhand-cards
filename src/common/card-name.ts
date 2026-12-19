import type { HaFormSchema } from './ha-form-types';
import type { EntityNameItem, HomeAssistant } from './ha-types';

/**
 * This repo's shared card-name field — every card's own Content section
 * uses this instead of a plain `{ name: 'title', selector: { text: {} } }`
 * field, and it always stores into a `name` config key.
 *
 * Named around what this actually *is* for this repo — a card's name/
 * title — not around "entity," even though the field it's built from is
 * called `entity_name` in HA's own selector API (`EntityNameItem`/
 * `EntityNameOptions` in ha-types.ts keep that name deliberately, since
 * they're direct re-declarations of HA's own wire type, not something
 * this repo gets to rename and still stay compatible). None of this
 * repo's cards are actually "about" one entity the way Tile's `entity:
 * media_player.x` is — they're about a device (an environment, a stack,
 * a container) or, for Schedules, a set of them. The `entity_id` this
 * module's functions take is only ever a *proxy* — some real entity that
 * happens to live on the relevant device, used purely so HA's own
 * Composed-mode picker has something to resolve Area/Device/Floor
 * context from (see getRepresentativeEntityId in device-utils.ts). It
 * doesn't mean this repo has started modeling cards as being about an
 * entity; it means HA's API for "let the person compose a name" happens
 * to be keyed on one, and borrowing that API as-is is simpler and more
 * correct than reinventing an equivalent that takes a device instead.
 *
 * Borrowed directly from HA's own Tile/Area/Heading card editors (all
 * three confirmed, directly against HA frontend source, to use the exact
 * same selector for their own Name field) rather than reinvented:
 * `selector: { entity_name: {} }` is a real, native ha-form selector
 * type. Composed/Custom mode switching, the drag-reorder chip picker,
 * Area/Device/Entity/Floor resolution — all of it is rendered by HA's own
 * already-loaded `<ha-form>`/`<ha-selector>` at runtime, the same way any
 * other selector type is. This repo supplies nothing but the schema entry
 * and a proxy entity_id; there is no component here to bundle, maintain,
 * or keep in sync with HA's own — it doesn't exist as code we own.
 *
 * The picker shows the config's `name`. For an unset value it shows the
 * selector's `default_name` or, without one, the proxy entity's own
 * default (its device and entity), which isn't this card's name at all;
 * Home Assistant's current frontend no longer reads `default_name`. So the editors hand the picker the card's real default
 * (showCardName) and write nothing back when it's left there or cleared
 * (dropDefaultName): a card named after its device shows `[{ type:
 * 'device' }]`; one whose default is composed from its environments and
 * type ("Nebula — Containers") shows an empty picker, since no item in it
 * would be part of that name.
 */
export function cardNameFieldSchema(entityId: string | undefined): HaFormSchema {
  return { name: 'name', selector: { entity_name: { entity_id: entityId } } };
}

type CardName = string | EntityNameItem | EntityNameItem[];

/** The editor's form data, with the card's default name in the picker when
 * none is set. */
export function showCardName<T extends { name?: CardName }>(config: T, defaultName?: CardName): T {
  return { ...config, name: config.name ?? defaultName ?? '' };
}

/** A changed config without a `name` that's empty or just the default, so
 * the YAML stays as it was until a name is really chosen. */
export function dropDefaultName<T extends { name?: CardName }>(config: T, defaultName?: CardName): T {
  const name = config.name;
  const empty = name === undefined || name === '' || (Array.isArray(name) && name.length === 0);
  if (!empty && (defaultName === undefined || JSON.stringify(name) !== JSON.stringify(defaultName))) return config;
  const rest = { ...config };
  delete rest.name;
  return rest;
}

/**
 * Computes the fallback name for a card that can represent one or many
 * environments (Stacks/Containers/Schedules/Updates) — consistent across
 * all four: the included environment's own name plus the card's own type
 * when exactly one environment is included ("Nebula — Stacks"), or just
 * the type name otherwise (zero, or two or more, environments —
 * "Stacks"). Computed once here and passed as resolveCardName's own
 * `fallback` argument, rather than each card appending "— Type" to
 * whatever resolveCardName returns in its own template, which would read
 * "Stacks — Stacks" when the fallback is already the type name and would
 * also change a person's own custom name. */
export function multiEnvCardNameFallback(envDevices: { name: string }[], cardType: string): string {
  return envDevices.length === 1 ? `${envDevices[0].name} — ${cardType}` : cardType;
}

/**
 * Render-time counterpart to cardNameFieldSchema — resolves whatever the
 * person configured (a plain string from old-style YAML or Custom mode, a
 * single EntityNameItem, or an ordered EntityNameItem[] from Composed
 * mode) into the actual display string for the card's own header.
 * Delegates entirely to `hass.formatEntityName()` (a real, public HA API
 * — verified against HA frontend's own types.ts) rather than re-deriving
 * Area/Device/Floor names from the entity/device/area registries
 * ourselves; HA already has this exact logic, correctly handling RTL text
 * direction and separator rules this repo has no reason to reimplement.
 *
 * `fallback` is a plain string each card computes (the single-device
 * cards' `device.name_by_user || device.name`, the Schedules card's
 * "Schedules"): an unset `name` returns it without calling
 * formatEntityName, so a card's default title has one code path. A plain
 * string (Custom mode, or YAML) is returned as it is, skipping a lookup
 * with no state object on every render.
 */
export function resolveCardName(
  hass: HomeAssistant,
  entityId: string | undefined,
  name: string | EntityNameItem | EntityNameItem[] | undefined,
  fallback: string
): string {
  if (!name) return fallback;
  // Custom text is the name as written, as formatEntityName() returns it.
  if (typeof name === 'string') return name;
  if (!entityId) return fallback;
  const stateObj = hass.states[entityId];
  if (!stateObj) return fallback;
  return hass.formatEntityName(stateObj, name) || fallback;
}
