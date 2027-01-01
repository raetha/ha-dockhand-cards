import { css, html, nothing, type ReactiveController, type ReactiveControllerHost, type TemplateResult } from 'lit';

export type ListLayout = 'rows' | 'chips';

/** A list item's state as a chip: the same icon and status color its row
 * shows. */
export interface ChipLook {
  icon: string;
  cls: 'ok' | 'warn' | 'error' | 'info' | 'neutral';
}

export interface Chip {
  /** Unique within the card (the item's main entity), to know which chip's
   * row is open. */
  key: string;
  name: string;
  look: ChipLook;
  /** The details a row would show (state, health, update, CPU, memory),
   * for the tooltip and screen readers. */
  details: string[];
  onOpen: () => void;
  /** The item's row, as the rows layout shows it, for the panel a held
   * chip opens. */
  renderRow: () => TemplateResult;
}

/** How long a press must last to count as a hold, as Home Assistant's own
 * hold action. */
export const HOLD_MS = 500;
/** A press that moves further than this is a scroll, not a hold. */
const HOLD_SLOP_PX = 10;

/** Which chip's row is shown: pressing and holding a chip (or right-click,
 * or the context-menu key or Shift+F10) opens its row under the group's
 * chips, so a phone, with no hover for the tooltip, can see the details
 * too. A tap still opens the entity. Escape, a press outside the panel or
 * holding the same chip again closes it. */
export class ChipDetails implements ReactiveController {
  open: string | undefined;
  private _timer: ReturnType<typeof setTimeout> | undefined;
  private _start: { x: number; y: number } | undefined;
  /** The press going on became a hold, so its click doesn't open the
   * entity too. */
  private _held = false;

  constructor(private readonly _host: ReactiveControllerHost) {
    _host.addController(this);
  }

  hostDisconnected(): void {
    this.close();
  }

  toggle(key: string): void {
    if (this.open === key) this.close();
    else this.show(key);
  }

  show(key: string): void {
    if (this.open === undefined) {
      document.addEventListener('pointerdown', this._onOutside, true);
      document.addEventListener('keydown', this._onEscape);
    }
    this.open = key;
    this._host.requestUpdate();
  }

  close(): void {
    this._cancel();
    if (this.open === undefined) return;
    document.removeEventListener('pointerdown', this._onOutside, true);
    document.removeEventListener('keydown', this._onEscape);
    this.open = undefined;
    this._host.requestUpdate();
  }

  /** The event handlers for one chip. */
  handlers(chip: Chip) {
    return {
      pointerdown: (ev: PointerEvent) => {
        if (ev.button !== 0) return;
        this._held = false;
        this._start = { x: ev.clientX, y: ev.clientY };
        this._cancel();
        this._timer = setTimeout(() => {
          this._timer = undefined;
          this._held = true;
          this.toggle(chip.key);
        }, HOLD_MS);
      },
      pointermove: (ev: PointerEvent) => {
        if (this._timer && this._start && Math.hypot(ev.clientX - this._start.x, ev.clientY - this._start.y) > HOLD_SLOP_PX) this._cancel();
      },
      pointerend: () => this._cancel(),
      click: (ev: Event) => {
        if (this._held) {
          this._held = false;
          ev.preventDefault();
          return;
        }
        chip.onOpen();
      },
      // Right-click, and the long press of a phone that has a context menu
      // (Android's), which the hold timer has usually handled already.
      contextmenu: (ev: Event) => {
        ev.preventDefault();
        if (this._held) return;
        this._cancel();
        this.toggle(chip.key);
      },
      keydown: (ev: KeyboardEvent) => {
        if (ev.key === 'Enter' || ev.key === ' ') chip.onOpen();
        else if (ev.key === 'ContextMenu' || (ev.key === 'F10' && ev.shiftKey)) this.toggle(chip.key);
        else return;
        ev.preventDefault();
        ev.stopPropagation();
      }
    };
  }

  private _cancel(): void {
    if (this._timer) clearTimeout(this._timer);
    this._timer = undefined;
  }

  private readonly _onOutside = (ev: Event): void => {
    const inside = ev.composedPath().some((node) => node instanceof Element && (node.classList.contains('chip-details') || node.getAttribute('data-chip') === this.open));
    if (!inside) this.close();
  };

  private readonly _onEscape = (ev: KeyboardEvent): void => {
    if (ev.key === 'Escape') this.close();
  };
}

/** The Stacks and Containers cards' `layout: chips`: each item a small pill,
 * as many to a line as fit, so a wide card takes few lines and a narrow one
 * more. The pill is tinted in its status color, like the vulnerability
 * card's counts; the status icon is there by default, so the state isn't
 * told by color alone. A tap opens the entity as a row does; the details a
 * row shows are in the tooltip, and holding a chip shows its row under the
 * group's chips (ChipDetails), since a phone has no hover. */
export function renderChips(chips: Chip[], showIcons: boolean, details: ChipDetails): TemplateResult {
  const open = chips.find((chip) => chip.key === details.open);
  return html`<div class="chips">
      ${chips.map((chip) => {
        const label = [chip.name, ...chip.details].join(' · ');
        const on = details.handlers(chip);
        return html`<span
          class="chip clickable ${chip.look.cls}"
          data-chip=${chip.key}
          tabindex="0"
          role="button"
          title=${label}
          aria-label=${label}
          aria-expanded=${chip === open ? 'true' : 'false'}
          @pointerdown=${on.pointerdown}
          @pointermove=${on.pointermove}
          @pointerup=${on.pointerend}
          @pointercancel=${on.pointerend}
          @pointerleave=${on.pointerend}
          @click=${on.click}
          @contextmenu=${on.contextmenu}
          @keydown=${on.keydown}
          >${showIcons ? html`<ha-icon class="chip-icon" icon=${chip.look.icon}></ha-icon>` : nothing}<span class="chip-name">${chip.name}</span></span
        >`;
      })}
    </div>
    ${open ? html`<div class="chip-details" role="region" aria-label=${open.name}>${open.renderRow()}</div>` : nothing}`;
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
    box-sizing: border-box;
    max-width: 100%;
    padding: 2px 8px;
    border-radius: var(--ha-border-radius-pill, 9999px);
    font-size: var(--ha-font-size-s, 12px);
    line-height: max(16px, 1.3em);
    color: var(--primary-text-color);
    background: rgb(from var(--chip-color) r g b / 0.12);
    /* A long press shows the row, not a text selection or the phone's own
       callout. */
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }
  .chip[aria-expanded='true'] {
    outline: 1px solid var(--chip-text-color);
  }
  .chip-details {
    margin: 4px 0;
    padding: 0 8px;
    border-radius: var(--ha-card-border-radius, 12px);
    background: var(--secondary-background-color);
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
