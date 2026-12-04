import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('mcp stdio server', () => {
  it('lists scan_text, scan_path and sanitize_text over stdio', async () => {
    const child = spawn('bun', [join(__dirname, '..', 'src', 'index.ts')], { stdio: ['pipe', 'pipe', 'inherit'] });
    const send = (m: object) => child.stdin.write(JSON.stringify(m) + '\n');
    const lines: string[] = [];
    const done = new Promise<any>((resolve) => {
      let buf = '';
      child.stdout.on('data', (d) => {
        buf += d;
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          lines.push(buf.slice(0, i));
          buf = buf.slice(i + 1);
          const msg = JSON.parse(lines.at(-1)!);
          if (msg.id === 2) resolve(msg);
        }
      });
    });
    send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 't', version: '0' } } });
    send({ jsonrpc: '2.0', method: 'notifications/initialized' });
    send({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    const msg = await done;
    child.kill();
    expect(msg.result.tools.map((t: { name: string }) => t.name).sort()).toEqual(['sanitize_text', 'scan_path', 'scan_text']);
  }, 15000);
});
