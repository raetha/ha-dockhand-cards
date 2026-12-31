// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { DockhandSchedulesCard } from './card';
import { getEnvironmentDevices } from '../common/device-utils';
import { harnessHass, mount } from '../common/mount.test-helpers';

const TAG = 'dockhand-schedules-card-under-test';
if (!customElements.get(TAG)) customElements.define(TAG, DockhandSchedulesCard);

describe('Schedules card link to Dockhand', () => {
  it('works with only the global schedules shown', async () => {
    const hass = harnessHass();
    const card = await mount(TAG, { exclude_device_ids: getEnvironmentDevices(hass).map((d) => d.deviceId) }, hass);
    expect(card.shadowRoot!.querySelectorAll('.row').length).toBeGreaterThan(0);
    expect(card.shadowRoot!.querySelector('.header-right .header-icon')!.className).not.toContain('link-unavailable');
  });
});
