import { compareText } from './compare';
import { DOCKHAND_DOMAIN } from './const';
import { getInstanceLabel } from './format';
import type { DeviceRegistryEntry, HomeAssistant } from './ha-types';
import { entitiesOnDevice } from './registry-index';

// ha-dockhand's device identifiers (its helpers.py, `_device_id_*`):
//   {entry_id}_env_{env_id}                 an environment
//   {entry_id}_env_{env_id}_Schedules       one of its groups (also _Containers, _Stacks, ...)
//   {entry_id}_container_{env_id}_{name}    a container
//   {entry_id}_stack_{env_id}_{name}        a stack
//   {entry_id}_schedule_{id}_{type}         a schedule
//   {entry_id}_schedules_hub                the group of the global schedules
// Before ha-dockhand 1.9.0 they had no `{entry_id}_` in front; both are
// accepted, since the two may not be updated together.
//
// Every pattern is anchored at the start, with at most the entry id (which
// has no underscores) before the type: the rest is a name the user chose,
// and a container called `my_env_1` or `x_stack_2_y` is still a container.
const ENV_ID = /^(?:[^_]+_)?env_(\d+)$/;
const ENV_SCHEDULES_ID = /^(?:[^_]+_)?env_(\d+)_Schedules$/;
const CONTAINER_ID = /^(?:[^_]+_)?container_(\d+)_(.+)$/;
const STACK_ID = /^(?:[^_]+_)?stack_(\d+)_(.+)$/;
const SCHEDULE_ID = /^(?:[^_]+_)?schedule_/;
const SCHEDULES_HUB_ID = /^(?:[^_]+_)?schedules_hub$/;

/** The match of a device's Dockhand identifier against one of the patterns
 * above, or null when it isn't that kind of device. */
function matchIdentifier(device: DeviceRegistryEntry, pattern: RegExp): RegExpExecArray | null {
  for (const [domain, id] of device.identifiers ?? []) {
    if (domain !== DOCKHAND_DOMAIN) continue;
    const match = pattern.exec(id);
    if (match) return match;
  }
  return null;
}

/** The environment number in a match's first group. */
function envIdOf(match: RegExpExecArray | null): number | null {
  return match ? Number(match[1]) : null;
}

export interface EnvironmentDeviceOption {
  deviceId: string;
  name: string;
}

export function getEnvironmentDevices(hass: HomeAssistant): EnvironmentDeviceOption[] {
  const devices = Object.values(hass.devices ?? {});
  const matches: EnvironmentDeviceOption[] = [];

  for (const device of devices) {
    if (isEnvironmentDevice(device)) {
      matches.push({
        deviceId: device.id,
        name: device.name_by_user || device.name || device.id
      });
    }
  }

  return matches.sort((a, b) => compareText(a.name, b.name));
}

/**
 * What to call the Dockhand a device belongs to, for things tied to a
 * Dockhand rather than an environment (global schedules, the dashboard's
 * instance picker): its instance device's name (identifier
 * `<entry_id>_instance`), which is the user's own if they renamed the
 * device, else the integration entry's title once they've renamed that
 * (ha-dockhand 2.2+), else "Dockhand (host)". Without that device (an
 * older ha-dockhand), the host of the device's `configuration_url`.
 */
export function getInstanceName(hass: HomeAssistant, device: DeviceRegistryEntry): string | null {
  const entry = device.config_entry_id;
  const instance = entry ? getInstanceDevice(hass, entry) : undefined;
  return instance?.name_by_user || instance?.name || getInstanceLabel(device.configuration_url);
}

/** A config entry's Dockhand device (identifier `<entry_id>_instance`),
 * which an older ha-dockhand doesn't have. */
export function getInstanceDevice(hass: HomeAssistant, entryId: string): DeviceRegistryEntry | undefined {
  return Object.values(hass.devices ?? {}).find((d) => d.identifiers.some(([domain, id]) => domain === DOCKHAND_DOMAIN && id === `${entryId}_instance`));
}

export function isEnvironmentDevice(device: DeviceRegistryEntry): boolean {
  return matchIdentifier(device, ENV_ID) !== null;
}

/** An environment device's env_id. */
export function getEnvId(device: DeviceRegistryEntry): number | null {
  return envIdOf(matchIdentifier(device, ENV_ID));
}

/** True when `device` was created by the same config entry as
 * `envDevice` — i.e. the same physical Dockhand instance. Every Dockhand
 * instance numbers its own first environment `1`, so the numeric env_id
 * alone is never enough to scope a lookup to "this environment": two
 * separate instances' `env_1` need to stay distinct even though they
 * share a number. `config_entry_id` is HA's own record of which config
 * entry created a device, set whatever the identifier format (so it also
 * covers pre-1.9.0 identifiers without an entry_id), and the source of
 * truth for "same instance" rather than parsing identifiers. */
function sameConfigEntry(device: DeviceRegistryEntry, envDevice: DeviceRegistryEntry): boolean {
  return device.config_entry_id != null && device.config_entry_id === envDevice.config_entry_id;
}

/** An environment's container devices. Takes the environment's own device
 * rather than its number, so the match can also require `sameConfigEntry`. */
export function getContainerDevicesForEnvironment(hass: HomeAssistant, envDevice: DeviceRegistryEntry): DeviceRegistryEntry[] {
  return devicesForEnvironment(hass, envDevice, CONTAINER_ID);
}

export function isContainerDevice(device: DeviceRegistryEntry): boolean {
  return matchIdentifier(device, CONTAINER_ID) !== null;
}

/** A stack device. Its `model` is already "Internal Stack", "Git Stack" or
 * "Untracked Stack", so a stack's type needs no entity lookup. */
export function isStackDevice(device: DeviceRegistryEntry): boolean {
  return matchIdentifier(device, STACK_ID) !== null;
}

export function getAllStackDevices(hass: HomeAssistant): DeviceRegistryEntry[] {
  return Object.values(hass.devices ?? {}).filter(isStackDevice);
}

export function getAllContainerDevices(hass: HomeAssistant): DeviceRegistryEntry[] {
  return Object.values(hass.devices ?? {}).filter(isContainerDevice);
}

/** An environment's stack devices. */
export function getStackDevicesForEnvironment(hass: HomeAssistant, envDevice: DeviceRegistryEntry): DeviceRegistryEntry[] {
  return devicesForEnvironment(hass, envDevice, STACK_ID);
}

function devicesForEnvironment(hass: HomeAssistant, envDevice: DeviceRegistryEntry, pattern: RegExp): DeviceRegistryEntry[] {
  const envId = getEnvId(envDevice);
  if (envId === null) return [];
  return Object.values(hass.devices ?? {}).filter((device) => sameConfigEntry(device, envDevice) && envIdOf(matchIdentifier(device, pattern)) === envId);
}

/** Reverse of getContainerDevicesForEnvironment — which env does this container device belong to. */
export function getEnvIdForContainerDevice(device: DeviceRegistryEntry): number | null {
  return envIdOf(matchIdentifier(device, CONTAINER_ID));
}

/** A stack device's stack name, from its identifier. */
export function getStackName(device: DeviceRegistryEntry): string | null {
  return matchIdentifier(device, STACK_ID)?.[2] ?? null;
}

/** A container device's container name, from its identifier. */
export function getContainerName(device: DeviceRegistryEntry): string | null {
  return matchIdentifier(device, CONTAINER_ID)?.[2] ?? null;
}

const SCHEDULE_NAME_SEPARATOR = ' – Schedules – ';

/** A schedule's own name: ha-dockhand names its device "{environment or
 * Dockhand} – Schedules – {name}", and the device's own name (not one the
 * user gave it) keeps that form. */
export function getScheduleName(device: DeviceRegistryEntry): string | null {
  const name = device.name ?? '';
  const at = name.indexOf(SCHEDULE_NAME_SEPARATOR);
  return at >= 0 ? name.slice(at + SCHEDULE_NAME_SEPARATOR.length) : null;
}

/** The stack a container device belongs to (its parent device in
 * ha-dockhand), or null when it runs on its own. */
export function getStackNameForContainerDevice(hass: HomeAssistant, device: DeviceRegistryEntry): string | null {
  const parent = device.via_device_id ? hass.devices?.[device.via_device_id] : undefined;
  return parent && isStackDevice(parent) ? getStackName(parent) : null;
}

/** Reverse of getStackDevicesForEnvironment — which env does this stack device belong to. */
export function getEnvIdForStackDevice(device: DeviceRegistryEntry): number | null {
  return envIdOf(matchIdentifier(device, STACK_ID));
}

/** Looks up an environment's own device from any child (container/stack/
 * schedule) device's env_id — reverse of getContainerDevicesForEnvironment
 * / getStackDevicesForEnvironment. `referenceDevice` (the child device the
 * env_id was read from) is required so the match can also confirm
 * `sameConfigEntry`: env_id alone would otherwise happily resolve to a
 * same-numbered environment belonging to a completely different Dockhand
 * instance (see sameConfigEntry's comment). */
export function getEnvDeviceForEnvId(hass: HomeAssistant, envId: number, referenceDevice: DeviceRegistryEntry): DeviceRegistryEntry | null {
  for (const device of Object.values(hass.devices ?? {})) {
    if (!isEnvironmentDevice(device) || getEnvId(device) !== envId) continue;
    if (sameConfigEntry(device, referenceDevice)) return device;
  }
  return null;
}

/** A Stack or Container card's name when none is set: "{environment} –
 * {name}". The device's own name, "{environment} – Stacks – {name}", says
 * "Stacks" or "Containers", which the card's icon already shows. A name
 * given to the device in Home Assistant wins. */
export function defaultCardName(hass: HomeAssistant, device: DeviceRegistryEntry): string | null {
  if (device.name_by_user) return device.name_by_user;
  const stack = isStackDevice(device);
  const own = stack ? getStackName(device) : getContainerName(device);
  if (!own) return device.name ?? null;
  const envId = stack ? getEnvIdForStackDevice(device) : getEnvIdForContainerDevice(device);
  const env = envId === null ? null : getEnvDeviceForEnvId(hass, envId, device);
  const envName = env?.name_by_user || env?.name;
  return envName ? `${envName} – ${own}` : own;
}

/** Convenience wrapper over getEnvDeviceForEnvId for callers that only
 * need the device_id (e.g. building a card config), not the full device. */
export function getEnvDeviceIdForEnvId(hass: HomeAssistant, envId: number, referenceDevice: DeviceRegistryEntry): string | null {
  return getEnvDeviceForEnvId(hass, envId, referenceDevice)?.id ?? null;
}

/** A schedule device. Its identifier has no env_id, since a schedule can be
 * global (environmentId: null in Dockhand's /api/schedules: system cleanup,
 * a backup destination's maintenance). Its parent device says which it is:
 * the environment's `env_{env_id}_Schedules` group, or the `schedules_hub`. */
export function isScheduleDevice(device: DeviceRegistryEntry): boolean {
  return matchIdentifier(device, SCHEDULE_ID) !== null;
}

export function getAllScheduleDevices(hass: HomeAssistant): DeviceRegistryEntry[] {
  return Object.values(hass.devices ?? {}).filter(isScheduleDevice);
}

/** The hub devices of the global schedules: one for each Dockhand that has
 * schedules on and at least one global schedule. */
export function getScheduleHubDevices(hass: HomeAssistant): DeviceRegistryEntry[] {
  return Object.values(hass.devices ?? {}).filter((device) => matchIdentifier(device, SCHEDULES_HUB_ID) !== null);
}

/** An environment's own Schedules group device — only present when that
 * environment has at least one env-scoped schedule. */
export function getScheduleGroupDeviceForEnvironment(hass: HomeAssistant, envDevice: DeviceRegistryEntry): DeviceRegistryEntry | null {
  return devicesForEnvironment(hass, envDevice, ENV_SCHEDULES_ID)[0] ?? null;
}

/** Every schedule device belonging to one environment, resolved via
 * via_device_id against that environment's own Schedules group — not by
 * parsing the schedule device's own identifier, which carries no env_id. */
export function getScheduleDevicesForEnvironment(hass: HomeAssistant, envDevice: DeviceRegistryEntry): DeviceRegistryEntry[] {
  const group = getScheduleGroupDeviceForEnvironment(hass, envDevice);
  if (!group) return [];
  return getAllScheduleDevices(hass).filter((d) => d.via_device_id === group.id);
}

/** Every genuinely global schedule device (environmentId: null on
 * Dockhand's own data) — parented to any configured instance's own
 * schedules_hub rather than any environment's group. Collects across
 * every hub (every Dockhand instance that has one), not just one. */
export function getGlobalScheduleDevices(hass: HomeAssistant): DeviceRegistryEntry[] {
  const hubIds = new Set(getScheduleHubDevices(hass).map((d) => d.id));
  if (hubIds.size === 0) return [];
  return getAllScheduleDevices(hass).filter((d) => d.via_device_id !== null && hubIds.has(d.via_device_id));
}

/** Reverse of getScheduleDevicesForEnvironment — which env does this
 * schedule device belong to, or null if it's genuinely global (parented
 * to schedules_hub, not any environment's group). Needs `hass` to resolve
 * via_device_id, unlike getEnvIdForContainerDevice/getEnvIdForStackDevice
 * — a schedule device's own identifier carries no env_id. */
export function getEnvIdForScheduleDevice(hass: HomeAssistant, device: DeviceRegistryEntry): number | null {
  const parent = device.via_device_id ? hass.devices?.[device.via_device_id] : undefined;
  return parent ? envIdOf(matchIdentifier(parent, ENV_SCHEDULES_ID)) : null;
}

/** Any one entity registered to this device, for the Name field's
 * entity_name selector to resolve Composed-mode Area/Device/Floor values
 * against. Picks the lowest entity_id for determinism (stable across polls,
 * not "whichever happened to register first"). Returns undefined if the
 * device has no entities yet. */
export function getRepresentativeEntityId(hass: HomeAssistant, deviceId: string): string | undefined {
  const candidates = entitiesOnDevice(hass, deviceId)
    .map((e) => e.entity_id)
    .sort();
  return candidates[0];
}
