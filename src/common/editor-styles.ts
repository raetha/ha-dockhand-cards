import { css } from 'lit';

/**
 * Shared styles for the hand-built pieces of this repo's editors — the
 * parts `<ha-form>` doesn't render, not the form fields themselves.
 * Seven of eight editors build their config UI from a `<ha-form>` schema
 * now (see docs/architecture.md); this file's classes are what's left
 * around that: empty-state rows, environment-filter pickers, sortable
 * lists, and similar structure `<ha-form>` has no equivalent for.
 *
 * Text sizing uses HA's own --ha-font-size-* design tokens (confirmed
 * against HA frontend source — hui-heading-badges-editor's own secondary/
 * description text uses exactly --ha-font-size-s) rather than hand-picked
 * em ratios. This isn't just cosmetic parity: HA's accessibility text-size
 * setting (--ha-font-size-scale) only propagates through these tokens, not
 * through a plain em value computed off the fixed 14px document root, so a
 * hand-picked em ratio silently stops scaling with a user's own HA text-size
 * preference where the real tokens keep tracking it.
 */
export const editorFormStyles = css`
  .row {
    margin-bottom: var(--ha-space-3, 12px);
  }
  /* Only affects ha-select/ha-input elements this component renders
   * directly in its own template (e.g. the environment-filter pickers in
   * Container/Stack card editors) — shadow DOM encapsulation means this
   * can't reach a select/input HA's own <ha-form> renders internally in
   * its own shadow root, which is expected, not a gap to fix. */
  ha-select,
  ha-input {
    display: block;
    width: 100%;
  }
  .hint {
    font-size: var(--ha-font-size-s, 12px);
    color: var(--secondary-text-color);
    margin-top: var(--ha-space-1, 4px);
  }
  /* <ha-form> has no margin of its own. Doesn't matter for the seven
   * editors with exactly one <ha-form> — the dialog/panel around them
   * already has its own bottom padding — but the Schedules editor splits
   * fields across multiple <ha-form> calls with a hand-rolled section
   * (environment order/selection) conditionally rendered between two of
   * them. Without this, when that section doesn't render, the two forms
   * sit directly adjacent with zero gap between them, while sections that
   * *do* render between them get var(--ha-space-4) from the explicit
   * margin sortableRowStyles puts on ha-expansion-panel itself (confirmed
   * against HA frontend source: the component has no margin of its own
   * either — both need an explicit rule for the same reason) — an
   * inconsistency depending on which fields happen to be visible. Same
   * token as that rule, not just the same current value, so the two stay
   * in sync automatically if it's ever revisited. */
  ha-form {
    display: block;
    margin-bottom: var(--ha-space-4, 16px);
  }
  /* The header of a card's own settings, opened from a list (the Overview
   * card's sections and environments, the dashboard's cards): a back
   * button, the name, and anything beside it. */
  .detail-header {
    display: flex;
    align-items: center;
    gap: var(--ha-space-2, 8px);
    margin-bottom: var(--ha-space-1, 4px);
  }
  .detail-title {
    display: flex;
    align-items: center;
    gap: var(--ha-space-2, 8px);
    min-width: 0;
    flex: 1;
  }
  .detail-name {
    font-size: var(--ha-font-size-l, 16px);
    font-weight: var(--ha-font-weight-medium, 500);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

/**
 * Drag-to-reorder and eye-icon-to-hide row lists, with HA's own
 * `<ha-sortable>`: every editor's environment, section and badge lists.
 */
export const sortableRowStyles = css`
  ha-expansion-panel {
    /* It has none of its own; the same as between forms (above). */
    margin: var(--ha-space-4, 16px) 0;
  }
  /* As Home Assistant's own ha-form-expandable pads its content, for the
   * panels built by hand. */
  ha-expansion-panel .content {
    padding: 12px;
  }
  /* The panel's own header style, whatever element is the header, as in
   * Home Assistant's editors (config-elements-style.ts). */
  ha-expansion-panel > *[slot='header'] {
    margin: 0;
    font-size: inherit;
    font-weight: inherit;
  }
  /* Spaced as Home Assistant's own list of badges in an editor
   * (hui-heading-badges-editor.ts), with its tokens. */
  .order-list {
    display: flex;
    flex-direction: column;
    gap: var(--ha-space-2, 8px);
  }
  .order-row {
    display: flex;
    align-items: center;
    gap: var(--ha-space-2, 8px);
  }
  /* A hidden entry's name stays readable, since it's what you'd show
   * again: the secondary text color, 4.5:1 or better in Home Assistant's
   * themes. Only the handle fades. */
  .order-row.hidden .order-name {
    color: var(--secondary-text-color);
  }
  .order-row.hidden .order-handle {
    opacity: 0.5;
  }
  .order-handle {
    cursor: grab;
    color: var(--secondary-text-color);
  }
  .order-handle.disabled {
    cursor: default;
    opacity: 0.3;
  }
  .order-name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .row-actions {
    display: flex;
    align-items: center;
    /* The button's height, with or without a button in the row. */
    min-height: var(--ha-space-9, 36px);
  }
  .row-action-btn {
    --ha-icon-button-size: var(--ha-space-9, 36px);
    color: var(--secondary-text-color);
  }
  .bulk-actions {
    display: flex;
    align-items: center;
    gap: var(--ha-space-2, 8px);
    padding: 0 var(--ha-space-1, 4px) var(--ha-space-2, 8px);
    font-size: var(--ha-font-size-s, 12px);
  }
  .bulk-actions-sep {
    color: var(--divider-color);
  }
  /* A plain <button>, not <ha-icon-button>/<mwc-button> — this is closer
   * to a text link (HA's own "select all"/"clear" affordances in similar
   * contexts, e.g. entity pickers, read the same way) than a full-weight
   * action button, and doesn't need Material's ripple/elevation for
   * something this lightweight. */
  .link-btn {
    background: none;
    border: none;
    padding: 0;
    margin: 0;
    color: var(--primary-color);
    cursor: pointer;
    font: inherit;
    font-size: inherit;
  }
  .link-btn:hover {
    text-decoration: underline;
  }
`;
