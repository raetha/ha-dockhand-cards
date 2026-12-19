// @vitest-environment jsdom
/** The Name field in each card editor: the picker shows the card's real
 * default name, and leaving it there (or clearing it) writes no `name`.
 * For an unset value the picker would show the proxy entity's own device
 * and entity, so the editors set the value themselves. */
import { describe, it, expect } from 'vitest';
import './render.dom.test-elements';
import { deep, harnessHass, mount, rendered, type Lit } from './common/mount.test-helpers';
import { dropDefaultName, showCardName } from './common/card-name';

type Form = HTMLElement & { schema: { name?: string; schema?: unknown[] }[]; data: Record<string, unknown> };

describe('Name field defaults', () => {
  /** The form holding the Name field. */
  const nameForm = async (card: string, config: Record<string, unknown>): Promise<{ el: Lit; form: Form }> => {
    const el = await mount<Lit>(`dockhand-${card}-card-editor`, config, harnessHass());
    await rendered(el);
    const flat = (items: unknown[]): { name?: string; schema?: unknown[] }[] => (items as { name?: string; schema?: unknown[] }[]).flatMap((i) => [i, ...(i.schema ? flat(i.schema) : [])]);
    const form = (deep(el, 'ha-form') as Form[]).find((f) => flat(f.schema).some((i) => i.name === 'name'))!;
    return { el, form };
  };
  const changeOther = (el: Lit, form: Form): Record<string, unknown>[] => {
    const seen: Record<string, unknown>[] = [];
    el.addEventListener('config-changed', (ev) => seen.push((ev as CustomEvent).detail.config));
    form.dispatchEvent(new CustomEvent('value-changed', { detail: { value: { ...form.data, show_settings_link: false } } }));
    return seen;
  };

  // Their default names come from their environments and type, which no
  // picker item stands for: an empty picker.
  for (const card of ['containers', 'stacks', 'updates', 'schedules']) {
    it(`${card}: shows an empty picker and writes no name`, async () => {
      const { el, form } = await nameForm(card, {});
      expect(form.data.name).toBe('');
      expect(changeOther(el, form)[0]).not.toHaveProperty('name');
    });
  }

  it('environment: shows Device, its real default, and writes no name for it', async () => {
    const { el, form } = await nameForm('environment', { device_id: 'env_1' });
    expect(form.data.name).toEqual([{ type: 'device' }]);
    expect(changeOther(el, form)[0]).not.toHaveProperty('name');
  });

  it('keeps a name that was chosen', async () => {
    const { el, form } = await nameForm('containers', { name: [{ type: 'area' }] });
    expect(form.data.name).toEqual([{ type: 'area' }]);
    expect(changeOther(el, form)[0].name).toEqual([{ type: 'area' }]);
  });

  it('drops only an empty or default name', () => {
    const device = [{ type: 'device' as const }];
    expect(showCardName<{ name?: string }>({}, device).name).toEqual(device);
    expect(showCardName({ name: 'Mine' }, device).name).toBe('Mine');
    expect(dropDefaultName({ name: device }, device)).toEqual({});
    expect(dropDefaultName({ name: [] })).toEqual({});
    expect(dropDefaultName({ name: '' })).toEqual({});
    expect(dropDefaultName({ name: [{ type: 'area' as const }] }, device)).toEqual({ name: [{ type: 'area' }] });
  });
});
