import { html, nothing, type TemplateResult } from 'lit';

/**
 * Joins a card's sections with a line between each two that render. A
 * section never draws its own line: any of them can be the first one shown
 * (the Environment card's Custom layout, a sensor that's off), and only the
 * join knows what comes before it.
 */
export function joinWithDividers(sections: (TemplateResult | typeof nothing)[]): TemplateResult {
  const rendered = sections.filter((s) => s !== nothing) as TemplateResult[];
  return html`${rendered.map((section, i) => html`${i > 0 ? html`<div class="divider"></div>` : nothing}${section}`)}`;
}

/**
 * Several section results as one entry for joinWithDividers, with no line
 * between them; `nothing` when none of them renders.
 */
export function mergeSections(...sections: (TemplateResult | typeof nothing)[]): TemplateResult | typeof nothing {
  const rendered = sections.filter((s) => s !== nothing);
  if (rendered.length === 0) return nothing;
  return html`${rendered}`;
}
