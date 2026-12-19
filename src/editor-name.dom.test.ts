// @vitest-environment jsdom
/** The Name field's default in each card editor: shown only when it's the
 * card's real default name. */
import { describe, it, expect } from 'vitest';
import './render.dom.test-elements';
import { deep, harnessHass, mount, rendered, type Lit } from './common/mount.test-helpers';

describe('Name field defaults', () => {
  const nameSelector = async (card: string, config: Record<string, unknown>) => {
    const el = await mount<Lit>(`dockhand-${card}-card-editor`, config, harnessHass());
    await rendered(el);
    const fields = deep(el, 'ha-form').flatMap((f) => (f as unknown as { schema: { name?: string; selector?: Record<string, Record<string, unknown>>; schema?: unknown[] }[] }).schema);
    const flat = (items: unknown[]): { name?: string; selector?: Record<string, Record<string, unknown>> }[] =>
      (items as { name?: string; schema?: unknown[] }[]).flatMap((i) => [i, ...(i.schema ? flat(i.schema) : [])]);
    return flat(fields).find((f) => f.name === 'name')?.selector?.entity_name;
  };

  // Their default names come from their environments and type, which no
  // picker item stands for: an empty picker, not a Device that isn't shown.
  for (const card of ['containers', 'stacks', 'updates', 'schedules']) {
    it(`${card}: shows no default name parts`, async () => {
      const selector = await nameSelector(card, {});
      expect(selector).toBeDefined();
      expect(selector).not.toHaveProperty('default_name');
    });
  }

  it('vulnerability: shows no default name parts for an environment either', async () => {
    const selector = await nameSelector('vulnerability', { device_id: 'env_1' });
    expect(selector).not.toHaveProperty('default_name');
  });

  it('environment: keeps Device, its real default', async () => {
    const selector = await nameSelector('environment', { device_id: 'env_1' });
    expect(selector?.default_name).toEqual([{ type: 'device' }]);
  });
});
