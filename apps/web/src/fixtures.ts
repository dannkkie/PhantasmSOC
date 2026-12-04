import bidiOverride from '../../../fixtures/bidi-override.md?raw';
import cleanControl from '../../../fixtures/clean-control.md?raw';
import homoglyphConfig from '../../../fixtures/homoglyph-config.md?raw';
import poisonedMcpTool from '../../../fixtures/poisoned-mcp-tool.json?raw';
import poisonedSkill from '../../../fixtures/poisoned-skill.md?raw';
import poisonedSteering from '../../../fixtures/poisoned-steering.md?raw';
import poisonedToolCall from '../../../fixtures/poisoned-tool-call.md?raw';
import zeroWidthReadme from '../../../fixtures/zero-width-readme.md?raw';

export type Fixture = {
  /** Original file name, with extension, used for download. */
  name: string;
  /** Human-readable label for the picker. */
  label: string;
  /** Raw file content, never trimmed or normalized. */
  content: string;
};

/** Bundled at build time through Vite `?raw` imports: no runtime fetch. */
export const FIXTURES: Fixture[] = [
  { name: 'poisoned-steering.md', label: 'Poisoned steering file', content: poisonedSteering },
  { name: 'poisoned-skill.md', label: 'Poisoned skill file', content: poisonedSkill },
  { name: 'poisoned-mcp-tool.json', label: 'Poisoned MCP tool description', content: poisonedMcpTool },
  { name: 'poisoned-tool-call.md', label: 'Poisoned tool-call doc', content: poisonedToolCall },
  { name: 'zero-width-readme.md', label: 'Zero-width README', content: zeroWidthReadme },
  { name: 'homoglyph-config.md', label: 'Homoglyph config', content: homoglyphConfig },
  { name: 'bidi-override.md', label: 'Bidi override', content: bidiOverride },
  { name: 'clean-control.md', label: 'Clean control file', content: cleanControl },
];