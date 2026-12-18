import { css, html, nothing, type TemplateResult } from 'lit';
import { onKeydownActivate } from './icon';

export type ListLayout = 'rows' | 'chips';

/** A list item's state as a chip: the same icon and status color its row
 * shows. */
export interface ChipLook {
  icon: string;
  cls: 'ok' | 'warn' | 'error' | 'info' | 'neutral';
}

export interface Chip {
  name: string;
  look: ChipLook;
  /** The details a row would show (state, health, update, CPU, memory),
   * for the tooltip and screen readers. */
  details: string[];
  onOpen: () => void;
}

/** The Stacks and Containers cards' `layout: chips`: each item a small pill,
 * as many to a line as fit, so a wide card takes few lines and a narrow one
 * more. The pill is tinted in its status color, like the vulnerability
 * card's counts; the status icon is there by default, so the state isn't
 * told by color alone. A tap opens the entity as a row does; the details a
 * row shows are in the tooltip, which a phone has no hover for, so the
 * entity's dialog is where they are there. */
export function renderChips(chips: Chip[], showIcons: boolean): TemplateResult {
  return html`<div class="chips">
    ${chips.map((chip) => {
      const label = [chip.name, ...chip.details].join(' · ');
      return html`<span
        class="chip clickable ${chip.look.cls}"
        tabindex="0"
        role="button"
        title=${label}
        aria-label=${label}
        @click=${chip.onOpen}
        @keydown=${onKeydownActivate(chip.onOpen)}
        >${showIcons ? html`<ha-icon class="chip-icon" icon=${chip.look.icon}></ha-icon>` : nothing}<span class="chip-name">${chip.name}</span></span
      >`;
    })}
  </div>`;
}

export const chipStyles = css`
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--ha-space-1, 4px);
    padding: 4px 0;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: var(--ha-space-1, 4px);
    max-width: 100%;
    padding: 2px 8px;
    border-radius: var(--ha-border-radius-pill, 9999px);
    font-size: var(--ha-font-size-s, 12px);
    line-height: 16px;
    color: var(--primary-text-color);
    background: rgb(from var(--chip-color) r g b / 0.12);
  }
  .chip-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .chip-icon {
    --mdc-icon-size: 14px;
    flex-shrink: 0;
    color: var(--chip-text-color);
  }
  .chip.ok {
    --chip-color: var(--dockhand-status-ok-color);
    --chip-text-color: var(--dockhand-status-ok-text-color);
  }
  .chip.warn {
    --chip-color: var(--dockhand-status-warn-color);
    --chip-text-color: var(--dockhand-status-warn-text-color);
  }
  .chip.error {
    --chip-color: var(--dockhand-status-error-color);
    --chip-text-color: var(--dockhand-status-error-text-color);
  }
  .chip.info {
    --chip-color: var(--dockhand-status-info-color);
    --chip-text-color: var(--dockhand-status-info-text-color);
  }
  .chip.neutral {
    --chip-color: var(--secondary-text-color);
    --chip-text-color: var(--secondary-text-color);
  }
`;
