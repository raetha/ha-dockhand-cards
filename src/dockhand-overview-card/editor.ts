import { LitElement, html, css, type TemplateResult } from 'lit';
import { state } from 'lit/decorators.js';
import { ref } from 'lit/directives/ref.js';
import { keyed } from 'lit/directives/keyed.js';
import { fireEvent, type LovelaceCardEditor } from 'custom-card-helpers';

import type { HomeAssistant } from '../common/ha-types';
import { getEnvironmentDevices } from '../common/device-utils';
import { stripUndefinedKeys } from '../common/config-utils';
import { editorFormStyles, sortableRowStyles } from '../common/editor-styles';
import { resolveEnvironmentOrder } from '../common/environment-scope';
import { renderEnvironmentOrderSection } from '../common/environment-scope-editor';
import { t, type EditorTranslationKey } from '../common/i18n-editor';
import { DEFAULT_CUSTOM_SECTIONS } from '../dockhand-environment-card/types';
import { DEFAULT_TOP_CONTAINERS } from '../dockhand-vulnerability-card/types';
import { DEFAULT_STACKS_BADGES } from '../dockhand-stacks-card/types';
import { DEFAULT_CONTAINERS_BADGES } from '../dockhand-containers-card/types';
import {
  DEFAULT_COLUMN_SCHEDULE_BADGES,
  OVERRIDE_KEY,
  SECTION_PREFIX,
  orderedSections,
  sectionSettings,
  type DockhandOverviewCardConfig,
  type OverviewSection,
  type EnvironmentOverride
} from './types';

// Side-effect imports — registers the standalone editors' custom
// elements so this editor can mount them directly for the per-environment
// override and global-defaults views.
import '../dockhand-environment-card/editor';
import '../dockhand-vulnerability-card/editor';
import '../dockhand-stacks-card/editor';
import '../dockhand-containers-card/editor';
import '../dockhand-schedules-card/editor';
import '../dockhand-updates-card/editor';

const EMBEDDED_EDITOR_TAGS = [
  'dockhand-environment-card-editor',
  'dockhand-vulnerability-card-editor',
  'dockhand-stacks-card-editor',
  'dockhand-containers-card-editor',
  'dockhand-schedules-card-editor',
  'dockhand-updates-card-editor'
].join(', ');

export const SECTION_LABEL_KEY: Record<OverviewSection, EditorTranslationKey> = {
  environments: 'label_environments',
  vulnerabilities: 'label_vulnerabilities',
  stacks: 'label_stacks',
  containers: 'label_containers',
  updates: 'label_updates',
  schedules: 'label_schedules'
};

const DETAIL_SECTION_LABEL_KEY: Record<OverviewSection, EditorTranslationKey> = {
  environments: 'detail_section_environment',
  vulnerabilities: 'detail_section_vulnerabilities',
  stacks: 'detail_section_stacks',
  containers: 'detail_section_containers',
  updates: 'detail_section_updates',
  schedules: 'detail_section_schedules'
};

const SECTION_ICON: Record<OverviewSection, string> = {
  environments: 'mdi:server',
  vulnerabilities: 'mdi:shield-alert',
  stacks: 'mdi:layers',
  containers: 'mdi:docker',
  updates: 'mdi:arrow-up-circle',
  schedules: 'mdi:calendar-clock'
};

const CARD_TYPE: Record<OverviewSection, string> = {
  environments: 'custom:dockhand-environment-card',
  vulnerabilities: 'custom:dockhand-vulnerability-card',
  stacks: 'custom:dockhand-stacks-card',
  containers: 'custom:dockhand-containers-card',
  updates: 'custom:dockhand-updates-card',
  schedules: 'custom:dockhand-schedules-card'
};

const SECTION_CONFIG_KEY: Record<OverviewSection, keyof DockhandOverviewCardConfig> = {
  environments: 'show_environments',
  vulnerabilities: 'show_vulnerabilities',
  stacks: 'show_stacks',
  containers: 'show_containers',
  updates: 'show_updates',
  schedules: 'show_schedules'
};

/** What each generated card does with a field that's unset, as its editor
 * shows it (overview.dom.test.ts checks this against the editors). A value
 * is only saved when it differs from what would apply anyway, so setting
 * one thing for an environment never pins the rest. */
const LIST_DEFAULTS = { layout: 'rows', group_by: 'none', sort_by: 'name', show_settings_link: true, show_chip_icons: true, filters: {}, show_filtered_count: true, always_show_problems: false };
const CARD_DEFAULTS: Record<OverviewSection, Record<string, unknown>> = {
  environments: { mode: 'standard', custom_sections: DEFAULT_CUSTOM_SECTIONS, show_settings_link: true },
  vulnerabilities: { show_settings_link: true, top_containers: DEFAULT_TOP_CONTAINERS },
  stacks: { ...LIST_DEFAULTS, visible_badges: DEFAULT_STACKS_BADGES },
  containers: { ...LIST_DEFAULTS, visible_badges: DEFAULT_CONTAINERS_BADGES },
  updates: { hide_when_no_updates: false, filters: {}, show_filtered_count: true },
  schedules: { group_by: 'none', sort_by: 'status', show_settings_link: true, show_stats: true, visible_badges: DEFAULT_COLUMN_SCHEDULE_BADGES, filters: {}, show_filtered_count: true, always_show_problems: false }
};

// Lists here are sets: a multi-select saves its values in the order they
// were ticked, and nothing reads that order.
const comparable = (value: unknown): string => JSON.stringify(value, (_key, v: unknown) => (Array.isArray(v) ? [...(v as unknown[])].sort() : v));
const same = (a: unknown, b: unknown): boolean => comparable(a) === comparable(b);

/** What to save of a config an embedded editor emitted: the fields that
 * differ from `shared`, what applies without them. An editor leaves out a
 * field put back to its default, which still has to be saved where
 * `shared` says otherwise. */
export function fieldsToSave(emitted: Record<string, unknown>, shared: Record<string, unknown>, defaults: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of new Set([...Object.keys(emitted), ...Object.keys(defaults)])) {
    if (key === 'type' || key === 'device_id') continue;
    // Only the Custom layout has sections; the editor drops them otherwise.
    if (key === 'custom_sections' && emitted.mode !== 'custom') continue;
    const value = emitted[key] ?? defaults[key];
    if (value !== undefined && value !== '' && !same(value, shared[key])) out[key] = value;
  }
  return out;
}

// Editors accept type-erased elements from `ref()` — reusing the exact
// shape each editor's own setConfig/hass/cardIsEmbedded expects rather
// than importing every editor *class* just for a type.
interface EmbeddableCardEditor<C> extends HTMLElement {
  hass: HomeAssistant;
  cardIsEmbedded: boolean;
  hideTitle: boolean;
  setConfig(config: C): void;
}

export class DockhandOverviewCardEditor extends LitElement implements LovelaceCardEditor {
  @state() private _config?: DockhandOverviewCardConfig;
  @state() private _hass?: HomeAssistant;
  /** Which environment's override detail view is open, if any — an
   * internal view switch within this same editor component, not real HA
   * page navigation (no such API exists for card editors). undefined
   * means the list view. */
  @state() private _editingDeviceId?: string;
  /** Which section type's global settings view is open, if any — same
   * kind of internal view switch as _editingDeviceId, just keyed by
   * section type instead of environment. Mutually exclusive with
   * _editingDeviceId in practice (render() checks one, then the other),
   * since they're reached from two different lists. */
  @state() private _editingSection?: OverviewSection;

  static styles = css`
    ${editorFormStyles}
    ${sortableRowStyles}
    /* Same treatment as a hidden environment row (editor-styles.ts). */
    .section-order-row.disabled .order-name {
      color: var(--secondary-text-color);
    }
    .section-order-row.disabled .order-handle {
      opacity: 0.5;
    }
    /* The rows and their buttons come from sortableRowStyles, at Home
     * Assistant's own sizes: this is settings, not a card. */
    .detail-badge {
      flex-shrink: 0;
      /* As Home Assistant's own small chips in editors
       * (ha-automation-row-event-chip.ts). */
      font-size: var(--ha-font-size-xs, 10px);
      font-weight: 500;
      padding: var(--ha-space-1, 4px) var(--ha-space-2, 8px);
      border-radius: var(--ha-border-radius-pill, 9999px);
      background: rgb(from var(--dockhand-accent-color, var(--primary-color)) r g b / 0.15);
      color: var(--dockhand-accent-color, var(--primary-color));
    }
  `;

  set hass(hass: HomeAssistant) {
    this._hass = hass;
    // The embedded editors only get hass when mounted (see _mountEditor),
    // so pass every later update on, as HA does for a top-level editor.
    for (const editor of this.shadowRoot?.querySelectorAll<HTMLElement & { hass: HomeAssistant }>(EMBEDDED_EDITOR_TAGS) ?? []) {
      editor.hass = hass;
    }
  }

  setConfig(config: DockhandOverviewCardConfig): void {
    this._config = {
      show_environments: true,
      show_vulnerabilities: false,
      show_stacks: false,
      show_containers: false,
      show_updates: false,
      show_schedules: false,
      environment_mode: 'standard',
      align_columns: true,
      ...config
    };
  }

  /** The shared order: listed environments first, the rest after them
   * alphabetically, as everywhere else. */
  private _orderedDevices() {
    if (!this._hass) return [];
    return resolveEnvironmentOrder(getEnvironmentDevices(this._hass), this._config?.environments_order);
  }

  private _isSectionShown(section: OverviewSection): boolean {
    switch (section) {
      case 'environments':
        return this._config?.show_environments ?? true;
      case 'vulnerabilities':
        return this._config?.show_vulnerabilities ?? false;
      case 'stacks':
        return this._config?.show_stacks ?? false;
      case 'containers':
        return this._config?.show_containers ?? false;
      case 'updates':
        return this._config?.show_updates ?? false;
      case 'schedules':
        return this._config?.show_schedules ?? false;
    }
  }

  protected render(): TemplateResult {
    if (!this._hass || !this._config) return html``;

    const orderedDevices = this._orderedDevices();

    // The environment behind an open detail view can vanish out from
    // under it (device removed, or hass simply hasn't loaded devices yet
    // on first render) — fall back to the list view rather than reference
    // a name that no longer resolves to anything.
    if (this._editingDeviceId) {
      const device = orderedDevices.find((d) => d.deviceId === this._editingDeviceId);
      if (device) {
        return this._renderEnvironmentDetail(device.deviceId, device.name);
      }
      this._editingDeviceId = undefined;
    }

    if (this._editingSection) {
      return this._renderSectionSettingsDetail(this._editingSection);
    }

    return this._renderList();
  }

  private _renderList(): TemplateResult {
    if (!this._config || !this._hass) return html``;
    const sections = orderedSections(this._config?.section_order);

    return html`
      <ha-expansion-panel outlined expanded>
        <ha-icon slot="leading-icon" icon="mdi:format-list-bulleted"></ha-icon>
        <h3 slot="header">${t(this._hass, 'section_order_heading')}</h3>
        <div class="content">
          <div class="hint">${t(this._hass, 'order_list_hint')}</div>
          <div class="bulk-actions">
            <button class="link-btn" @click=${this._showAllSections}>${t(this._hass, 'select_all_environments')}</button>
            <span class="bulk-actions-sep">·</span>
            <button class="link-btn" @click=${this._clearAllSections}>${t(this._hass, 'clear_all_environments')}</button>
          </div>
          <ha-sortable handle-selector=".order-handle" @item-moved=${this._sectionMoved}>
            <div class="order-list">${sections.map((s) => this._renderSectionOrderRow(s))}</div>
          </ha-sortable>
        </div>
      </ha-expansion-panel>

      ${renderEnvironmentOrderSection({
        hass: this._hass,
        headingKey: 'label_environments',
        hintKey: 'order_list_hint',
        icon: 'mdi:web',
        order: this._config?.environments_order,
        excluded: this._config?.exclude_device_ids,
        showExcludeToggle: true,
        allowReorder: true,
        onMoved: (order) => this._updateConfig({ environments_order: order }),
        onToggleExcluded: (deviceId, nowExcluded) => {
          const current = this._config?.exclude_device_ids ?? [];
          const next = nowExcluded ? [...current, deviceId] : current.filter((id) => id !== deviceId);
          this._updateConfig({ exclude_device_ids: next.length > 0 ? next : undefined });
        },
        onSolo: (deviceId) => {
          const all = this._orderedDevices().map((d) => d.deviceId);
          this._updateConfig({ exclude_device_ids: all.filter((id) => id !== deviceId) });
        },
        onSelectAll: () => this._updateConfig({ exclude_device_ids: undefined }),
        onClearAll: () => this._updateConfig({ exclude_device_ids: this._orderedDevices().map((d) => d.deviceId) }),
        onEdit: (deviceId) => {
          this._editingDeviceId = deviceId;
        }
      })}

      <ha-form
        .hass=${this._hass}
        .data=${this._config}
        .schema=${[{ name: 'align_columns', default: true, selector: { boolean: {} } }]}
        .computeLabel=${() => t(this._hass, 'align_columns')}
        .computeHelper=${() => t(this._hass, 'align_columns_hint')}
        @value-changed=${this._sectionSettingsChanged}
      ></ha-form>
    `;
  }

  /** A section's row: drag handle, its settings (the defaults for that
   * card in every column) and whether it's shown. */
  private _renderSectionOrderRow(section: OverviewSection): TemplateResult {
    const shown = this._isSectionShown(section);
    const rowHint =
      section === 'vulnerabilities'
        ? t(this._hass, 'vulnerabilities_hint')
        : section === 'updates'
          ? t(this._hass, 'updates_hint')
          : section === 'schedules'
            ? t(this._hass, 'schedules_overview_hint')
            : undefined;

    return html`
      <div class="order-row section-order-row ${shown ? '' : 'disabled'}" title=${rowHint ?? ''}>
        <ha-icon class="order-handle" icon="mdi:drag-horizontal-variant"></ha-icon>
        <span class="order-name">${t(this._hass, SECTION_LABEL_KEY[section])}</span>
        <div class="row-actions">
          <ha-icon-button class="row-action-btn" label=${t(this._hass, 'override_env_settings')} @click=${this._openSectionSettings(section)}>
            <ha-icon icon="mdi:pencil"></ha-icon>
          </ha-icon-button>
          <ha-icon-button
            class="row-action-btn"
            label=${shown ? t(this._hass, 'hide_this_environment') : t(this._hass, 'show_this_environment')}
            @click=${this._sectionVisibilityToggled(section)}
          >
            <ha-icon icon=${shown ? 'mdi:eye' : 'mdi:eye-off'}></ha-icon>
          </ha-icon-button>
        </div>
      </div>
    `;
  }

  private _renderSectionSettingsDetail(section: OverviewSection): TemplateResult {
    return html`${keyed(
      section,
      html`
        <div class="detail-header">
          <ha-icon-button class="row-action-btn" label=${t(this._hass, 'back')} @click=${this._closeSectionSettings}>
            <ha-icon icon="mdi:arrow-left"></ha-icon>
          </ha-icon-button>
          <div class="detail-title">
            <span class="detail-name">${t(this._hass, SECTION_LABEL_KEY[section])}</span>
          </div>
        </div>

        ${this._renderEmbeddedEditor(section)}
      `
    )}`;
  }

  /** The section's card editor, for its defaults or for one environment. */
  private _renderEmbeddedEditor(section: OverviewSection, deviceId?: string): TemplateResult {
    const mount = ref(this._mountEditor(section, deviceId));
    const changed = this._embeddedChanged(section, deviceId);
    switch (section) {
      case 'environments':
        return html`<dockhand-environment-card-editor ${mount} @config-changed=${changed}></dockhand-environment-card-editor>`;
      case 'vulnerabilities':
        return html`<dockhand-vulnerability-card-editor ${mount} @config-changed=${changed}></dockhand-vulnerability-card-editor>`;
      case 'stacks':
        return html`<dockhand-stacks-card-editor ${mount} @config-changed=${changed}></dockhand-stacks-card-editor>`;
      case 'containers':
        return html`<dockhand-containers-card-editor ${mount} @config-changed=${changed}></dockhand-containers-card-editor>`;
      case 'schedules':
        return html`<dockhand-schedules-card-editor ${mount} @config-changed=${changed}></dockhand-schedules-card-editor>`;
      case 'updates':
        return html`<dockhand-updates-card-editor ${mount} @config-changed=${changed}></dockhand-updates-card-editor>`;
    }
  }

  private _sectionSettingsChanged(ev: CustomEvent<{ value: DockhandOverviewCardConfig }>): void {
    this._config = { ...ev.detail.value };
    fireEvent(this, 'config-changed', { config: this._config });
  }

  private _sectionVisibilityToggled(section: OverviewSection) {
    const key = SECTION_CONFIG_KEY[section];
    return (ev: Event) => {
      ev.stopPropagation();
      this._updateConfig({ [key]: !this._isSectionShown(section) });
    };
  }

  /** Sets every section's own show_X field at once — each section is its
   * own standalone boolean (not a single exclude-array the way
   * environments are), so "all"/"none" means setting all six of them
   * together, not toggling a shared list. */
  private _showAllSections = (ev: Event): void => {
    ev.stopPropagation();
    const patch: Partial<DockhandOverviewCardConfig> = {};
    for (const key of Object.values(SECTION_CONFIG_KEY)) patch[key] = true;
    this._updateConfig(patch);
  };

  private _clearAllSections = (ev: Event): void => {
    ev.stopPropagation();
    const patch: Partial<DockhandOverviewCardConfig> = {};
    for (const key of Object.values(SECTION_CONFIG_KEY)) patch[key] = false;
    this._updateConfig(patch);
  };

  private _openSectionSettings(section: OverviewSection) {
    return (ev: Event) => {
      ev.stopPropagation();
      this._editingSection = section;
    };
  }

  private _closeSectionSettings = (ev: Event): void => {
    ev.stopPropagation();
    this._editingSection = undefined;
  };

  private _renderEnvironmentDetail(deviceId: string, name: string): TemplateResult {
    return html`${keyed(
      deviceId,
      html`
        <div class="detail-header">
          <ha-icon-button class="row-action-btn" label=${t(this._hass, 'back')} @click=${this._closeDetail}>
            <ha-icon icon="mdi:arrow-left"></ha-icon>
          </ha-icon-button>
          <div class="detail-title">
            <span class="detail-name">${name}</span>
            <span class="detail-badge">${t(this._hass, 'overrides_from_default_badge')}</span>
          </div>
        </div>
        <div class="hint">${t(this._hass, 'detail_view_hint')}</div>

        ${orderedSections(this._config?.section_order).map((section) => this._renderDetailSection(section, deviceId))}
      `
    )}`;
  }

  private _renderDetailSection(section: OverviewSection, deviceId: string): TemplateResult {
    // Open where this environment already has settings of its own.
    const hasOverride = Object.keys(this._config?.environments_overrides?.[deviceId]?.[OVERRIDE_KEY[section]] ?? {}).length > 0;
    return html`
      <ha-expansion-panel outlined ?expanded=${hasOverride}>
        <ha-icon slot="leading-icon" icon=${SECTION_ICON[section]}></ha-icon>
        <h3 slot="header">${t(this._hass, DETAIL_SECTION_LABEL_KEY[section])}</h3>
        <div class="content">${this._renderEmbeddedEditor(section, deviceId)}</div>
      </ha-expansion-panel>
    `;
  }

  /** ref() callback for an embedded editor: hass and the flags before
   * setConfig(), so its first render already leaves out what the Overview
   * decides (§3 of docs/architecture.md). It runs again on every render,
   * with the config as it is by then.
   *
   * The editor shows what applies: the card's defaults, the section's over
   * them and, for one environment, its override over those. */
  private _mountEditor(section: OverviewSection, deviceId?: string) {
    return (el?: Element) => {
      if (!el || !this._hass) return;
      const editor = el as unknown as EmbeddableCardEditor<Record<string, unknown>>;
      editor.hass = this._hass;
      editor.cardIsEmbedded = true;
      // One name for every environment's card would mean nothing.
      editor.hideTitle = deviceId === undefined;
      const override = deviceId === undefined ? undefined : this._config?.environments_overrides?.[deviceId];
      editor.setConfig({
        ...CARD_DEFAULTS[section],
        ...sectionSettings(this._config ?? {}, section, override),
        type: CARD_TYPE[section],
        // The Schedules card has no device_id; the list cards' editors take
        // it as the environment they're about.
        ...(section === 'schedules' ? {} : { device_id: deviceId ?? '' })
      });
    };
  }

  /** Saves what an embedded editor emitted as the section's defaults, or as
   * one environment's override. Every field goes through, so one added to a
   * card's editor is saved with nothing to change here.
   *
   * Stops the embedded editor's own config-changed (its own card type,
   * with an empty device_id) from bubbling on to Home Assistant's card
   * dialog, which would otherwise preview that config instead of the
   * Overview's. */
  private _embeddedChanged(section: OverviewSection, deviceId?: string) {
    return (ev: CustomEvent<{ config: Record<string, unknown> }>): void => {
      ev.stopPropagation();
      const defaults = CARD_DEFAULTS[section];
      if (deviceId === undefined) {
        const prefix = `${SECTION_PREFIX[section]}_`;
        const rest = Object.entries(this._config ?? {}).filter(([key]) => !key.startsWith(prefix));
        const saved = Object.entries(fieldsToSave(ev.detail.config, defaults, defaults)).map(([key, value]) => [`${prefix}${key}`, value]);
        this._config = Object.fromEntries([...rest, ...saved]) as unknown as DockhandOverviewCardConfig;
        fireEvent(this, 'config-changed', { config: this._config });
        return;
      }
      const shared = { ...defaults, ...sectionSettings(this._config ?? {}, section, undefined) };
      this._saveOverride(deviceId, OVERRIDE_KEY[section], fieldsToSave(ev.detail.config, shared, defaults));
    };
  }

  /** One section's override for one environment, leaving no empty objects
   * behind once the last one is cleared. */
  private _saveOverride(deviceId: string, key: keyof EnvironmentOverride, value: Record<string, unknown>): void {
    const overrides: Record<string, EnvironmentOverride> = { ...(this._config?.environments_overrides ?? {}) };
    const environment: EnvironmentOverride = { ...(overrides[deviceId] ?? {}), [key]: value };
    if (Object.keys(value).length === 0) delete environment[key];
    if (Object.keys(environment).length > 0) overrides[deviceId] = environment;
    else delete overrides[deviceId];
    this._updateConfig({ environments_overrides: Object.keys(overrides).length > 0 ? overrides : undefined });
  }

  private _closeDetail = (ev: Event): void => {
    ev.stopPropagation();
    this._editingDeviceId = undefined;
  };

  private _sectionMoved(ev: CustomEvent<{ oldIndex: number; newIndex: number }>): void {
    ev.stopPropagation();
    const newOrder = orderedSections(this._config?.section_order);
    const [moved] = newOrder.splice(ev.detail.oldIndex, 1);
    newOrder.splice(ev.detail.newIndex, 0, moved);
    this._updateConfig({ section_order: newOrder });
  }

  /** A patch key set to `undefined` removes that key. */
  private _updateConfig(partial: Partial<DockhandOverviewCardConfig>): void {
    if (!this._config) return;
    this._config = stripUndefinedKeys({ ...this._config, ...partial }) as DockhandOverviewCardConfig;
    fireEvent(this, 'config-changed', { config: this._config });
  }
}

customElements.define('dockhand-overview-card-editor', DockhandOverviewCardEditor);
