import { css } from 'lit';

/**
 * Styles shared by every card (editors have editor-styles.ts). Spacing that
 * falls on Home Assistant's --ha-space-* scale uses its tokens, with
 * today's value as the fallback; the values between are this repo's own.
 */
export const sharedStyles = css`
  :host {
    /*
     * Customization hooks — see docs/styling.md. These are the only
     * values a theme is expected to override; layout/spacing/typography
     * are left as plain CSS and are card_mod's job, not a theme's.
     */
    --dockhand-accent-color: var(--primary-color);
    --dockhand-status-ok-color: var(--success-color, #43a047);
    --dockhand-status-off-color: var(--secondary-text-color, #727272);
    --dockhand-status-warn-color: var(--warning-color, #ffa600);
    --dockhand-status-error-color: var(--error-color, #db4437);
    --dockhand-status-info-color: var(--info-color, #039be5);
    /* Dockhand's four severity levels (red, orange, yellow, blue) on HA's
     * status colors, so a theme's colors carry through. HA has no color
     * between error and warning, so high is the two mixed evenly. */
    --dockhand-severity-critical-color: var(--dockhand-status-error-color);
    --dockhand-severity-high-color: color-mix(in srgb, var(--dockhand-status-error-color) 50%, var(--dockhand-status-warn-color));
    --dockhand-severity-medium-color: var(--dockhand-status-warn-color);
    --dockhand-severity-low-color: var(--dockhand-status-info-color);
    /*
     * The same colors for text. They default to the colors themselves, all
     * of which come from Home Assistant's theme, so the cards match the rest
     * of HA; a theme that needs more contrast for words can set these
     * without changing icons.
     */
    --dockhand-accent-text-color: var(--dockhand-accent-color);
    --dockhand-status-ok-text-color: var(--dockhand-status-ok-color);
    --dockhand-status-warn-text-color: var(--dockhand-status-warn-color);
    --dockhand-status-error-text-color: var(--dockhand-status-error-color);
    --dockhand-status-info-text-color: var(--dockhand-status-info-color);
    --dockhand-severity-critical-text-color: var(--dockhand-severity-critical-color);
    --dockhand-severity-high-text-color: var(--dockhand-severity-high-color);
    --dockhand-severity-medium-text-color: var(--dockhand-severity-medium-color);
    --dockhand-severity-low-text-color: var(--dockhand-severity-low-color);
  }

  ha-card {
    padding: var(--ha-space-4, 16px);
    overflow: hidden;
    /* The default for everything, so secondary text is only what's meant
     * to be quieter (a host under a name, an inactive state). */
    color: var(--primary-text-color);
  }
  /* Not .group-header, which labels a group of rows within a card. */
  .card-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--ha-space-2, 8px);
    font-weight: 500;
    font-size: var(--ha-font-size-m, 14px);
  }
  .card-badge {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border-radius: 8px;
    background: rgb(from var(--dockhand-accent-color) r g b / 0.1);
    flex-shrink: 0;
  }
  .card-badge ha-icon {
    color: var(--dockhand-accent-color);
  }
  /* The foundational shape for any card's own "left group" — a header's
   * icon-badge + name, or a list row's own leading icon + name/pill —
   * flex, explicitly vertically centered rather than relying on
   * flexbox's own default (stretch), plus the standard 8px gap every
   * current usage needs. min-width: 0 lets a child (a name) shrink and
   * truncate when space is tight. */
  .row-left {
    display: flex;
    align-items: center;
    gap: var(--ha-space-2, 8px);
    min-width: 0;
  }
  /* A header's icon groups are apart from .row-left/.row-right because an
   * icon there is a 32px button around a 24px glyph: 4px of invisible
   * padding on every side, so two of them with no gap already have the
   * standard 8px between their glyphs. */
  .header-left,
  .header-right {
    display: flex;
    align-items: center;
  }
  .header-left {
    gap: var(--ha-space-2, 8px);
    min-width: 0;
  }
  /* The Environment card's connection-type icon, the one icon button on
   * the left: takes back its 4px of invisible padding on each side, so the
   * glyph sits the standard 8px from its neighbors. */
  .header-left .header-icon {
    margin: 0 -4px;
  }
  /* Icon buttons bring their own 4px a side: 8px between glyphs. */
  .header-right {
    gap: 0;
    flex-shrink: 0;
  }
  /* A pill has no invisible padding, so beside an icon button it needs the
   * missing 4px. */
  .header-right .label-pill {
    margin-right: 4px;
  }
  /* The one prominent value of a card, with more room than a row, so it's
   * left out of the context padding (.body > *) below. */
  .hero-row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--ha-space-2, 8px);
    padding-top: 12px;
    padding-bottom: 12px;
    font-size: var(--ha-font-size-2xl, 24px);
    font-weight: 600;
  }
  /* One line of text that's cut with an ellipsis rather than wrapping. */
  .truncate {
    line-height: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .card-subheader {
    color: var(--secondary-text-color);
    font-size: var(--ha-font-size-xs, 10px);
    font-weight: 400;
    display: block;
  }
  /* Added to a .header-icon whose link is on but has no address to go to,
   * so it doesn't look the same as the link being off. */
  .header-icon.link-unavailable {
    cursor: default;
    opacity: 0.5;
    color: var(--secondary-text-color);
  }
  /* A header action that stands out and carries text beside its icon (the
   * Updates card's Update all): always filled, and as wide as its text
   * where the other header icons are 32px squares filled only on hover. */
  .header-icon.filled {
    width: auto;
    height: 32px;
    padding: 0 var(--ha-space-3, 12px);
    gap: var(--ha-space-1, 4px);
    background: var(--dockhand-accent-color);
    color: var(--text-primary-color, white);
    font-size: var(--ha-font-size-s, 12px);
    font-weight: 500;
  }
  /* RowFitController: the button's text would leave the card's name next to
   * nothing, so its icon and tooltip say it. */
  .card-header.compact-action .button-text {
    display: none;
  }
  .header-icon.filled:hover {
    opacity: 0.85;
  }
  .header-icon.filled.link-unavailable {
    opacity: 0.5;
  }
  /* Its padding is visible, so it needs the missing 4px as a pill does. */
  .header-right .header-icon.filled {
    margin-left: 4px;
  }
  /* In-flight state for a header button (renderIcon's busy option): a
   * plain CSS ring in the icon's own color and footprint, so the button
   * doesn't shift size, rather than rotating the button's own icon.
   * Deliberately not HA's own <ha-spinner>: it's an internal element a
   * custom card can't rely on being registered on every dashboard. */
  @keyframes dockhand-spin {
    to {
      transform: rotate(360deg);
    }
  }
  .spinner {
    box-sizing: border-box;
    width: calc(var(--mdc-icon-size, 24px) * 0.75);
    height: calc(var(--mdc-icon-size, 24px) * 0.75);
    margin: calc(var(--mdc-icon-size, 24px) * 0.125);
    border: 2px solid rgb(from currentColor r g b / 0.25);
    border-top-color: currentColor;
    border-radius: 50%;
    animation: dockhand-spin 0.8s linear infinite;
    flex-shrink: 0;
  }
  @media (prefers-reduced-motion: reduce) {
    .spinner {
      animation-duration: 2.4s;
    }
  }
  .body {
    display: flex;
    flex-direction: column;
  }
  /* The spacing between rows: every child of a container has 4px of padding
   * above and below, so neighbors are 8px apart with no gap set anywhere,
   * and a clickable row has the padding its highlight wants. .list has no
   * box of its own, so its children are named here too.
   *
   * Left out: .section and .grid-2, which give their own children this
   * padding and would double it; .divider and .hero-row, which set their
   * own and would lose to this more specific selector. */
  .body > *:not(.section):not(.grid-2):not(.divider):not(.hero-row):not(.list),
  .section > *,
  .list > *,
  .grid-2 > * {
    padding-top: 4px;
    padding-bottom: 4px;
  }
  /* Two self-contained items side by side (network and disk I/O, the
   * Environment card's resource counts). PairGridController adds .stacked,
   * one per line, to every pair at once when an item doesn't fit in half
   * the width, so the columns stay aligned. */
  .grid-2 {
    display: grid;
    grid-template-columns: 1fr 1fr;
    column-gap: var(--ha-space-4, 16px);
  }
  .grid-2.stacked {
    grid-template-columns: 1fr;
  }
  .clickable {
    cursor: pointer;
    outline: none;
    border-radius: 6px;
  }
  /* Not while the pointer is over something clickable inside it: only what
   * the click would land on is highlighted. */
  .clickable:hover:not(:has(.clickable:hover)) {
    background: rgb(from var(--primary-color) r g b / 0.08);
    opacity: 0.8;
  }
  /* A truncated name that's clickable clips its text to its rounded
   * corner too, cutting off a glyph sitting in it (the tail of a "p" at
   * the start of a name). Room inside, taken back outside, keeps the text
   * where it was and puts the corners clear of it; the hover background
   * reaches a little past the text. */
  .clickable.truncate {
    padding: 2px 4px;
    margin: -2px -4px;
  }
  /* A whole card as the target keeps the card's own corners. */
  ha-card.clickable {
    border-radius: var(--ha-card-border-radius, 12px);
  }
  .clickable:focus-visible {
    outline: 2px solid var(--primary-color);
    outline-offset: 2px;
  }
  /* The keyboard/screen-reader button inside a row (or card) that's also
   * clickable as a whole with the mouse. Making the whole row the button
   * would nest the row's own badge buttons inside it, which assistive
   * technology can't reach — so the row stays a plain click target and
   * this part of it is the button, beside the badges rather than around. */
  .row-target {
    outline: none;
    border-radius: 6px;
  }
  .row-target:focus-visible {
    outline: 2px solid var(--primary-color);
    outline-offset: 2px;
  }
  /* A 32px target around an icon at Home Assistant's own 24px. */
  .header-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    flex-shrink: 0;
  }
  .header-icon.ok {
    color: var(--dockhand-status-ok-color);
  }
  .header-icon.warn {
    color: var(--dockhand-status-warn-color);
  }
  .header-icon.error {
    color: var(--dockhand-status-error-color);
  }
  .header-icon.accent {
    color: var(--dockhand-accent-color);
  }
  .header-icon.neutral {
    color: var(--secondary-text-color);
  }
  .label-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--ha-space-2, 8px);
  }
  /* The pill of every small rounded label (types, tags, environments), in
   * Home Assistant's pill radius, as its automation editor's chips are.
   * Only the colors differ, set inline for the user's own label colors. */
  .label-pill {
    display: inline-flex;
    align-items: center;
    gap: var(--ha-space-1, 4px);
    padding: 2px 8px;
    min-height: 12px;
    border-radius: var(--ha-border-radius-pill, 9999px);
    font-size: var(--ha-font-size-s, 12px);
    line-height: 1;
    font-weight: 500;
    background: var(--divider-color);
    flex-shrink: 0;
  }
  /* A line of pills (a card's labels, a stack's containers) wraps, and one
   * wider than the whole line cuts its text rather than leave the card. The
   * padding, taken back by the margin, is room for a g's tail, which the
   * line height of 1 would clip. */
  .label-row > .label-pill {
    box-sizing: border-box;
    max-width: 100%;
  }
  .label-pill > .truncate {
    padding-block: 0.15em;
    margin-block: -0.15em;
  }
  /* .row ha-icon (16px, further down) would otherwise win for a pill
   * inside a row and make it taller than the row's own icon. */
  .label-pill ha-icon,
  .row .label-pill ha-icon {
    --mdc-icon-size: 12px;
  }
  /* A message in place of a card's content (an entity missing, nothing to
   * show, all up to date), at Home Assistant's ordinary text and icon
   * sizes: it's the card's content, not an aside. */
  .card-message {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--ha-space-2, 8px);
    min-width: 0;
  }
  .card-message span {
    min-width: 0;
    overflow-wrap: break-word;
  }
  .card-message ha-icon {
    flex-shrink: 0;
  }
  .card-message.warn {
    color: var(--dockhand-status-warn-text-color);
  }
  .card-message.error {
    color: var(--dockhand-status-error-text-color);
  }
  /* A section's title (with an icon) and a group of rows' label. */
  .section-title,
  .group-header {
    font-size: var(--ha-font-size-s, 12px);
    font-weight: 500;
    line-height: 1;
  }
  .section-title {
    display: flex;
    align-items: center;
    gap: var(--ha-space-1, 4px);
  }
  .section-title-value {
    margin-left: auto;
    font-weight: 500;
  }
  /* The name over a column of cards (the Overview's environments), one size
   * above .card-header since it names everything beneath it. */
  .column-title {
    padding: 0 4px;
    font-size: var(--ha-font-size-l, 16px);
    font-weight: 500;
    line-height: 1.2;
  }
  .bar-track {
    height: 6px;
    border-radius: 3px;
    background: var(--divider-color);
    overflow: hidden;
  }
  /* A line and its bar or chart, closer together than rows are. */
  .stacked-pair {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    overflow: hidden;
  }
  .bar-fill {
    height: 100%;
    border-radius: 3px;
    transition: width 0.3s ease;
  }
  .bar-fill.ok {
    background: var(--dockhand-status-ok-color);
  }
  .bar-fill.warn {
    background: var(--dockhand-status-warn-color);
  }
  .bar-fill.error {
    background: var(--dockhand-status-error-color);
  }

  /* A list card's rows. .list has no box of its own: its rows are laid out
   * by .row (name on the left, details on the right) and get the standard
   * context padding through .list > *. .list.aligned, below, lines the
   * details up in columns instead. */
  .list {
    display: contents;
  }
  /* .list.aligned (renderAlignedList() in aligned-list.ts): the row details
   * on the right line up in columns down the whole list. The card sets the columns: the name
   * side, then one per detail shown that some row has, each as wide as its
   * widest value (auto). Rows take the list's columns (subgrid) and keep a
   * cell in every column, empty when they have nothing for it; group
   * headers and dividers span them all. */
  .list.aligned {
    display: grid;
    column-gap: var(--ha-space-2, 8px);
  }
  /* When even the name's minimum doesn't fit beside the columns
   * (RowFitController), the list scrolls sideways and the controls stay at
   * its right edge, over the rest, as in Dockhand's own tables. */
  .list.aligned.overflowing {
    overflow-x: auto;
    overscroll-behavior-x: contain;
  }
  .list.aligned.overflowing > .row > .row-actions {
    position: sticky;
    right: 0;
    background: var(--ha-card-background, var(--card-background-color, #fff));
    box-shadow: calc(-1 * var(--ha-space-2, 8px)) 0 0 var(--ha-card-background, var(--card-background-color, #fff));
  }
  /* Its rows carry the context padding (.list > *), not the list. */
  .section > .list.aligned {
    padding-top: 0;
    padding-bottom: 0;
  }
  .list.aligned > * {
    grid-column: 1 / -1;
  }
  .list.aligned > .divider {
    padding: 0;
  }
  .list.aligned > .row {
    display: grid;
    grid-template-columns: subgrid;
  }
  /* The name side fills its column and no more (a flex row's margin-right:
   * auto for controls, below, would size it to its content here). */
  .list.aligned > .row > .row-left {
    margin-right: 0;
  }
  /* The name side's pills follow the name rather than the name filling
   * its column and pushing them to its far end. */
  .list.aligned > .row > .row-left .item-name {
    flex-grow: 0;
    flex-basis: auto;
  }
  /* Right-aligned instead: the Containers card's updates column (a newer
   * tag, then the update, icons only), so a row with just one lines up
   * with the others' last, and the Updates card's version text. */
  .list.aligned > .row > .cell.end {
    justify-content: flex-end;
  }
  /* Left-aligned, so the icons of a column line up. */
  .list.aligned > .row > .cell {
    display: flex;
    align-items: center;
    justify-content: flex-start;
    gap: var(--ha-space-2, 8px);
    line-height: 1;
  }
  /* The state at the top of a Container or Stack card, sized by .hero-row. */
  .hero-word {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    /* No invisible space around this size of text beside plain rows. */
    line-height: 1;
  }
  /* Each card maps its states to these with a lookup table
   * (STACK_STATUS_CLASS and CONTAINER_STATE_CLASS in const.ts). */
  .hero-word.ok {
    color: var(--dockhand-status-ok-text-color);
  }
  .hero-word.warn {
    color: var(--dockhand-status-warn-text-color);
  }
  .hero-word.error {
    color: var(--dockhand-status-error-text-color);
  }
  .hero-word.info {
    color: var(--dockhand-status-info-text-color);
  }
  .hero-word.neutral {
    color: var(--secondary-text-color);
  }
  /* One line of data: .row-left on one side, its value on the other. */
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--ha-space-2, 8px);
    font-size: var(--ha-font-size-s, 12px);
  }
  /* Where a label and its value don't fit side by side (large text, a long
   * translation), the value goes on a line of its own, still on the right.
   * One made of parts (fit-parts.ts) drops parts instead. */
  .row:has(> .row-icon + .row-right:last-child:not(.fit-parts)) {
    flex-wrap: wrap;
    row-gap: var(--ha-space-1, 4px);
  }
  .row > .row-icon + .row-right:last-child:not(.fit-parts) {
    margin-left: auto;
  }
  /* An icon with a label or a value beside it, in one of the status colors
   * below. A card maps its own states to those with a lookup table
   * (HEALTH_STATUS_CLASS in const.ts), not another modifier. */
  .row-icon {
    display: flex;
    align-items: center;
    gap: var(--ha-space-1, 4px);
    flex-shrink: 0;
    line-height: 1;
  }
  /* The one icon size of every row, in or out of a .row-icon. */
  .row-icon ha-icon,
  .row-icon ha-state-icon,
  .row ha-icon,
  .row ha-state-icon {
    --mdc-icon-size: 16px;
    flex-shrink: 0;
  }
  .row-icon.ok {
    color: var(--dockhand-status-ok-color);
  }
  .row-icon.warn {
    color: var(--dockhand-status-warn-color);
  }
  .row-icon.error {
    color: var(--dockhand-status-error-color);
  }
  .row-icon.info {
    color: var(--dockhand-status-info-color);
  }
  .row-icon.accent {
    color: var(--dockhand-accent-color);
  }
  .row-icon.neutral {
    color: var(--secondary-text-color);
  }
  /* What a row or a card header has on its right. */
  .row-right {
    display: flex;
    align-items: center;
    gap: var(--ha-space-2, 8px);
    flex-shrink: 0;
    line-height: 1;
  }
  /* A list row's controls (Controls, under Row details): two fixed 16px slots, the same
   * on every row, so controls line up down the card and the values before
   * them do too. A row-icon is 16px (below). */
  .row-actions {
    display: grid;
    grid-template-columns: repeat(var(--row-control-slots, 2), 16px);
    column-gap: var(--ha-space-2, 8px);
    align-items: center;
    flex-shrink: 0;
    line-height: 1;
  }
  /* With a third part, .row's space-between would also open a gap before
   * the actions column; the free space goes after the left part instead,
   * so the values sit against the column on every row. */
  .row:has(> .row-actions) > .row-left {
    margin-right: auto;
  }
  /* How many rows a list card's filters hide: quiet, under the list. */
  .filtered-note {
    color: var(--secondary-text-color);
    font-size: var(--ha-font-size-s, 12px);
    text-align: center;
  }
  /* See renderFitParts (fit-parts.ts): pieces that don't fit wrap onto a
   * second line that the one-line height hides. Unlike a plain .row-right it
   * may shrink, which is what makes the wrapping happen. */
  .fit-parts {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    align-items: center;
    column-gap: 0.3em;
    row-gap: 0;
    min-width: 0;
    flex-shrink: 1;
    height: 1lh;
    overflow: hidden;
    white-space: nowrap;
  }
  /* A row's name, in the card's default text color like its value. */
  .item-name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    line-height: 1;
  }
  /* A row's Dockhand tags give way before its name: the name keeps its
   * whole width (any shrinking at all, even a fraction of a pixel, shows
   * an ellipsis) up to the full row, and the tags take what's left,
   * clipping the last pills when the row is narrow. */
  .row-left:has(.tag-pills) .item-name {
    flex: 0 0 auto;
    max-width: 100%;
  }
  /* With the tags left out, the name gives way after all. */
  .row.no-tags .row-left:has(.tag-pills) .item-name {
    flex-shrink: 1;
  }
  /* Where a container's tag comes from (containerTags()): its own is
   * filled, its stack's is outlined, one on both is filled and outlined.
   * An inset ring keeps every pill the same size, and its colour follows
   * the pill's text, so it's never the fill's own colour. */
  .tag-pill.from-stack {
    background: transparent;
    box-shadow: inset 0 0 0 1px currentColor;
  }
  .tag-pill.also-stack {
    box-shadow: inset 0 0 0 1px currentColor;
  }
  .tag-pills {
    display: flex;
    gap: var(--ha-space-1, 4px);
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
  }
  /* RowFitController (row-fit.ts): on a row too narrow for them, the tags
   * fold into one pill with their count before the name gets cut, and the
   * name's other pills give way before it's cut short. */
  .tag-summary {
    display: none;
    flex-shrink: 0;
  }
  .row.compact-tags .tag-pills,
  .row.no-tags .tag-pills,
  .row.no-labels .name-label {
    display: none;
  }
  .row.compact-tags .tag-summary {
    display: inline-flex;
  }
  /* Icon and count pairs (the Environment card's containers, the Schedules
   * card's results), spread over the width by flex, which needs no column
   * count kept in step with how many a card shows. Those that don't fit go
   * on a second line. */
  .stats-row {
    flex-wrap: wrap;
  }
  .stats-row .stat {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--ha-space-1, 4px);
    line-height: 1;
    white-space: nowrap;
  }
  /* The line between two blocks of content. Margin, not padding: padding
   * would only add space below the border. With the 4px of each neighbor
   * it's 8px from both. */
  .divider {
    margin: 4px 0;
    padding-top: 0;
    padding-bottom: 0;
    border-top: 1px solid var(--divider-color);
  }
  .divider:first-child {
    display: none;
  }
  .section {
    display: flex;
    flex-direction: column;
  }
  /* Sentence case, as every other header here. */
  .group-header {
    letter-spacing: 0.03em;
    padding-left: 4px;
    padding-right: 4px;
    margin-bottom: 6px;
  }
  /* One card-level message on a wash of its status color (environment
   * health, no vulnerabilities). It informs; real actions are header icons
   * with .filled (docs/architecture.md §17). */
  .status-banner {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--ha-space-2, 8px);
    margin: 4px 0;
    padding: 4px 8px;
    border-radius: var(--ha-border-radius-pill, 9999px);
    font-size: var(--ha-font-size-s, 12px);
    font-weight: 500;
  }
  /* One icon size for section titles, stat rows and status banners
   * (and the modifier classes layered on .status-banner). */
  .section-title ha-icon,
  .stats-row .stat ha-icon,
  .status-banner ha-icon {
    --mdc-icon-size: 16px;
  }
  .status-banner.ok {
    background: rgb(from var(--dockhand-status-ok-color) r g b / 0.12);
    color: var(--dockhand-status-ok-text-color);
  }
  .status-banner.warn {
    background: rgb(from var(--dockhand-status-warn-color) r g b / 0.12);
    color: var(--dockhand-status-warn-text-color);
  }
  .status-banner.error {
    background: rgb(from var(--dockhand-status-error-color) r g b / 0.12);
    color: var(--dockhand-status-error-text-color);
  }
  .status-banner.accent {
    background: rgb(from var(--dockhand-accent-color) r g b / 0.12);
    color: var(--dockhand-accent-text-color);
  }
`;
