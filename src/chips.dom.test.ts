// @vitest-environment jsdom
/** The Stacks and Containers cards' `layout: chips` (#139), against the
 * screenshot harness's mock data. */
import { afterEach, describe, it, expect, vi } from 'vitest';
import './render.dom.test-elements';
import { deep, harnessHass, mount, rendered, type Lit } from './common/mount.test-helpers';
import { HOLD_MS } from './common/chips';

const chips = (el: Lit): HTMLElement[] => [...el.shadowRoot!.querySelectorAll<HTMLElement>('.chip')];
const chipNamed = (el: Lit, name: string): HTMLElement => chips(el).find((c) => c.querySelector('.chip-name')?.textContent === name)!;
const iconOf = (chip: HTMLElement): string | null => chip.querySelector('ha-icon')?.getAttribute('icon') ?? null;

describe('Containers card chips', () => {
  it('shows a chip for each container instead of rows, with no row details', async () => {
    const el = await mount<Lit>('dockhand-containers-card', { layout: 'chips' }, harnessHass());
    expect(chips(el).length).toBeGreaterThan(3);
    expect(el.shadowRoot!.querySelector('.row')).toBeNull();
    expect(el.shadowRoot!.querySelector('.cell')).toBeNull();
  });

  it('shows health while a container runs with a healthcheck, its state otherwise', async () => {
    const el = await mount<Lit>('dockhand-containers-card', { layout: 'chips' }, harnessHass());
    const postgres = chipNamed(el, 'postgres'); // running, healthy
    expect(postgres.classList).toContain('ok');
    expect(iconOf(postgres)).toBe('mdi:heart');
    const traefik = chipNamed(el, 'traefik'); // running, no healthcheck
    expect(traefik.classList).toContain('ok');
    expect(iconOf(traefik)).toBe('mdi:play-circle');
    const backup = chipNamed(el, 'backup'); // exited
    expect(backup.classList).toContain('error');
    expect(iconOf(backup)).toBe('mdi:stop-circle');
    // The row's details are in the tooltip and the accessible name.
    const label = postgres.getAttribute('aria-label')!;
    expect(label.startsWith('postgres · ')).toBe(true);
    // Several environments here, so each chip says which.
    expect(label.split(' · ')[2]).toMatch(/^(Nebula|Orion|Aurora|Vega)$/);
    expect(label).toMatch(/CPU \d+ ?%/);
    expect(postgres.title).toBe(label);
  });

  it('hides the status icons only when asked', async () => {
    const el = await mount<Lit>('dockhand-containers-card', { layout: 'chips', show_chip_icons: false }, harnessHass());
    expect(chips(el).length).toBeGreaterThan(0);
    expect(el.shadowRoot!.querySelector('.chip ha-icon')).toBeNull();
  });

  it('opens the container on a tap or Enter, and keeps grouping', async () => {
    const el = await mount<Lit>('dockhand-containers-card', { layout: 'chips', group_by: 'status' }, harnessHass());
    expect(el.shadowRoot!.querySelectorAll('.group-header').length).toBeGreaterThan(1);
    const opened: string[] = [];
    el.addEventListener('hass-more-info', (e) => opened.push((e as CustomEvent<{ entityId: string }>).detail.entityId));
    const chip = chipNamed(el, 'postgres');
    chip.click();
    chip.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(opened).toHaveLength(2);
    expect(opened[0]).toMatch(/^sensor\..*postgres/);
  });
});

describe('Holding a chip', () => {
  afterEach(() => vi.useRealTimers());
  const panel = (el: Lit): HTMLElement | null => el.shadowRoot!.querySelector('.chip-details');
  const press = (chip: HTMLElement, type: string, x = 0): void => {
    // jsdom has no PointerEvent; the handlers read only these fields.
    const ev = new MouseEvent(type, { bubbles: true, composed: true, button: 0, clientX: x, clientY: 0 });
    chip.dispatchEvent(ev);
  };
  async function hold(el: Lit, chip: HTMLElement): Promise<void> {
    press(chip, 'pointerdown');
    vi.advanceTimersByTime(HOLD_MS);
    press(chip, 'pointerup');
    chip.click();
    await el.updateComplete;
  }

  it('shows the container’s row under the chips, without opening it', async () => {
    // With the row details chosen for it, which the tooltip follows too.
    const el = await mount<Lit>('dockhand-containers-card', { layout: 'chips', visible_badges: ['cpu'] }, harnessHass());
    vi.useFakeTimers();
    const opened: string[] = [];
    el.addEventListener('hass-more-info', (e) => opened.push((e as CustomEvent<{ entityId: string }>).detail.entityId));
    const chip = chipNamed(el, 'postgres');
    await hold(el, chip);
    expect(opened).toEqual([]);
    expect(chip.getAttribute('aria-expanded')).toBe('true');
    const rows = panel(el)!.querySelectorAll('.row');
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain('postgres');
    expect(rows[0].querySelectorAll('.cell')).toHaveLength(1);
    expect(chip.getAttribute('aria-label')).toMatch(/^postgres · [^·]+ · [^·]+ · CPU \d+ ?%$/);
    // A tap still opens the entity, and holding again closes the row.
    chip.click();
    expect(opened).toHaveLength(1);
    await hold(el, chip);
    expect(panel(el)).toBeNull();
  });

  it('is a tap when released early or moved, and closes on Escape or a press elsewhere', async () => {
    const el = await mount<Lit>('dockhand-stacks-card', { layout: 'chips' }, harnessHass());
    vi.useFakeTimers();
    const chip = chips(el)[0];
    press(chip, 'pointerdown');
    vi.advanceTimersByTime(HOLD_MS - 100);
    press(chip, 'pointerup');
    vi.advanceTimersByTime(200);
    press(chip, 'pointerdown');
    press(chip, 'pointermove', 30);
    vi.advanceTimersByTime(HOLD_MS);
    await el.updateComplete;
    expect(panel(el)).toBeNull();

    await hold(el, chip);
    expect(panel(el)!.querySelector('.row')).not.toBeNull();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await el.updateComplete;
    expect(panel(el)).toBeNull();

    await hold(el, chip);
    document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
    await el.updateComplete;
    expect(panel(el)).toBeNull();
    el.remove();
  });

  it('opens from right-click and the context-menu key too', async () => {
    const el = await mount<Lit>('dockhand-containers-card', { layout: 'chips' }, harnessHass());
    const [first, second] = chips(el);
    const menu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    first.dispatchEvent(menu);
    await el.updateComplete;
    expect(menu.defaultPrevented).toBe(true);
    expect(first.getAttribute('aria-expanded')).toBe('true');
    // Another chip's moves the panel to it.
    second.dispatchEvent(new KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true }));
    await el.updateComplete;
    expect(first.getAttribute('aria-expanded')).toBe('false');
    expect(second.getAttribute('aria-expanded')).toBe('true');
    expect(el.shadowRoot!.querySelectorAll('.chip-details')).toHaveLength(1);
    second.dispatchEvent(new KeyboardEvent('keydown', { key: 'ContextMenu', bubbles: true }));
    await el.updateComplete;
    expect(panel(el)).toBeNull();
  });
});

describe('Stacks card chips', () => {
  it('shows a chip for each stack in its status color and icon', async () => {
    const el = await mount<Lit>('dockhand-stacks-card', { layout: 'chips' }, harnessHass());
    expect(chips(el).length).toBeGreaterThan(1);
    expect(el.shadowRoot!.querySelector('.row')).toBeNull();
    for (const chip of chips(el)) {
      expect(['ok', 'warn', 'error', 'info', 'neutral'].some((c) => chip.classList.contains(c))).toBe(true);
      expect(iconOf(chip)).toMatch(/^mdi:/);
    }
  });
});

describe('Chips in the editors and the Overview', () => {
  for (const card of ['containers', 'stacks']) {
    it(`${card}: chips add the chip icons choice and say what row details do there`, async () => {
      type Form = HTMLElement & { schema: unknown; computeHelper?: (s: { name: string }) => string | undefined };
      const forms = async (config: Record<string, unknown>): Promise<Form[]> => {
        const el = await mount<Lit>(`dockhand-${card}-card-editor`, config, harnessHass());
        await rendered(el);
        return deep(el, 'ha-form') as Form[];
      };
      const names = (all: Form[]): string[] => all.flatMap((f) => JSON.stringify(f.schema).match(/"name":"[a-z_]+"/g) ?? []);
      const helper = (all: Form[]): (string | undefined)[] => all.map((f) => f.computeHelper?.({ name: 'visible_badges' }));
      const rows = await forms({});
      expect(names(rows)).toContain('"name":"layout"');
      expect(names(rows)).toContain('"name":"visible_badges"');
      expect(names(rows)).not.toContain('"name":"show_chip_icons"');
      expect(helper(rows).filter(Boolean)).toEqual([]);
      const chipped = await forms({ layout: 'chips' });
      expect(names(chipped)).toContain('"name":"show_chip_icons"');
      expect(names(chipped)).toContain('"name":"visible_badges"');
      expect(helper(chipped).filter(Boolean)).toEqual(['With chips, these show when you hold a chip, and in its tooltip.']);
    });
  }

  it('passes the Overview’s containers_layout to its Containers card', async () => {
    const el = await mount<Lit>('dockhand-overview-card', { show_containers: true, containers_layout: 'chips' }, harnessHass());
    expect(deep(el, '.chip').length).toBeGreaterThan(0);
  });
});

describe('Layout defaults in the editors', () => {
  for (const card of ['containers', 'stacks']) {
    it(`${card}: an existing card shows Rows and the chip icons as on, as it behaves`, async () => {
      const el = await mount<Lit>(`dockhand-${card}-card-editor`, {}, harnessHass());
      await rendered(el);
      const data = deep(el, 'ha-form').map((f) => (f as unknown as { data: Record<string, unknown> }).data);
      expect(data.some((d) => d.layout === 'rows')).toBe(true);
      const chipped = await mount<Lit>(`dockhand-${card}-card-editor`, { layout: 'chips' }, harnessHass());
      await rendered(chipped);
      const chipData = deep(chipped, 'ha-form').map((f) => (f as unknown as { data: Record<string, unknown> }).data);
      expect(chipData.some((d) => d.show_chip_icons === true)).toBe(true);
    });
  }
});
