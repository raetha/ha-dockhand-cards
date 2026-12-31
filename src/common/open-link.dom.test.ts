// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openDockhandLink } from './format';

describe('openDockhandLink', () => {
  const app = 'homeassistant://app/008b33df_dockhand';
  afterEach(() => vi.restoreAllMocks());

  it('opens the app’s page in Home Assistant, and anything else in a new tab', () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    const push = vi.spyOn(history, 'pushState').mockImplementation(() => undefined);
    const events: string[] = [];
    const listener = (): void => void events.push('location-changed');
    window.addEventListener('location-changed', listener);
    openDockhandLink(`${app}/schedules`);
    expect(push).toHaveBeenCalledWith(null, '', '/app/008b33df_dockhand');
    expect(events).toEqual(['location-changed']);
    expect(open).not.toHaveBeenCalled();
    openDockhandLink('http://dockhand.local:3000/schedules');
    expect(open).toHaveBeenCalledWith('http://dockhand.local:3000/schedules', '_blank', 'noopener,noreferrer');
    window.removeEventListener('location-changed', listener);
  });
});
