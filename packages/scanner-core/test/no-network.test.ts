import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sanitize, scan } from '../src/index';

// Validates: Requirements 1.12, 6.5
const require = createRequire(import.meta.url);
const http = require('node:http');
const https = require('node:https');
const net = require('node:net');

const inputs: string[] = [
  '',
  'plain ASCII text',
  'zero\u200Bwidth\u200C\u200Djoiner\uFEFF',
  'tag: ' + String.fromCodePoint(0xe0041, 0xe0042, 0xe0043),
  'bidi \u202Eevil\u202C \u2066x\u2069',
  'variation\uFE0F selector \u{E0100}',
  'p\u0430ypal \u0441ome \u03BFnline', // Cyrillic/Greek homoglyphs
  '日本語 emoji 😀 mix \u200B',
  'lone \uD800 surrogate \uDC00',
  'a'.repeat(10_000) + '\u200B',
];

describe('no network access (Req 1.12, 6.5)', () => {
  let spies: Array<{ mock: unknown }>;

  beforeEach(() => {
    spies = [
      vi.spyOn(globalThis, 'fetch'),
      vi.spyOn(http, 'request'),
      vi.spyOn(http, 'get'),
      vi.spyOn(https, 'request'),
      vi.spyOn(https, 'get'),
      vi.spyOn(net, 'connect'),
      vi.spyOn(net, 'createConnection'),
    ];
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('scan makes no network calls', () => {
    for (const text of inputs) scan(text);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });

  it('sanitize makes no network calls', () => {
    for (const text of inputs) sanitize(text);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });
});
