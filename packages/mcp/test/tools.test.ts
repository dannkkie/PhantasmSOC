import { describe, expect, it } from 'vitest';
import { sanitizeText, scanPath, scanText } from '../src/tools';

// Validates: Requirement 7.2
const hidden = String.fromCodePoint(...Array.from('hi', (c) => 0xe0000 + c.charCodeAt(0)));
const parse = (r: { content: { text: string }[] }) => JSON.parse(r.content[0]!.text);

describe('mcp tool handlers', () => {
  it('scan_text reports findings', () => {
    const r = parse(scanText(`a${hidden}b`));
    expect(r.clean).toBe(false);
    expect(r.findings[0]).toMatchObject({ type: 'tag', decoded: 'hi' });
  });

  it('sanitize_text returns clean text with an empty re-scan', () => {
    const r = parse(sanitizeText(`a${hidden}b`));
    expect(r.clean).toBe('ab');
    expect(r.rescan).toEqual([]);
  });

  it('scan_path returns an error result for a missing path', () => {
    expect(scanPath('Z:/does/not/exist').isError).toBe(true);
  });
});
