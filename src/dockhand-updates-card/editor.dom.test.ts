// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import './editor';
import { mount, rendered } from '../common/mount.test-helpers';

describe('Updates editor', () => {
  it("adds and removes its own visibility condition beside the user's", async () => {
    const theirs = { condition: 'user', users: ['me'] };
    const el = await mount('dockhand-updates-card-editor', { visibility: [theirs] });
    const seen: Record<string, unknown>[] = [];
    el.addEventListener('config-changed', (ev) => seen.push((ev as CustomEvent<{ config: Record<string, unknown> }>).detail.config));
    const toggle = async (on: boolean): Promise<unknown> => {
      const forms = el.shadowRoot!.querySelectorAll('ha-form');
      const form = forms[forms.length - 1] as Element & { data: Record<string, unknown> };
      form.dispatchEvent(new CustomEvent('value-changed', { detail: { value: { ...form.data, hide_when_no_updates: on } } }));
      await rendered(el);
      return seen[seen.length - 1].visibility;
    };
    expect(await toggle(true)).toEqual([theirs, { condition: 'or', conditions: expect.arrayContaining([expect.objectContaining({ condition: 'numeric_state', above: 0 })]) }]);
    expect(await toggle(false)).toEqual([theirs]);
  });
});
