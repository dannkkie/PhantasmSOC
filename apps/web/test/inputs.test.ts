// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readUpload, unsupportedExtensionMessage } from '../src/inputs';
import { setDocument } from '../src/state';

afterEach(() => vi.restoreAllMocks());

describe('inputs', () => {
  it('rejects unsupported extensions with a message listing all four', async () => {
    const onLoad = vi.fn();
    const onError = vi.fn();
    await readUpload(new File(['x'], 'evil.pdf'), onLoad, onError);
    expect(onLoad).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(unsupportedExtensionMessage());
    for (const ext of ['.md', '.txt', '.json', '.html']) expect(unsupportedExtensionMessage()).toContain(ext);
  });

  it('names the file when reading fails', async () => {
    const file = new File(['x'], 'notes.md');
    vi.spyOn(file, 'arrayBuffer').mockRejectedValue(new Error('boom'));
    const onError = vi.fn();
    await readUpload(file, vi.fn(), onError);
    expect(onError.mock.calls[0]![0]).toContain('notes.md');
  });

  it('keeps a leading BOM and surrounding whitespace, and makes no network request', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const text = '\ufeff  hidden\u200b here  \n';
    let loaded = '';
    await readUpload(new File([new TextEncoder().encode(text)], 'a.txt'), (t) => (loaded = t), vi.fn());
    expect(loaded).toBe(text);
    expect(setDocument(loaded).findings.map((f) => f.type)).toEqual(['zero-width', 'zero-width']);
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});