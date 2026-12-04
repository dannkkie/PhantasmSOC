import './styles.css';
import { createDocumentView, HIDDEN_TYPES } from './document-view';
import { createExorcismPanel } from './exorcism-panel';
import { createFindingsList } from './findings-list';
import { FIXTURES } from './fixtures';
import { findingsSummary, hauntingStatus, vignetteStrength } from './haunting';
import { createFixturePicker, createPasteInput, createUploadInput } from './inputs';
import { watchReducedMotion } from './reduced-motion';
import { wireToggle } from './toggle';
import { initialState, runExorcism, setLitFinding, withDocument, type AppState, type InputMode } from './state';

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing #${id}`);
  return node as T;
}

let state: AppState = initialState();

// Applies a changed preference live, without a reload.
watchReducedMotion((reduced) => document.body.classList.toggle('reduced-motion', reduced));

const fileLabel = el<HTMLParagraphElement>('doc-file');
const status = el<HTMLParagraphElement>('haunt-status');
const vignette = el<HTMLDivElement>('vignette');
const inputMessage = el<HTMLParagraphElement>('input-message');
const findingsSummaryLine = el<HTMLParagraphElement>('findings-summary');

function light(index: number, scroll: boolean): void {
  state = setLitFinding(state, index);
  view.setLit(state.litFindingIndex, { scroll });
  list.setLit(state.litFindingIndex);
}

const view = createDocumentView(el('document-view'), (index) => light(index, false));
const list = createFindingsList(el<HTMLButtonElement>('reveal-all'), el<HTMLUListElement>('findings-list'), {
  onLight: (index) => light(index, true),
  onToggle: (open) => {
    state = { ...state, revealAllOpen: open };
  },
});
const exorcism = createExorcismPanel(el('exorcism-output'), el('remedies'), undefined, el('exorcism-status'));
wireToggle(el<HTMLButtonElement>('remedies-toggle'), el('remedies'), {
  show: 'Fix it in your own pipeline',
  hide: 'Hide pipeline fixes',
});

function showInputMessage(message: string | null): void {
  state = { ...state, inputMessage: message };
  inputMessage.textContent = message ?? '';
  inputMessage.hidden = message === null;
}

/** Every effect below is computed from `state.findings`. */
function renderHaunting(): void {
  const { text, level } = hauntingStatus(state.findings);
  status.textContent = text;
  status.dataset.level = level;
  vignette.style.setProperty('--vignette', String(vignetteStrength(state.findings)));
  const summary = findingsSummary(state.findings);
  findingsSummaryLine.textContent = summary.text;
  findingsSummaryLine.dataset.level = summary.level;
}

function loadDocument(text: string, fileName: string, inputMode: InputMode): void {
  state = withDocument(state, text, { fileName, inputMode });
  view.render(state.documentText, state.findings);
  list.render(state.documentText, state.findings);
  exorcism.clear();
  fileLabel.textContent = fileName;
  renderHaunting();
  // Show the first critical Finding's reveal label without needing a hover.
  const firstCritical = state.findings.findIndex((f) => f.severity === 'critical');
  if (firstCritical >= 0) light(firstCritical, false);
  showInputMessage(null);
  if (inputMode !== 'fixture') picker.clear();
  if (inputMode !== 'paste') paste.clear();
}

const picker = createFixturePicker(el<HTMLSelectElement>('fixture-picker'), FIXTURES, (fixture) =>
  loadDocument(fixture.content, fixture.name, 'fixture'),
);
const paste = createPasteInput(el<HTMLTextAreaElement>('paste-input'), (text) => loadDocument(text, 'document.txt', 'paste'));
createUploadInput(
  el<HTMLInputElement>('upload-input'),
  (text, fileName) => loadDocument(text, fileName, 'upload'),
  (message) => showInputMessage(message),
);

el<HTMLButtonElement>('run-exorcism').addEventListener('click', () => {
  const result = runExorcism(state.documentText);
  state = { ...state, exorcism: result };
  exorcism.show(result, state.documentText, state.fileName);

  // Fade the markers of the hidden characters that were removed. The loaded file and picker stay as they are.
  const removedIndexes: number[] = [];
  state.findings.forEach((finding, index) => {
    if (!HIDDEN_TYPES.has(finding.type)) return;
    if (result.removed.some((r) => r.type === finding.type && r.start === finding.start && r.end === finding.end)) {
      removedIndexes.push(index);
    }
  });
  view.exorcise(removedIndexes);
  const hiddenLeft = result.rescanFindings.filter((f) => HIDDEN_TYPES.has(f.type)).length;
  if (removedIndexes.length > 0 && hiddenLeft === 0) {
    status.textContent = 'EXORCISED · 0 hidden characters remain';
    status.dataset.level = 'exorcised';
    // The vignette follows the critical Findings that remain after the re-scan (none, so it fades out).
    vignette.style.setProperty('--vignette', String(vignetteStrength(result.rescanFindings)));
  }
});

picker.select('poisoned-steering.md');