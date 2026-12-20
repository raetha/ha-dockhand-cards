import { describe, it, expect } from 'vitest';
import { CONTAINER_STATE } from './const';

describe('CONTAINER_STATE', () => {
  it('has a look for every state ha-dockhand reports (its sensor.CONTAINER_STATES)', () => {
    expect(Object.keys(CONTAINER_STATE).sort()).toEqual(['created', 'dead', 'exited', 'paused', 'removing', 'restarting', 'running']);
  });
});
