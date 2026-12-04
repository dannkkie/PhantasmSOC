import { describe, expect, it } from 'vitest';
import { sanitize, scan } from '../src';

// Validates: Requirements 1.13, 6.1
describe('empty input', () => {
  it('scan("") returns an empty array', () => {
    expect(scan('')).toEqual([]);
  });

  it('sanitize("") returns an empty clean string and no removed findings', () => {
    expect(sanitize('')).toEqual({ clean: '', removed: [] });
  });
});
