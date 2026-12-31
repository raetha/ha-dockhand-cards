import type { HomeAssistant } from './ha-types';
import { resolveEnvironmentEntities } from './entity-resolver';
import { numericState } from './format';

/** The environment's Pending updates sensor (ha-dockhand 2.0+): every
 * container whose update entity is on, system containers included, which is
 * what decides whether the Updates card has anything to show. Not
 * Installable updates, which leaves system containers out: the card's rows
 * show their updates too, so it would hide itself while one is pending.
 * One stable entity per environment, so it's safe to bake into a saved
 * `visibility:` config, unlike the per-container update entities, which
 * come and go as containers are recreated. */
export function getPendingUpdatesEntityId(hass: HomeAssistant, deviceId: string): string | undefined {
  return resolveEnvironmentEntities(hass, deviceId, ['pendingUpdates']).found.pendingUpdates?.entityId;
}

function pendingCount(hass: HomeAssistant, entityId: string | undefined): number | undefined {
  return entityId ? numericState(hass.states[entityId]?.state) : undefined;
}

export function hasPendingUpdates(hass: HomeAssistant, deviceId: string): boolean {
  const pending = pendingCount(hass, getPendingUpdatesEntityId(hass, deviceId));
  // Unresolved: don't hide on missing data.
  return pending === undefined ? true : pending > 0;
}

/** Sums the Pending updates sensors of the given environments, the same ones
 * `buildUpdatesVisibilityCondition()` reads, for the Updates card's header
 * count: one source for both "how many" and "whether to show". An
 * environment without a usable sensor adds 0. */
export function getTotalPendingUpdates(hass: HomeAssistant, deviceIds: string[]): number {
  return deviceIds.reduce((sum, deviceId) => sum + (pendingCount(hass, getPendingUpdatesEntityId(hass, deviceId)) ?? 0), 0);
}

/** Home Assistant's own card visibility condition for the Updates card: one
 * numeric_state per environment, any of them (`or`). It's saved in the
 * dashboard's YAML, so it reads each environment's one Pending updates
 * sensor rather than the update entities, which come and go as containers
 * are recreated (docs/architecture.md §9). Undefined when no environment
 * has that sensor. */
export function buildUpdatesVisibilityCondition(
  hass: HomeAssistant,
  deviceIds: string[]
): Record<string, unknown>[] | undefined {
  const conditions = deviceIds
    .map((deviceId) => getPendingUpdatesEntityId(hass, deviceId))
    .filter((entityId): entityId is string => Boolean(entityId))
    .map((entityId) => ({
      condition: 'numeric_state',
      entity: entityId,
      above: 0
    }));

  if (conditions.length === 0) return undefined;
  if (conditions.length === 1) return conditions;
  return [{ condition: 'or', conditions }];
}

/** A condition this card's editor wrote: "above 0" on a Pending updates
 * sensor, one that's gone (its environment removed, or renamed) included,
 * or on the attribute releases before 2.0 read. */
function isUpdatesCondition(hass: HomeAssistant, condition: unknown): boolean {
  if (typeof condition !== 'object' || condition === null) return false;
  const c = condition as Record<string, unknown>;
  if (c.condition === 'or') return Array.isArray(c.conditions) && c.conditions.length > 0 && c.conditions.every((inner) => isUpdatesCondition(hass, inner));
  if (c.condition !== 'numeric_state' || c.above !== 0 || c.below !== undefined || typeof c.entity !== 'string') return false;
  if (c.attribute !== undefined) return c.attribute === 'pending_updates' || c.attribute === 'pending_updates_total';
  return !hass.states[c.entity] || hass.entities?.[c.entity]?.translation_key === 'pending_updates';
}

/** The card's `visibility:` with this editor's condition in it, or without
 * it when `deviceIds` is undefined. Conditions the user added on the card's
 * Visibility tab stay. Undefined when none are left. */
export function updateVisibility(hass: HomeAssistant, visibility: unknown, deviceIds: string[] | undefined): Record<string, unknown>[] | undefined {
  const own = Array.isArray(visibility) ? (visibility as Record<string, unknown>[]).filter((c) => !isUpdatesCondition(hass, c)) : [];
  const conditions = [...own, ...((deviceIds && buildUpdatesVisibilityCondition(hass, deviceIds)) ?? [])];
  return conditions.length ? conditions : undefined;
}
