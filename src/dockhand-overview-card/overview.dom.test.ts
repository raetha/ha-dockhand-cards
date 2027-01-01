// @vitest-environment jsdom
/**
 * The Overview card's column alignment and its editor's detail views: the
 * global section settings and the per-environment overrides, each written
 * back into the Overview's own config.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import '../render.dom.test-elements';
import { harnessHass, mount as mountTag, rendered, type Lit } from '../common/mount.test-helpers';

const mount = (tag: string, config: Record<string, unknown>) => mountTag(tag, { type: 'custom:dockhand-overview-card', ...config });

afterEach(() => {
  vi.unstubAllGlobals();
});

const ALL_SECTIONS = { show_environments: true, show_vulnerabilities: true, show_stacks: true, show_containers: true, show_updates: true, show_schedules: true };

describe('Overview card column alignment', () => {
  function stubLayout(): { frames: FrameRequestCallback[]; resized: () => void } {
    const frames: FrameRequestCallback[] = [];
    let onResize: () => void = () => undefined;
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: () => void) {
          onResize = cb;
        }
        observe(): void {}
        disconnect(): void {}
      }
    );
    return { frames, resized: () => onResize() };
  }

  it('gives a section the tallest height of its row, and leaves a lone column alone', async () => {
    const { frames, resized } = stubLayout();
    const el = await mount('dockhand-overview-card', ALL_SECTIONS);
    const columns = [...el.shadowRoot!.querySelectorAll<HTMLElement>('.env-column')];
    expect(columns.length).toBeGreaterThan(2);
    // The first two columns share a row; the rest sit alone below.
    columns.forEach((col, i) => {
      col.getBoundingClientRect = () => ({ top: i < 2 ? 0 : 500 * i }) as DOMRect;
      col.querySelectorAll<HTMLElement>('.section-wrapper').forEach((w, j) => {
        w.getBoundingClientRect = () => ({ height: (i + 1) * 10 + j }) as DOMRect;
      });
    });
    frames.splice(0).forEach((f) => f(0));
    const first = columns[0].querySelector<HTMLElement>('.section-wrapper')!;
    expect(first.style.minHeight).toBe('20px');
    expect(columns[2].querySelector<HTMLElement>('.section-wrapper')!.style.minHeight).toBe('');

    // A resize measures again, from natural heights.
    first.style.minHeight = '999px';
    resized();
    expect(first.style.minHeight).toBe('20px');
  });

  it('stops aligning when turned off', async () => {
    const { frames } = stubLayout();
    const el = await mount('dockhand-overview-card', ALL_SECTIONS);
    frames.splice(0).forEach((f) => f(0));
    el.setConfig({ type: 'custom:dockhand-overview-card', ...ALL_SECTIONS, align_columns: false });
    await rendered(el);
    expect(el.shadowRoot!.querySelector('.overview.no-align')).not.toBeNull();
    expect(el.shadowRoot!.querySelector<HTMLElement>('.section-wrapper')?.style.minHeight ?? '').toBe('');
  });

  it('asks for every section to be turned on when all are off', async () => {
    const el = await mount('dockhand-overview-card', { show_environments: false });
    expect(el.shadowRoot!.querySelector('.card-message')).not.toBeNull();
  });
});

describe('Overview editor detail views', () => {
  function changes(el: Element): Record<string, unknown>[] {
    const seen: Record<string, unknown>[] = [];
    el.addEventListener('config-changed', (ev) => seen.push((ev as CustomEvent<{ config: Record<string, unknown> }>).detail.config));
    return seen;
  }

  const EMBEDDED = 'dockhand-environment-card-editor, dockhand-vulnerability-card-editor, dockhand-stacks-card-editor, dockhand-containers-card-editor, dockhand-updates-card-editor, dockhand-schedules-card-editor';

  function emit(inner: Element, config: Record<string, unknown>): void {
    inner.dispatchEvent(new CustomEvent('config-changed', { detail: { config }, bubbles: true, composed: true }));
  }

  type EmbeddedForm = Element & { data: Record<string, unknown> };
  /** Changes some fields in an embedded editor's form holding them, which
   * emits its whole data, defaults filled in, as ha-form does. */
  async function edit(inner: Element, field: string, value: unknown): Promise<void> {
    const form = [...inner.shadowRoot!.querySelectorAll('ha-form')].find((f) => field in (f as EmbeddedForm).data) as EmbeddedForm;
    form.dispatchEvent(new CustomEvent('value-changed', { detail: { value: { ...form.data, [field]: value } }, bubbles: true, composed: true }));
    await rendered(inner);
  }
  const openSection = async (el: Lit, index: number): Promise<Element> => {
    el.shadowRoot!.querySelectorAll('.section-order-row')[index].querySelector<HTMLElement>('.row-action-btn')!.click();
    await rendered(el);
    return el.shadowRoot!.querySelector(EMBEDDED)!;
  };
  /** Opens an environment's settings; returns its id and embedded editors. */
  const openEnvironment = async (el: Lit): Promise<{ id: string; editor: (card: string) => Element }> => {
    el.shadowRoot!.querySelector<HTMLElement>('.order-row:not(.section-order-row) .row-action-btn')!.click();
    await rendered(el);
    const editor = (card: string) => el.shadowRoot!.querySelector(`dockhand-${card}-card-editor`)!;
    return { id: (editor('stacks') as Element & { _config: { device_id: string } })._config.device_id, editor };
  };
  const last = <T>(items: T[]): T => items[items.length - 1];
  const SECTIONS = ['environments', 'vulnerabilities', 'updates', 'schedules', 'stacks', 'containers'];
  const PREFIX = /^(environment|vulnerabilities|updates|schedules|stacks|containers)_/;

  it('saves nothing when an embedded editor only repeats what applies', async () => {
    const el = await mount('dockhand-overview-card-editor', ALL_SECTIONS);
    const seen = changes(el);
    for (const [i] of SECTIONS.entries()) {
      const inner = await openSection(el, i);
      for (const form of inner.shadowRoot!.querySelectorAll('ha-form')) {
        form.dispatchEvent(new CustomEvent('value-changed', { detail: { value: { ...(form as EmbeddedForm).data } } }));
        expect(Object.keys(last(seen)).filter((key) => PREFIX.test(key)), inner.localName).toEqual([]);
      }
      el.shadowRoot!.querySelector<HTMLElement>('.detail-header .row-action-btn')!.click();
      await rendered(el);
    }
    await openEnvironment(el);
    for (const inner of el.shadowRoot!.querySelectorAll(EMBEDDED)) {
      for (const form of inner.shadowRoot!.querySelectorAll('ha-form')) {
        form.dispatchEvent(new CustomEvent('value-changed', { detail: { value: { ...(form as EmbeddedForm).data } } }));
        expect(last(seen), inner.localName).not.toHaveProperty('environments_overrides');
      }
    }
  });

  it('writes a section default under its prefix, and removes a cleared one', async () => {
    const el = await mount('dockhand-overview-card-editor', { ...ALL_SECTIONS, stacks_filters: { status: ['running'] }, stacks_group_by: 'status' });
    const seen = changes(el);
    const inner = await openSection(el, SECTIONS.indexOf('stacks'));
    await edit(inner, 'sort_by', 'cpu');
    expect(last(seen)).toMatchObject({ type: 'custom:dockhand-overview-card', stacks_filters: { status: ['running'] }, stacks_group_by: 'status', stacks_sort_by: 'cpu' });
    await rendered(el);
    await edit(inner, 'filter_status', []);
    expect(last(seen)).not.toHaveProperty('stacks_filters');
    expect(last(seen)).toMatchObject({ stacks_sort_by: 'cpu' });
  });

  it("shows an environment the section's settings, and saves only what it changes", async () => {
    const el = await mount('dockhand-overview-card-editor', {
      ...ALL_SECTIONS,
      stacks_layout: 'chips',
      stacks_filters: { status: ['running'] },
      schedules_show_stats: false,
      environment_mode: 'detailed',
      environments_overrides: { other: { stacks: { group_by: 'status' } } }
    });
    const seen = changes(el);
    const { id, editor } = await openEnvironment(el);
    const config = (card: string) => (editor(card) as Element & { _config: Record<string, unknown> })._config;
    expect(config('stacks')).toMatchObject({ layout: 'chips', filters: { status: ['running'] } });
    expect(config('schedules')).toMatchObject({ show_stats: false });
    expect(config('schedules')).not.toHaveProperty('device_id');
    expect(config('environment')).toMatchObject({ mode: 'detailed' });

    await edit(editor('stacks'), 'sort_by', 'cpu');
    await edit(editor('schedules'), 'sort_by', 'name');
    const others = { other: { stacks: { group_by: 'status' } } };
    expect(last(seen).environments_overrides).toEqual({ ...others, [id]: { stacks: { sort_by: 'cpu' }, schedules: { sort_by: 'name' } } });
    await rendered(el);

    // Clearing what the section sets is a choice of this environment's own.
    await edit(editor('stacks'), 'filter_status', []);
    await edit(editor('stacks'), 'visible_badges', []);
    expect(last(seen).environments_overrides).toMatchObject({ [id]: { stacks: { sort_by: 'cpu', filters: {}, visible_badges: [] } } });
    await rendered(el);

    // Everything back to the section's settings leaves no override behind.
    emit(editor('stacks'), { type: 'custom:x', device_id: id, name: '', layout: 'chips', filters: { status: ['running'] }, visible_badges: ['tags', 'type', 'updates', 'container_count'] });
    await edit(editor('schedules'), 'sort_by', 'status');
    expect(last(seen).environments_overrides).toEqual(others);

    // Every embedded editor follows later hass updates.
    el.hass = harnessHass({ language: 'de' });
    await rendered(editor('stacks'));
    expect(editor('stacks').shadowRoot!.querySelector<Element & { hass: { language: string } }>('ha-form')!.hass.language).toBe('de');
    el.shadowRoot!.querySelector<HTMLElement>('.detail-header .row-action-btn')!.click();
    await rendered(el);
    expect(el.shadowRoot!.querySelector('.detail-header')).toBeNull();
  });

  it('drops the overrides key once the last override is cleared', async () => {
    const el = await mount('dockhand-overview-card-editor', ALL_SECTIONS);
    const seen = changes(el);
    const { id, editor } = await openEnvironment(el);
    await edit(editor('stacks'), 'show_settings_link', false);
    expect(last(seen).environments_overrides).toEqual({ [id]: { stacks: { show_settings_link: false } } });
    await edit(editor('stacks'), 'show_settings_link', true);
    expect(last(seen)).not.toHaveProperty('environments_overrides');
  });

  it('falls back to the list when the environment being edited disappears', async () => {
    const el = await mount('dockhand-overview-card-editor', ALL_SECTIONS);
    el.shadowRoot!.querySelector<HTMLElement>('.order-row:not(.section-order-row) .row-action-btn')!.click();
    await rendered(el);
    expect(el.shadowRoot!.querySelector('.detail-header')).not.toBeNull();
    el.hass = { ...harnessHass(), devices: {} };
    await rendered(el);
    expect(el.shadowRoot!.querySelector('.detail-header')).toBeNull();
  });
});

describe('Overview card generated cards', () => {
  // The config each generated card was given (cards keep it privately).
  type Child = HTMLElement & { _config: Record<string, unknown> };
  /** The env_1 column's card: the one not excluding env_1. */
  const child = (el: Lit, tag: string): Record<string, unknown> =>
    [...el.shadowRoot!.querySelectorAll(tag)]
      .map((c) => (c as unknown as Child)._config)
      .find((cfg) => cfg.device_id === 'env_1' || (Array.isArray(cfg.exclude_device_ids) && !cfg.exclude_device_ids.includes('env_1')))!;

  it('pass every section default and override on, whatever the field', async () => {
    const el = await mount('dockhand-overview-card', {
      ...ALL_SECTIONS,
      stacks_visible_badges: ['container_count', 'updates', 'type', 'tags', 'controls'],
      containers_filters: { state: ['exited_error'] },
      schedules_group_by: 'type',
      environment_mode: 'compact',
      updates_hide_when_no_updates: false,
      environments_overrides: { env_1: { containers: { visible_badges: ['health', 'updates', 'cpu', 'memory', 'tags', 'controls'], filters: { tags: { not: ['infra'] } } } } }
    });
    expect(child(el, 'dockhand-stacks-card')).toMatchObject({ visible_badges: ['container_count', 'updates', 'type', 'tags', 'controls'], type: 'custom:dockhand-stacks-card' });
    expect(child(el, 'dockhand-containers-card')).toMatchObject({ filters: { tags: { not: ['infra'] } }, visible_badges: ['health', 'updates', 'cpu', 'memory', 'tags', 'controls'] });
    expect(child(el, 'dockhand-schedules-card')).toMatchObject({ group_by: 'type', include_global: false, visible_badges: ['next_run'] });
    expect(child(el, 'dockhand-environment-card')).toMatchObject({ mode: 'compact', device_id: 'env_1' });
    // The Vulnerability card picks its environment the way the list cards do.
    expect(child(el, 'dockhand-vulnerability-card')).not.toHaveProperty('device_id');
    expect(child(el, 'dockhand-updates-card')).not.toHaveProperty('hide_when_no_updates');
    // Unset fields stay absent, so each card's own defaults hold.
    expect(child(el, 'dockhand-stacks-card')).not.toHaveProperty('filters');
  });
});
