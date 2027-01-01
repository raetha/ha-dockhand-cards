import { describe, it, expect, vi } from 'vitest';
import { editorUrl, loadEditor } from './editor-loader';

describe('editorUrl', () => {
  it("keeps HACS's version cache-buster, so an upgrade doesn't reuse a cached old editor", () => {
    expect(editorUrl('http://ha.local:8123/hacsfiles/ha-dockhand-cards/ha-dockhand-cards.js?hacstag=12345140')).toBe(
      'http://ha.local:8123/hacsfiles/ha-dockhand-cards/ha-dockhand-cards-editor.js?hacstag=12345140'
    );
  });

  it('works without a query string (a manual install)', () => {
    expect(editorUrl('http://ha.local:8123/local/ha-dockhand-cards.js')).toBe('http://ha.local:8123/local/ha-dockhand-cards-editor.js');
  });
});

describe('loadEditor', () => {
  it('tries again after a failed load, and loads only once after that', async () => {
    const importer = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({});
    await expect(loadEditor(importer)).rejects.toThrow('offline');
    await Promise.all([loadEditor(importer), loadEditor(importer)]);
    await loadEditor(importer);
    expect(importer).toHaveBeenCalledTimes(2);
    expect(importer.mock.calls[1][0]).not.toBe(importer.mock.calls[0][0]);
  });
});
