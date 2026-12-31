/**
 * Loads the editor bundle (ha-dockhand-cards-editor.js) exactly once,
 * using import.meta.url to compute its URL relative to the card bundle's
 * own URL at runtime.
 *
 * Why this exists: HACS registers only one Lovelace resource (the main
 * card bundle, per hacs.json's filename field), but it downloads ALL
 * release assets to www/community/ha-dockhand-cards/. That means
 * ha-dockhand-cards-editor.js lands in the same directory as
 * ha-dockhand-cards.js without needing a separate Lovelace resource
 * registration. import.meta.url gives us the live URL of the card bundle,
 * and new URL() resolves the editor filename relative to it — same origin,
 * same folder.
 *
 * The card bundle's query string (HACS's ?hacstag=…, which changes with
 * every version) is copied onto the editor's URL too: new URL() drops it,
 * and HACS serves these files with long-lived cache headers, so without it
 * a browser could pair a newly installed card bundle with an editor bundle
 * cached from the previous version.
 *
 * Every card's getConfigElement() calls loadEditor().
 */

// Resolved once from import.meta.url at module evaluation time, before
// any getConfigElement() call — safe because this module is in the card
// bundle, whose own URL is what import.meta.url correctly resolves to.
const EDITOR_URL = editorUrl(import.meta.url);

/** The editor bundle's URL beside the card bundle at `cardUrl`, with the
 * card bundle's query string (its version cache-buster) carried over. */
export function editorUrl(cardUrl: string): string {
  const url = new URL('./ha-dockhand-cards-editor.js', cardUrl);
  url.search = new URL(cardUrl).search;
  return url.href;
}

let loading: Promise<void> | null = null;
let failures = 0;

/** Loads the editor bundle the first time it's called; later calls share
 * that load. One that fails (a dropped connection) is tried again the next
 * time an editor opens, under a URL of its own, since a browser may
 * remember that a module's URL failed. */
export function loadEditor(importer: (url: string) => Promise<unknown> = dynamicImport): Promise<void> {
  loading ??= importer(failures === 0 ? EDITOR_URL : `${EDITOR_URL}${EDITOR_URL.includes('?') ? '&' : '?'}retry=${failures}`).then(
    () => undefined,
    (err: unknown) => {
      failures++;
      loading = null;
      throw err;
    }
  );
  return loading;
}

// The Function constructor keeps this import() opaque to Rollup: it's a
// runtime load, not a module to inline into this bundle.
function dynamicImport(url: string): Promise<unknown> {
  return Function('u', 'return import(u)')(url) as Promise<unknown>;
}
