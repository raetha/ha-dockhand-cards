// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { DOCKHAND_ICON, registerDockhandIcons } from './custom-icons';

describe('the Dockhand icon set', () => {
  it('gives Home Assistant the ship as dockhand:logo, alongside other sets', async () => {
    window.customIcons = { other: { getIcon: async () => ({ path: 'M0 0' }) } };
    registerDockhandIcons();
    expect(Object.keys(window.customIcons)).toEqual(['other', 'dockhand']);
    const [prefix, name] = DOCKHAND_ICON.split(':');
    const icon = await window.customIcons[prefix].getIcon(name);
    expect(icon.path).toMatch(/^M[\d.]+ [\d.]+/);
    // Inside Material's 24 by 24 grid, the default viewBox.
    const numbers = icon.path.match(/-?[\d.]+/g)!.map(Number);
    expect(Math.min(...numbers)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...numbers)).toBeLessThanOrEqual(24);
    expect(icon.viewBox).toBeUndefined();
    expect((await window.customIcons.dockhand.getIcon('missing')).path).toBe('');
    expect(await window.customIcons.dockhand.getIconList!()).toEqual([{ name: 'logo', keywords: ['dockhand', 'docker', 'ship'] }]);
  });
});
