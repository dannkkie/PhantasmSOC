#!/usr/bin/env bun
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { sanitizeText, scanPath, scanText, SEVERITIES } from './tools';

const server = new McpServer({ name: 'phantasm', version: '0.0.0' });

server.registerTool(
  'scan_text',
  {
    description:
      'Scan text for hidden Unicode (tag characters, zero-width, bidi controls, variation selectors, lookalike letters). Returns findings with offsets, decoded text and severity.',
    inputSchema: { text: z.string() },
  },
  async ({ text }) => scanText(text),
);

server.registerTool(
  'scan_path',
  {
    description:
      'Scan a file or directory (.md, .txt, .json, .html, AGENTS.md) for hidden Unicode. Returns findings with file and line.',
    inputSchema: { path: z.string(), severity: z.enum(SEVERITIES as [string, ...string[]]).optional() },
  },
  async ({ path, severity }) => scanPath(path, severity as 'info' | 'warn' | 'critical' | undefined),
);

server.registerTool(
  'sanitize_text',
  {
    description: 'Remove hidden characters from text. Returns the clean text, what was removed, and a re-scan of the result.',
    inputSchema: { text: z.string() },
  },
  async ({ text }) => sanitizeText(text),
);

await server.connect(new StdioServerTransport());
