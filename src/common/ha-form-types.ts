// Minimal declarations for HA's <ha-form> schema shape, covering only what
// this repo's editors actually use — verified against HA frontend source
// (src/components/ha-form/types.ts, src/data/selector.ts) rather than
// pulling in the full HA frontend source tree as a dependency, matching
// the same approach ha-types.ts already takes for HomeAssistant/
// DeviceRegistryEntry. Extend this file if a future editor needs a
// selector/schema-type shape not covered here — re-verify against source
// rather than guessing the shape.

import type { EntityNameItem } from './ha-types';

export interface HaFormSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface HaFormSelector {
  select?: {
    options: readonly HaFormSelectOption[] | readonly string[];
    multiple?: boolean;
    /** Allows typing a value that isn't an option. */
    custom_value?: boolean;
    mode?: 'list' | 'dropdown' | 'box';
  };
  text?: Record<string, never>;
  icon?: Record<string, never>;
  boolean?: Record<string, never>;
  /** HA's NumberSelector (src/data/selector.ts). */
  number?: { min?: number; max?: number; step?: number; mode?: 'box' | 'slider'; unit_of_measurement?: string };
  /** Verified directly against HA frontend source
   * (src/data/selector.ts's EntityNameSelector) — see common/card-name.ts
   * for the full reasoning behind using this rather than a plain text
   * field. */
  entity_name?: {
    entity_id?: string;
    default_name?: EntityNameItem | EntityNameItem[] | string;
  } | null;
}

/** ha-form's field conditions (HA 2026.8+, `conditions.ts`). */
export interface HaFormFieldCondition {
  field: string;
  operator?: 'eq' | 'not_eq' | 'in' | 'not_in' | 'exists' | 'not_exists';
  value?: unknown;
}

export interface HaFormSchema {
  name: string;
  type?: 'multi_select' | 'expandable' | 'grid';
  required?: boolean;
  disabled?: boolean;
  /** Applied only for display when the field is absent from `data` —
   * doesn't get written back unless the field is actually touched. */
  default?: unknown;
  /** Shown while every condition holds; the value is kept when hidden. */
  visible?: boolean | HaFormFieldCondition | HaFormFieldCondition[];
  selector?: HaFormSelector;
  /** Only meaningful together with type: 'multi_select'. */
  options?: Record<string, string> | readonly string[] | readonly (readonly [string, string])[];
  /** The rest are for type: 'expandable', Home Assistant's collapsible
   * section (src/components/ha-form/types.ts in its frontend). `title` is
   * the heading as written, not run through computeLabel; `expanded` opens
   * it at first; `flatten: true` keeps the fields at the form's top level
   * rather than under this entry's name. */
  schema?: readonly HaFormSchema[];
  flatten?: boolean;
  title?: string;
  icon?: string;
  iconPath?: string;
  expanded?: boolean;
  headingLevel?: 1 | 2 | 3 | 4 | 5 | 6;
  /** For type: 'grid': fields side by side in columns at least this wide
   * (200px unless set). Like `expandable`, it doesn't pass `warning` on to
   * its fields. */
  column_min_width?: string;
}
