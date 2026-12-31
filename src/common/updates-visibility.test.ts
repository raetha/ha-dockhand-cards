import { describe, it, expect } from 'vitest';
import { getPendingUpdatesEntityId, hasPendingUpdates, buildUpdatesVisibilityCondition, updateVisibility } from './updates-visibility';
import { makeEntity, makeState, makeHass } from './test-fixtures';

const ENV_A = 'env-a';
const ENV_B = 'env-b';

// These tests are about the aggregate lookup and the visibility condition;
// which containers count is ha-dockhand's Pending updates sensor's business.
function hassWithPendingUpdates(deviceId: string, entityId: string, count: number | undefined) {
  const entity = makeEntity({ entity_id: entityId, device_id: deviceId, translation_key: 'pending_updates' });
  const state = makeState({ entity_id: entityId, state: count === undefined ? 'unknown' : String(count) });
  return makeHass({ entities: [entity], states: [state] });
}

describe('getPendingUpdatesEntityId', () => {
  it('resolves the Pending updates sensor for a device', () => {
    const hass = hassWithPendingUpdates(ENV_A, 'sensor.nebula_pending_updates', 0);
    expect(getPendingUpdatesEntityId(hass, ENV_A)).toBe('sensor.nebula_pending_updates');
  });

  it('returns undefined when the device has no Pending updates sensor', () => {
    const hass = makeHass({});
    expect(getPendingUpdatesEntityId(hass, ENV_A)).toBeUndefined();
  });
});

describe('hasPendingUpdates', () => {
  it('is true when the pending count is above zero', () => {
    const hass = hassWithPendingUpdates(ENV_A, 'sensor.nebula_pending_updates', 3);
    expect(hasPendingUpdates(hass, ENV_A)).toBe(true);
  });

  it('is false when the pending count is exactly zero', () => {
    const hass = hassWithPendingUpdates(ENV_A, 'sensor.nebula_pending_updates', 0);
    expect(hasPendingUpdates(hass, ENV_A)).toBe(false);
  });

  it('defaults to true (not hidden) rather than hiding on missing/unresolved data', () => {
    const hass = makeHass({});
    expect(hasPendingUpdates(hass, ENV_A)).toBe(true);
  });

  it('defaults to true when the entity exists but its state is not a number', () => {
    const hass = hassWithPendingUpdates(ENV_A, 'sensor.nebula_pending_updates', undefined);
    expect(hasPendingUpdates(hass, ENV_A)).toBe(true);
  });
});

describe('buildUpdatesVisibilityCondition', () => {
  it('builds a single numeric_state condition for one environment', () => {
    const hass = hassWithPendingUpdates(ENV_A, 'sensor.nebula_pending_updates', 0);
    const result = buildUpdatesVisibilityCondition(hass, [ENV_A]);
    expect(result).toEqual([{ condition: 'numeric_state', entity: 'sensor.nebula_pending_updates', above: 0 }]);
  });

  it('OR-combines conditions across multiple environments', () => {
    const entityA = makeEntity({ entity_id: 'sensor.a_pending_updates', device_id: ENV_A, translation_key: 'pending_updates' });
    const entityB = makeEntity({ entity_id: 'sensor.b_pending_updates', device_id: ENV_B, translation_key: 'pending_updates' });
    const hass = makeHass({
      entities: [entityA, entityB],
      states: [makeState({ entity_id: 'sensor.a_pending_updates', state: '1' }), makeState({ entity_id: 'sensor.b_pending_updates', state: '2' })]
    });
    const result = buildUpdatesVisibilityCondition(hass, [ENV_A, ENV_B]);
    expect(result).toEqual([
      {
        condition: 'or',
        conditions: [
          { condition: 'numeric_state', entity: 'sensor.a_pending_updates', above: 0 },
          { condition: 'numeric_state', entity: 'sensor.b_pending_updates', above: 0 }
        ]
      }
    ]);
  });

  it('returns undefined when no device resolves to a usable entity', () => {
    const hass = makeHass({});
    expect(buildUpdatesVisibilityCondition(hass, [ENV_A])).toBeUndefined();
  });

  it('skips devices that do not resolve, still building conditions for the ones that do', () => {
    const hass = hassWithPendingUpdates(ENV_A, 'sensor.nebula_pending_updates', 0);
    const result = buildUpdatesVisibilityCondition(hass, [ENV_A, ENV_B]);
    expect(result).toEqual([{ condition: 'numeric_state', entity: 'sensor.nebula_pending_updates', above: 0 }]);
  });
});

describe('updateVisibility', () => {
  const hass = hassWithPendingUpdates(ENV_A, 'sensor.nebula_pending_updates', 0);
  const OWN = { condition: 'numeric_state', entity: 'sensor.nebula_pending_updates', above: 0 };
  const THEIRS = [
    { condition: 'user', users: ['me'] },
    { condition: 'or', conditions: [{ condition: 'screen', media_query: '(min-width: 0px)' }, OWN] }
  ];

  it("keeps the user's own conditions, with the toggle on or off", () => {
    expect(updateVisibility(hass, THEIRS, undefined)).toEqual(THEIRS);
    expect(updateVisibility(hass, THEIRS, [ENV_A])).toEqual([...THEIRS, OWN]);
    expect(updateVisibility(hass, [...THEIRS, OWN], [ENV_A])).toEqual([...THEIRS, OWN]);
    expect(updateVisibility(hass, [...THEIRS, OWN], undefined)).toEqual(THEIRS);
  });

  it('replaces what this and earlier releases wrote', () => {
    const written = [
      OWN,
      { condition: 'numeric_state', entity: 'sensor.nebula_containers', attribute: 'pending_updates', above: 0 },
      { condition: 'numeric_state', entity: 'sensor.nebula_containers', attribute: 'pending_updates_total', above: 0 },
      { condition: 'or', conditions: [OWN, { condition: 'numeric_state', entity: 'sensor.removed_pending_updates', above: 0 }] }
    ];
    for (const condition of written) {
      expect(updateVisibility(hass, [condition], undefined)).toBeUndefined();
      expect(updateVisibility(hass, [condition], [ENV_A])).toEqual([OWN]);
    }
  });

  it('leaves alone a condition on another sensor', () => {
    const states = { ...hass.states, 'sensor.power': makeState({ entity_id: 'sensor.power', state: '5' }) };
    const theirs = [{ condition: 'numeric_state', entity: 'sensor.power', above: 0 }];
    expect(updateVisibility({ ...hass, states }, theirs, undefined)).toEqual(theirs);
    expect(updateVisibility(hass, undefined, undefined)).toBeUndefined();
  });
});
