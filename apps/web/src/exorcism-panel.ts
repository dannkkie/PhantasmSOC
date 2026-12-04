import type { Finding } from '@phantasmsoc/scanner-core';
import { copyText, type CopyResult } from './clipboard';
import { buildDiff, formatCodePoint, type DiffEntry } from './diff';
import { HIDDEN_TYPES } from './document-view';
import { downloadPayload, downloadText } from './download';
import { GUARDRAILS_CONFIG, GUARDRAILS_LABEL, GUARDRAILS_NOTE } from './guardrails';
import { PYTHON_SNIPPET, TS_SNIPPET } from './snippets';
import type { ExorcismResult } from './state';
import { wireToggle } from './toggle';

type Copier = (text: string, onResult: (result: CopyResult) => void) => Promise<void>;

function h<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  props: { className?: string; text?: string } = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = doc.createElement(tag);
  if (props.className) node.className = props.className;
  if (props.text !== undefined) node.textContent = props.text;
  node.append(...children);
  return node;
}

/** A read-only code block with a copy control and a status line for its result. */
function copyBlock(doc: Document, text: string, copy: Copier, extra: HTMLElement[] = []): HTMLElement {
  const pre = h(doc, 'pre', { className: 'code', text });
  pre.tabIndex = 0;
  const status = h(doc, 'span', { className: 'copy-status' });
  status.setAttribute('role', 'status');
  const button = h(doc, 'button', { className: 'btn', text: 'Copy' });
  button.type = 'button';
  button.addEventListener('click', () => {
    void copy(text, (result) => {
      status.textContent =
        result === 'copied' ? 'Copied.' : 'Copy failed. Select the text above and copy it by hand.';
      status.classList.toggle('is-error', result === 'failed');
    });
  });
  return h(doc, 'div', { className: 'copy-block' }, pre, h(doc, 'div', { className: 'actions' }, button, ...extra, status));
}

function groupDiff(diff: readonly DiffEntry[], removed: readonly Finding[]): { finding: Finding; entries: DiffEntry[] }[] {
  return removed
    .filter((f) => f.type !== 'homoglyph')
    .map((finding) => ({ finding, entries: diff.filter((d) => d.offset >= finding.start && d.offset < finding.end) }));
}

/** Removed code points, collapsed behind a native "Show N characters" toggle. */
let chipListId = 0;

function chipToggle(doc: Document, entries: readonly DiffEntry[]): HTMLElement {
  const n = entries.length;
  const showLabel = `Show ${n} hidden character${n === 1 ? '' : 's'}`;
  const hideLabel = 'Hide characters';
  const chips = h(
    doc,
    'ul',
    { className: 'diff-chips' },
    ...entries.map((d) => h(doc, 'li', { className: 'chip', text: `- ${formatCodePoint(d.codePoint)} @${d.offset}` })),
  );
  chips.id = `removed-chars-${++chipListId}`;
  const button = h(doc, 'button');
  wireToggle(button, chips, { show: showLabel, hide: hideLabel });
  return h(doc, 'div', { className: 'chip-toggle' }, button, chips);
}

export type ExorcismPanel = {
  show(result: ExorcismResult, documentText: string, fileName: string): void;
  clear(): void;
};

/**
 * Exorcism_Panel: the sanitized file with copy and download, a diff of every
 * removed character, and a re-scan. Snippets and the guardrail are always shown.
 */
export function createExorcismPanel(
  output: HTMLElement,
  remedies: HTMLElement,
  copy: Copier = copyText,
  statusLine?: HTMLElement,
): ExorcismPanel {
  const doc = output.ownerDocument;

  remedies.replaceChildren(
    h(doc, 'h3', { text: 'TypeScript sanitizer' }),
    copyBlock(doc, TS_SNIPPET, copy),
    h(doc, 'h3', { text: 'Python sanitizer' }),
    copyBlock(doc, PYTHON_SNIPPET, copy),
    h(doc, 'h3', { text: 'Amazon Bedrock Guardrails: denied topics' }),
    h(doc, 'p', { className: 'second-layer', text: GUARDRAILS_LABEL }),
    h(doc, 'p', { className: 'example-note', text: GUARDRAILS_NOTE }),
    copyBlock(doc, GUARDRAILS_CONFIG, copy),
  );

  return {
    show(result, documentText, fileName) {
      const diff = buildDiff(documentText, result.removed);
      const hiddenLeft = result.rescanFindings.filter((f) => HIDDEN_TYPES.has(f.type));
      const otherLeft = result.rescanFindings.filter((f) => !HIDDEN_TYPES.has(f.type));
      const parts: HTMLElement[] = [];

      // Re-scan result
      const rescan = h(doc, 'div', { className: 'rescan' });
      if (hiddenLeft.length === 0) {
        rescan.classList.add('is-clean');
        rescan.append(h(doc, 'p', { className: 'rescan-head', text: 'Re-scan: zero hidden-character findings remain.' }));
      } else {
        rescan.classList.add('is-dirty');
        rescan.append(h(doc, 'p', { className: 'rescan-head', text: `Re-scan: not clean. ${hiddenLeft.length} hidden-character findings remain.` }));
      }
      if (otherLeft.length > 0) {
        rescan.classList.add('is-dirty');
        rescan.append(
          h(doc, 'p', {
            className: 'rescan-note',
            text: `Not clean: ${otherLeft.length} lookalike-letter finding${otherLeft.length === 1 ? '' : 's'} remain. Sanitizing never changes visible letters, so fix these by hand.`,
          }),
        );
      }
      const remaining = [...hiddenLeft, ...otherLeft];
      if (remaining.length > 0) {
        rescan.append(
          h(
            doc,
            'ul',
            { className: 'rescan-list' },
            ...remaining.map((f) =>
              h(doc, 'li', { text: `${f.type} · offsets ${f.start}–${f.end}${f.decoded ? ` · intended "${f.decoded}"` : ''}` }),
            ),
          ),
        );
      }
      parts.push(rescan);

      // Diff of removed characters
      const diffSection = h(doc, 'section', { className: 'diff' });
      diffSection.append(
        h(doc, 'h3', {
          text: diff.length === 0 ? 'Nothing was removed.' : `Removed ${diff.length} hidden character${diff.length === 1 ? '' : 's'}`,
        }),
      );
      for (const { finding, entries } of groupDiff(diff, result.removed)) {
        const head = `${finding.type} · ${finding.severity} · offsets ${finding.start}–${finding.end}`;
        diffSection.append(
          h(
            doc,
            'div',
            { className: `diff-group severity--${finding.severity}` },
            h(doc, 'p', { className: 'diff-head', text: head }),
            ...(finding.decoded ? [h(doc, 'p', { className: 'diff-decoded', text: `“${finding.decoded}”` })] : []),
            chipToggle(doc, entries),
          ),
        );
      }
      parts.push(diffSection);

      // Sanitized file
      const download = h(doc, 'button', { className: 'btn', text: `Download ${fileName}` });
      download.type = 'button';
      download.addEventListener('click', () => downloadText(doc, downloadPayload(result.clean, fileName)));
      parts.push(h(doc, 'h3', { text: 'Sanitized file' }), copyBlock(doc, result.clean, copy, [download]));

      output.replaceChildren(...parts);
      output.hidden = false;

      // Short announcement for screen readers, instead of a live region over the whole output.
      if (statusLine) {
        const removedText =
          diff.length === 0 ? 'Nothing was removed.' : `Removed ${diff.length} hidden character${diff.length === 1 ? '' : 's'}.`;
        const rescanText =
          remaining.length === 0 ? 'Re-scan clean.' : `Re-scan not clean. ${remaining.length} finding${remaining.length === 1 ? '' : 's'} remain.`;
        statusLine.textContent = '';
        statusLine.textContent = `${removedText} ${rescanText}`;
      }
    },
    clear() {
      output.replaceChildren();
      output.hidden = true;
      if (statusLine) statusLine.textContent = '';
    },
  };
}