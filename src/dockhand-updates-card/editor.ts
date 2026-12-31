import { LitElement, html, type TemplateResult } from 'lit';
import { state, property } from 'lit/decorators.js';
import { fireEvent, type LovelaceCardEditor } from 'custom-card-helpers';
import type { HaFormSchema } from '../common/ha-form-types';

import type { HomeAssistant } from '../common/ha-types';
import { getEnvironmentDevices, getRepresentativeEntityId } from '../common/device-utils';
import { cardNameFieldSchema, dropDefaultName, showCardName } from '../common/card-name';
import { stripUndefinedKeys } from '../common/config-utils';
import { t } from '../common/i18n-editor';
import { sortableRowStyles, editorFormStyles } from '../common/editor-styles';
import { resolveIncludedOrdered } from '../common/environment-scope';
import { renderEnvironmentOrderSection } from '../common/environment-scope-editor';
import { updateVisibility } from '../common/updates-visibility';
import type { DockhandUpdatesCardConfig } from './types';
import { UPDATES_FILTER_FIELDS, renderFiltersForm } from '../common/filters-editor';

export class DockhandUpdatesCardEditor extends LitElement implements LovelaceCardEditor {
  static styles = [sortableRowStyles, editorFormStyles];

  @state() private _config?: DockhandUpdatesCardConfig;
  @state() private _hass?: HomeAssistant;
  @property({ type: Boolean }) cardIsEmbedded = false;
  /** Set by the Dockhand dashboard's settings: the dashboard chooses the
   * environments, so the editor leaves its Environments section out, but
   * the card still spans several (unlike cardIsEmbedded). */
  @property({ type: Boolean }) scopeFixed = false;
  /** See DockhandEnvironmentCardEditor's identical property: set only by
   * Overview's global-defaults view, where one name shared by every
   * environment's card has no meaning. */
  @property({ type: Boolean }) hideTitle = false;

  set hass(hass: HomeAssistant) {
    this._hass = hass;
  }

  setConfig(config: DockhandUpdatesCardConfig): void {
    this._config = config;
  }

  private _rootSchema(): HaFormSchema[] {
    if (this.cardIsEmbedded) return [];
    return [
      {
        name: 'group_by',
        default: 'environment',
        selector: {
          select: {
            mode: 'dropdown',
            options: [
              { value: 'none', label: t(this._hass, 'group_by_none') },
              { value: 'environment', label: t(this._hass, 'group_by_environment') }
            ]
          }
        }
      }
    ];
  }

  private _contentSchema(): HaFormSchema[] {
    return [
      {
        name: 'content',
        type: 'expandable',
        flatten: true,
        icon: 'mdi:text-short',
        title: t(this._hass, 'content_section_heading'),
        schema: [
          ...(this.hideTitle ? [] : [cardNameFieldSchema(this._representativeEntityId())]),
          { name: 'hide_when_no_updates', default: false, selector: { boolean: {} } }
        ]
      }
    ];
  }

  private _representativeEntityId(): string | undefined {
    if (!this._hass || !this._config) return undefined;
    const devices = getEnvironmentDevices(this._hass);
    const included = resolveIncludedOrdered(devices, this._config.environments_order, this._config.exclude_device_ids);
    return included[0] ? getRepresentativeEntityId(this._hass, included[0].deviceId) : undefined;
  }

  protected render(): TemplateResult {
    if (!this._hass || !this._config) return html``;

    const devices = getEnvironmentDevices(this._hass);
    const rootSchema = this._rootSchema();

    return html`
      ${rootSchema.length > 0
        ? html`
            <ha-form
              .hass=${this._hass}
              .data=${{ ...showCardName(this._config), group_by: this._config.group_by ?? 'environment' }}
              .schema=${rootSchema}
              .computeLabel=${this._computeLabel}
              @value-changed=${this._valueChanged}
            ></ha-form>
          `
        : html``}

      ${renderEnvironmentOrderSection({
        hass: this._hass,
        headingKey: 'label_environments',
        hintKey: 'order_list_hint',
        icon: 'mdi:web',
        order: this._config.environments_order,
        excluded: this._config.exclude_device_ids,
        hidden: this.cardIsEmbedded || this.scopeFixed,
        showExcludeToggle: true,
        allowReorder: true,
        onMoved: (order) => this._updateConfig({ environments_order: order }),
        onToggleExcluded: (deviceId, nowExcluded) => {
          const current = this._config?.exclude_device_ids ?? [];
          const next = nowExcluded ? [...current, deviceId] : current.filter((id) => id !== deviceId);
          this._updateConfig({ exclude_device_ids: next });
        },
        onSolo: (deviceId) => {
          this._updateConfig({ exclude_device_ids: devices.filter((d) => d.deviceId !== deviceId).map((d) => d.deviceId) });
        },
        onSelectAll: () => this._updateConfig({ exclude_device_ids: [] }),
        onClearAll: () => this._updateConfig({ exclude_device_ids: devices.map((d) => d.deviceId) })
      })}

      ${renderFiltersForm(this._hass, UPDATES_FILTER_FIELDS, this._config, (patch) => this._updateConfig(patch))}

      <ha-form
        .hass=${this._hass}
        .data=${showCardName(this._config)}
        .schema=${this._contentSchema()}
        .computeLabel=${this._computeLabel}
        .computeHelper=${this._computeHelper}
        @value-changed=${this._valueChanged}
      ></ha-form>
    `;
  }

  /** See DockhandStacksCardEditor's identical method for the full
   * reasoning — see common/config-utils.ts's stripUndefinedKeys. */
  private _updateConfig(patch: Partial<DockhandUpdatesCardConfig>): void {
    if (!this._config) return;
    this._applyValueChange({ ...this._config, ...patch });
  }

  private _computeLabel = (schema: HaFormSchema): string => {
    switch (schema.name) {
      case 'group_by':
        return t(this._hass, 'group_by_label');
      case 'name':
        return t(this._hass, 'title_override');
      case 'hide_when_no_updates':
        return t(this._hass, 'hide_when_no_updates_override');
      default:
        return schema.name;
    }
  };

  private _computeHelper = (schema: HaFormSchema): string => {
    // The card is fully removed when hidden (Home Assistant's own card
    // visibility condition), not just emptied — worth saying since it's
    // not obvious from the toggle's own label.
    if (schema.name === 'hide_when_no_updates') return t(this._hass, 'hide_when_no_updates_helper');
    return '';
  };

  /** Saves a change, with `visibility:` rebuilt for hide_when_no_updates and
   * the environments now included: Home Assistant hides a card by that, and
   * gives its space to the cards after it (docs/architecture.md §9). */
  private _applyValueChange(next: DockhandUpdatesCardConfig): void {
    // The Overview hides its Updates cards itself, since `visibility:`
    // doesn't reach a card inside another.
    const visibility =
      this.cardIsEmbedded || !this._hass
        ? undefined
        : updateVisibility(
            this._hass,
            next.visibility,
            next.hide_when_no_updates ? resolveIncludedOrdered(getEnvironmentDevices(this._hass), next.environments_order, next.exclude_device_ids).map((d) => d.deviceId) : undefined
          );
    this._config = stripUndefinedKeys({ ...next, visibility }) as DockhandUpdatesCardConfig;
    fireEvent(this, 'config-changed', { config: this._config });
  }

  private _valueChanged(ev: CustomEvent<{ value: DockhandUpdatesCardConfig }>): void {
    this._applyValueChange(dropDefaultName({ ...ev.detail.value }));
  }
}

customElements.define('dockhand-updates-card-editor', DockhandUpdatesCardEditor);
