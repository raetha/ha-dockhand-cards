import { describe, it, expect } from 'vitest';
import { getEnvironmentDevices, isEnvironmentDevice, getEnvId, getContainerDevicesForEnvironment, getStackDevicesForEnvironment, getEnvIdForContainerDevice, getEnvIdForStackDevice, getEnvDeviceForEnvId, getEnvDeviceIdForEnvId, isScheduleDevice, getAllScheduleDevices, getScheduleHubDevices, getScheduleGroupDeviceForEnvironment, getScheduleDevicesForEnvironment, getGlobalScheduleDevices, getEnvIdForScheduleDevice, getContainerName, getScheduleName, defaultCardName } from './device-utils';
import { makeDevice, makeHass } from './test-fixtures';

describe('isEnvironmentDevice / getEnvironmentDevices', () => {
  it('matches only the bare env_<id> identifier, not group devices', () => {
    const env = makeDevice({ id: 'env-device', identifiers: [['dockhand', 'env_5']], name: 'Homelab' });
    const containersGroup = makeDevice({ id: 'group-device', identifiers: [['dockhand', 'env_5_Containers']], name: 'Homelab – Containers' });
    const otherIntegration = makeDevice({ id: 'other', identifiers: [['not_dockhand', 'env_5']] });

    expect(isEnvironmentDevice(env)).toBe(true);
    expect(isEnvironmentDevice(containersGroup)).toBe(false);
    expect(isEnvironmentDevice(otherIntegration)).toBe(false);

    const hass = makeHass({ devices: [env, containersGroup, otherIntegration] });
    const result = getEnvironmentDevices(hass);
    expect(result).toEqual([{ deviceId: 'env-device', name: 'Homelab' }]);
  });

  it('prefers name_by_user over name, and sorts alphabetically', () => {
    const a = makeDevice({ id: 'a', identifiers: [['dockhand', 'env_1']], name: 'Zebra' });
    const b = makeDevice({ id: 'b', identifiers: [['dockhand', 'env_2']], name: 'Apple', name_by_user: 'Custom Name' });
    const hass = makeHass({ devices: [a, b] });

    const result = getEnvironmentDevices(hass);
    expect(result.map((r) => r.name)).toEqual(['Custom Name', 'Zebra']);
  });

  it('returns an empty list when there are no environment devices', () => {
    expect(getEnvironmentDevices(makeHass({ devices: [] }))).toEqual([]);
  });
});

describe('getEnvId', () => {
  it('extracts the numeric id from env_<id>', () => {
    const env = makeDevice({ id: 'x', identifiers: [['dockhand', 'env_42']] });
    expect(getEnvId(env)).toBe(42);
  });

  it('returns null for a non-environment device', () => {
    const group = makeDevice({ id: 'x', identifiers: [['dockhand', 'env_42_Containers']] });
    expect(getEnvId(group)).toBeNull();
  });
});

describe('getContainerDevicesForEnvironment', () => {
  it('matches container_<envId>_ prefixed identifiers for that env only', () => {
    const env = makeDevice({ id: 'env1', identifiers: [['dockhand', 'entryA_env_5']], config_entry_id: 'entryA' });
    const c1 = makeDevice({ id: 'c1', identifiers: [['dockhand', 'entryA_container_5_web']], config_entry_id: 'entryA' });
    const c2 = makeDevice({ id: 'c2', identifiers: [['dockhand', 'entryA_container_5_db']], config_entry_id: 'entryA' });
    const otherEnv = makeDevice({ id: 'c3', identifiers: [['dockhand', 'entryA_container_9_web']], config_entry_id: 'entryA' });
    const hass = makeHass({ devices: [env, c1, c2, otherEnv] });

    const result = getContainerDevicesForEnvironment(hass, env);
    expect(result.map((d) => d.id).sort()).toEqual(['c1', 'c2']);
  });

  it('does not merge two config entries whose environments share the same numeric env_id', () => {
    // Every Dockhand instance numbers its own first environment 1 — this is
    // the real-world shape reported in ha-dockhand-cards#1: two separate
    // hubs (different config entries) each with an "env_1", each with
    // their own containers, must never bleed into each other just because
    // the trailing number matches.
    const env1 = makeDevice({ id: 'env1', identifiers: [['dockhand', 'entryA_env_1']], config_entry_id: 'entryA' });
    const env2 = makeDevice({ id: 'env2', identifiers: [['dockhand', 'entryB_env_1']], config_entry_id: 'entryB' });
    const c1 = makeDevice({ id: 'c1', identifiers: [['dockhand', 'entryA_container_1_web']], config_entry_id: 'entryA' });
    const c2 = makeDevice({ id: 'c2', identifiers: [['dockhand', 'entryB_container_1_web']], config_entry_id: 'entryB' });
    const hass = makeHass({ devices: [env1, env2, c1, c2] });

    expect(getContainerDevicesForEnvironment(hass, env1).map((d) => d.id)).toEqual(['c1']);
    expect(getContainerDevicesForEnvironment(hass, env2).map((d) => d.id)).toEqual(['c2']);
  });

  it('still matches pre-1.9.0 bare identifiers when both env and container predate entry_id-prefixing', () => {
    const env = makeDevice({ id: 'env1', identifiers: [['dockhand', 'env_5']], config_entry_id: 'entryA' });
    const c1 = makeDevice({ id: 'c1', identifiers: [['dockhand', 'container_5_web']], config_entry_id: 'entryA' });
    const hass = makeHass({ devices: [env, c1] });

    expect(getContainerDevicesForEnvironment(hass, env).map((d) => d.id)).toEqual(['c1']);
  });

  it('scopes by config_entry_id', () => {
    const env1 = makeDevice({ id: 'env1', identifiers: [['dockhand', 'entryA_env_1']], config_entry_id: 'entryA' });
    const c1 = makeDevice({ id: 'c1', identifiers: [['dockhand', 'entryA_container_1_web']], config_entry_id: 'entryA' });
    const c2 = makeDevice({ id: 'c2', identifiers: [['dockhand', 'entryB_container_1_web']], config_entry_id: 'entryB' });
    const hass = makeHass({ devices: [env1, c1, c2] });

    expect(getContainerDevicesForEnvironment(hass, env1).map((d) => d.id)).toEqual(['c1']);
  });

  it('ignores a device that carries no config entry fields at all', () => {
    const env = makeDevice({ id: 'env1', identifiers: [['dockhand', 'entryA_env_1']], config_entry_id: 'entryA' });
    const child = makeDevice({ id: 'child', identifiers: [['other', 'x']], config_entry_id: null });
    const c1 = makeDevice({ id: 'c1', identifiers: [['dockhand', 'entryA_container_1_web']], config_entry_id: 'entryA' });
    const hass = makeHass({ devices: [env, child, c1] });

    expect(getContainerDevicesForEnvironment(hass, env).map((d) => d.id)).toEqual(['c1']);
  });
});

describe('getStackDevicesForEnvironment', () => {
  it('does not merge two config entries whose environments share the same numeric env_id', () => {
    const env1 = makeDevice({ id: 'env1', identifiers: [['dockhand', 'entryA_env_1']], config_entry_id: 'entryA' });
    const env2 = makeDevice({ id: 'env2', identifiers: [['dockhand', 'entryB_env_1']], config_entry_id: 'entryB' });
    const s1 = makeDevice({ id: 's1', identifiers: [['dockhand', 'entryA_stack_1_myapp']], config_entry_id: 'entryA' });
    const s2 = makeDevice({ id: 's2', identifiers: [['dockhand', 'entryB_stack_1_myapp']], config_entry_id: 'entryB' });
    const hass = makeHass({ devices: [env1, env2, s1, s2] });

    expect(getStackDevicesForEnvironment(hass, env1).map((d) => d.id)).toEqual(['s1']);
    expect(getStackDevicesForEnvironment(hass, env2).map((d) => d.id)).toEqual(['s2']);
  });
});

describe('getEnvDeviceForEnvId / getEnvDeviceIdForEnvId', () => {
  it('resolves the env device that shares a config entry with the reference device, not just any same-numbered one', () => {
    const env1 = makeDevice({ id: 'env1', identifiers: [['dockhand', 'entryA_env_1']], config_entry_id: 'entryA' });
    const env2 = makeDevice({ id: 'env2', identifiers: [['dockhand', 'entryB_env_1']], config_entry_id: 'entryB' });
    const c1 = makeDevice({ id: 'c1', identifiers: [['dockhand', 'entryA_container_1_web']], config_entry_id: 'entryA' });
    const c2 = makeDevice({ id: 'c2', identifiers: [['dockhand', 'entryB_container_1_web']], config_entry_id: 'entryB' });
    const hass = makeHass({ devices: [env1, env2, c1, c2] });

    const envIdFromC1 = getEnvIdForContainerDevice(c1);
    const envIdFromC2 = getEnvIdForContainerDevice(c2);
    expect(envIdFromC1).toBe(1);
    expect(envIdFromC2).toBe(1);

    expect(getEnvDeviceForEnvId(hass, envIdFromC1!, c1)?.id).toBe('env1');
    expect(getEnvDeviceForEnvId(hass, envIdFromC2!, c2)?.id).toBe('env2');
    expect(getEnvDeviceIdForEnvId(hass, envIdFromC1!, c1)).toBe('env1');
    expect(getEnvDeviceIdForEnvId(hass, envIdFromC2!, c2)).toBe('env2');
  });

  it('mirrors for stack devices', () => {
    const env1 = makeDevice({ id: 'env1', identifiers: [['dockhand', 'entryA_env_1']], config_entry_id: 'entryA' });
    const env2 = makeDevice({ id: 'env2', identifiers: [['dockhand', 'entryB_env_1']], config_entry_id: 'entryB' });
    const s1 = makeDevice({ id: 's1', identifiers: [['dockhand', 'entryA_stack_1_myapp']], config_entry_id: 'entryA' });
    const s2 = makeDevice({ id: 's2', identifiers: [['dockhand', 'entryB_stack_1_myapp']], config_entry_id: 'entryB' });
    const hass = makeHass({ devices: [env1, env2, s1, s2] });

    const envIdFromS1 = getEnvIdForStackDevice(s1);
    expect(getEnvDeviceForEnvId(hass, envIdFromS1!, s1)?.id).toBe('env1');
    expect(getEnvDeviceForEnvId(hass, envIdFromS1!, s2)?.id).toBe('env2');
  });
});

describe('schedule device resolution', () => {
  it('isScheduleDevice / getAllScheduleDevices match schedule_ identifiers only', () => {
    const sched = makeDevice({ id: 's1', identifiers: [['dockhand', 'schedule_5_container_update']] });
    const notSched = makeDevice({ id: 'n1', identifiers: [['dockhand', 'env_5_Schedules']] });
    expect(isScheduleDevice(sched)).toBe(true);
    expect(isScheduleDevice(notSched)).toBe(false);

    const hass = makeHass({ devices: [sched, notSched] });
    expect(getAllScheduleDevices(hass).map((d) => d.id)).toEqual(['s1']);
  });

  it('getScheduleHubDevices finds every hub, one per config entry', () => {
    const hubA = makeDevice({ id: 'hubA', identifiers: [['dockhand', 'entryA_schedules_hub']], config_entry_id: 'entryA' });
    const hubB = makeDevice({ id: 'hubB', identifiers: [['dockhand', 'entryB_schedules_hub']], config_entry_id: 'entryB' });
    const hass = makeHass({ devices: [hubA, hubB] });
    expect(getScheduleHubDevices(hass).map((d) => d.id).sort()).toEqual(['hubA', 'hubB']);
    expect(getScheduleHubDevices(makeHass({ devices: [] }))).toEqual([]);
  });

  it('getScheduleGroupDeviceForEnvironment finds env_<id>_Schedules for the matching config entry', () => {
    const env5 = makeDevice({ id: 'env5', identifiers: [['dockhand', 'entryA_env_5']], config_entry_id: 'entryA' });
    const env9 = makeDevice({ id: 'env9', identifiers: [['dockhand', 'entryA_env_9']], config_entry_id: 'entryA' });
    const group = makeDevice({ id: 'g1', identifiers: [['dockhand', 'entryA_env_5_Schedules']], config_entry_id: 'entryA' });
    const hass = makeHass({ devices: [env5, env9, group] });
    expect(getScheduleGroupDeviceForEnvironment(hass, env5)?.id).toBe('g1');
    expect(getScheduleGroupDeviceForEnvironment(hass, env9)).toBeNull();
  });

  it('getScheduleGroupDeviceForEnvironment does not cross into another config entry\'s same-numbered group', () => {
    const envA = makeDevice({ id: 'envA', identifiers: [['dockhand', 'entryA_env_1']], config_entry_id: 'entryA' });
    const envB = makeDevice({ id: 'envB', identifiers: [['dockhand', 'entryB_env_1']], config_entry_id: 'entryB' });
    const groupA = makeDevice({ id: 'groupA', identifiers: [['dockhand', 'entryA_env_1_Schedules']], config_entry_id: 'entryA' });
    const groupB = makeDevice({ id: 'groupB', identifiers: [['dockhand', 'entryB_env_1_Schedules']], config_entry_id: 'entryB' });
    const hass = makeHass({ devices: [envA, envB, groupA, groupB] });

    expect(getScheduleGroupDeviceForEnvironment(hass, envA)?.id).toBe('groupA');
    expect(getScheduleGroupDeviceForEnvironment(hass, envB)?.id).toBe('groupB');
  });

  it('getScheduleDevicesForEnvironment resolves via via_device_id, not the schedule identifier', () => {
    const env5 = makeDevice({ id: 'env5', identifiers: [['dockhand', 'entryA_env_5']], config_entry_id: 'entryA' });
    const env9 = makeDevice({ id: 'env9', identifiers: [['dockhand', 'entryA_env_9']], config_entry_id: 'entryA' });
    const group5 = makeDevice({ id: 'group5', identifiers: [['dockhand', 'entryA_env_5_Schedules']], config_entry_id: 'entryA' });
    const hub = makeDevice({ id: 'hub', identifiers: [['dockhand', 'schedules_hub']] });
    const s1 = makeDevice({ id: 's1', identifiers: [['dockhand', 'schedule_1_container_update']], via_device_id: 'group5' });
    const s2 = makeDevice({ id: 's2', identifiers: [['dockhand', 'schedule_2_system_cleanup']], via_device_id: 'hub' });
    const hass = makeHass({ devices: [env5, env9, group5, hub, s1, s2] });

    expect(getScheduleDevicesForEnvironment(hass, env5).map((d) => d.id)).toEqual(['s1']);
    expect(getScheduleDevicesForEnvironment(hass, env9)).toEqual([]);
  });

  it('getGlobalScheduleDevices resolves schedules parented to schedules_hub only', () => {
    const group5 = makeDevice({ id: 'group5', identifiers: [['dockhand', 'env_5_Schedules']] });
    const hub = makeDevice({ id: 'hub', identifiers: [['dockhand', 'schedules_hub']] });
    const s1 = makeDevice({ id: 's1', identifiers: [['dockhand', 'schedule_1_container_update']], via_device_id: 'group5' });
    const s2 = makeDevice({ id: 's2', identifiers: [['dockhand', 'schedule_2_system_cleanup']], via_device_id: 'hub' });
    const hass = makeHass({ devices: [group5, hub, s1, s2] });

    expect(getGlobalScheduleDevices(hass).map((d) => d.id)).toEqual(['s2']);
    expect(getGlobalScheduleDevices(makeHass({ devices: [s1, s2] }))).toEqual([]);
  });

  it('getGlobalScheduleDevices collects global schedules across every configured Dockhand instance, not just one', () => {
    // Two hubs (two config entries), each with a global schedule: both
    // show, not only the first hub found.
    const hubA = makeDevice({ id: 'hubA', identifiers: [['dockhand', 'entryA_schedules_hub']], config_entry_id: 'entryA' });
    const hubB = makeDevice({ id: 'hubB', identifiers: [['dockhand', 'entryB_schedules_hub']], config_entry_id: 'entryB' });
    const s1 = makeDevice({ id: 's1', identifiers: [['dockhand', 'entryA_schedule_1_system_cleanup']], via_device_id: 'hubA' });
    const s2 = makeDevice({ id: 's2', identifiers: [['dockhand', 'entryB_schedule_1_system_cleanup']], via_device_id: 'hubB' });
    const hass = makeHass({ devices: [hubA, hubB, s1, s2] });

    expect(getGlobalScheduleDevices(hass).map((d) => d.id).sort()).toEqual(['s1', 's2']);
  });

  it('getEnvIdForScheduleDevice resolves via via_device_id, returning null for global schedules', () => {
    const group5 = makeDevice({ id: 'group5', identifiers: [['dockhand', 'env_5_Schedules']] });
    const hub = makeDevice({ id: 'hub', identifiers: [['dockhand', 'schedules_hub']] });
    const s1 = makeDevice({ id: 's1', identifiers: [['dockhand', 'schedule_1_container_update']], via_device_id: 'group5' });
    const s2 = makeDevice({ id: 's2', identifiers: [['dockhand', 'schedule_2_system_cleanup']], via_device_id: 'hub' });
    const orphan = makeDevice({ id: 's3', identifiers: [['dockhand', 'schedule_3_image_prune']], via_device_id: null });
    const hass = makeHass({ devices: [group5, hub, s1, s2, orphan] });

    expect(getEnvIdForScheduleDevice(hass, s1)).toBe(5);
    expect(getEnvIdForScheduleDevice(hass, s2)).toBeNull();
    expect(getEnvIdForScheduleDevice(hass, orphan)).toBeNull();
  });
});

describe('devices that are not what a lookup expects', () => {
  const foreign = makeDevice({ id: 'foreign', identifiers: [['other', 'env_1'], ['other', 'container_1_web'], ['other', 'stack_1_core']] });
  const group = makeDevice({ id: 'group', identifiers: [['dockhand', 'env_1_Containers']] });
  const env = makeDevice({ id: 'env', identifiers: [['dockhand', 'env_1']], config_entry_id: 'a' });
  const orphan = makeDevice({ id: 'orphan', identifiers: [['dockhand', 'schedule_9']], via_device_id: 'missing' });

  it('finds no environment, container or stack in another integration\'s or a group device', () => {
    expect(getEnvId(foreign)).toBeNull();
    expect(getEnvIdForContainerDevice(foreign)).toBeNull();
    expect(getEnvIdForStackDevice(foreign)).toBeNull();
    expect(getEnvIdForContainerDevice(group)).toBeNull();
    expect(getEnvIdForStackDevice(group)).toBeNull();
  });

  it('lists nothing under a device that is not an environment', () => {
    const hass = makeHass({ devices: [foreign, group, env] });
    expect(getContainerDevicesForEnvironment(hass, foreign)).toEqual([]);
    expect(getStackDevicesForEnvironment(hass, foreign)).toEqual([]);
    expect(getScheduleGroupDeviceForEnvironment(hass, foreign)).toBeNull();
  });

  it('finds no environment for a number no environment has', () => {
    const hass = makeHass({ devices: [env] });
    expect(getEnvDeviceForEnvId(hass, 7, env)).toBeNull();
  });

  it('gives a schedule whose parent is gone, or not a schedules group, no environment', () => {
    const hass = makeHass({ devices: [orphan, foreign, env] });
    expect(getEnvIdForScheduleDevice(hass, orphan)).toBeNull();
    expect(getEnvIdForScheduleDevice(hass, { ...orphan, via_device_id: 'foreign' })).toBeNull();
  });
});

describe('names from the device', () => {
  it('reads a container’s name from its identifier, with or without the entry prefix', () => {
    expect(getContainerName(makeDevice({ id: 'd', identifiers: [['dockhand', 'abc_container_2_my_app']] }))).toBe('my_app');
    expect(getContainerName(makeDevice({ id: 'd', identifiers: [['dockhand', 'container_1_web']] }))).toBe('web');
    expect(getContainerName(makeDevice({ id: 'd', identifiers: [['other', 'container_1_web']] }))).toBeNull();
  });

  it('reads a schedule’s name from the device name ha-dockhand gives it', () => {
    expect(getScheduleName(makeDevice({ id: 'd', name: 'Nebula – Schedules – Prune images: Nebula' }))).toBe('Prune images: Nebula');
    expect(getScheduleName(makeDevice({ id: 'd', name: 'Something else' }))).toBeNull();
  });
});

describe('defaultCardName', () => {
  const env = makeDevice({ id: 'env', identifiers: [['dockhand', 'E_env_1']], name: 'Orion', config_entry_id: 'E' });
  const stack = makeDevice({ id: 's', identifiers: [['dockhand', 'E_stack_1_traefik']], name: 'Orion – Stacks – traefik', config_entry_id: 'E' });
  const container = makeDevice({ id: 'c', identifiers: [['dockhand', 'E_container_1_web']], name: 'Orion – Containers – web', config_entry_id: 'E' });

  it('names a stack or container after its environment and itself, leaving out what the icon says', () => {
    const hass = makeHass({ devices: [env, stack, container] });
    expect(defaultCardName(hass, stack)).toBe('Orion – traefik');
    expect(defaultCardName(hass, container)).toBe('Orion – web');
  });

  it('keeps a name given in Home Assistant, and does without an environment it can’t find', () => {
    const hass = makeHass({ devices: [stack, container] });
    expect(defaultCardName(hass, { ...stack, name_by_user: 'Proxy' })).toBe('Proxy');
    expect(defaultCardName(hass, container)).toBe('web');
    expect(defaultCardName(hass, makeDevice({ id: 'x', identifiers: [], name: 'Odd' }))).toBe('Odd');
  });
});

describe('getInstanceName', () => {
  const env = makeDevice({ id: 'env', config_entry_id: 'entry1', identifiers: [['dockhand', 'entry1_env_1']], configuration_url: 'http://dockhand.local:3000/settings' });
  const instance = (overrides: Partial<Parameters<typeof makeDevice>[0]> = {}) =>
    makeDevice({ id: 'inst', config_entry_id: 'entry1', identifiers: [['dockhand', 'entry1_instance']], name: 'Dockhand (dockhand.local:3000)', ...overrides });

  it('is the Dockhand instance device’s name, which follows the integration entry’s title', async () => {
    const { getInstanceName } = await import('./device-utils');
    expect(getInstanceName(makeHass({ devices: [env, instance({ name: 'dockhand1' })] }), env)).toBe('dockhand1');
  });

  it('prefers a name the user gave the device', async () => {
    const { getInstanceName } = await import('./device-utils');
    expect(getInstanceName(makeHass({ devices: [env, instance({ name_by_user: 'Basement' })] }), env)).toBe('Basement');
  });

  it('falls back to the host without an instance device (an older ha-dockhand), or for another entry’s', async () => {
    const { getInstanceName } = await import('./device-utils');
    expect(getInstanceName(makeHass({ devices: [env] }), env)).toBe('dockhand.local:3000');
    const other = makeDevice({ id: 'inst2', config_entry_id: 'entry2', identifiers: [['dockhand', 'entry2_instance']], name: 'dockhand2' });
    expect(getInstanceName(makeHass({ devices: [env, other] }), env)).toBe('dockhand.local:3000');
  });
});

describe('names that look like another kind of identifier', () => {
  // Docker allows underscores in names, so a name can spell out any of the
  // identifier types; only what stands before the env_id says what it is.
  const device = (id: string, identifier: string) => makeDevice({ id, identifiers: [['dockhand', identifier]], config_entry_id: 'entryA' });
  const env1 = device('env1', 'entryA_env_1');
  const env2 = device('env2', 'entryA_env_2');
  const containerNamedEnv = device('c-env', 'entryA_container_1_my_env_2');
  const containerNamedStack = device('c-stack', 'entryA_container_1_x_stack_2_y');
  const stackNamedContainer = device('s-container', 'entryA_stack_1_x_container_2_y');
  const volumeNamedAll = device('v', 'entryA_volume_1_x_schedule_1_container_2_y_schedules_hub');
  const hass = makeHass({ devices: [env1, env2, containerNamedEnv, containerNamedStack, stackNamedContainer, volumeNamedAll] });

  it('a container or volume is never an environment, a schedule or the schedules hub', () => {
    expect(getEnvironmentDevices(hass).map((d) => d.deviceId).sort()).toEqual(['env1', 'env2']);
    expect(getAllScheduleDevices(hass)).toEqual([]);
    expect(getScheduleHubDevices(hass)).toEqual([]);
  });

  it('containers and stacks stay in their own environment and kind', () => {
    expect(getContainerDevicesForEnvironment(hass, env1).map((d) => d.id)).toEqual(['c-env', 'c-stack']);
    expect(getStackDevicesForEnvironment(hass, env1).map((d) => d.id)).toEqual(['s-container']);
    expect(getContainerDevicesForEnvironment(hass, env2)).toEqual([]);
    expect(getStackDevicesForEnvironment(hass, env2)).toEqual([]);
    expect(getEnvIdForContainerDevice(containerNamedStack)).toBe(1);
    expect(getEnvIdForStackDevice(containerNamedStack)).toBeNull();
    expect(getEnvIdForStackDevice(stackNamedContainer)).toBe(1);
    expect(getContainerName(containerNamedStack)).toBe('x_stack_2_y');
  });
});
