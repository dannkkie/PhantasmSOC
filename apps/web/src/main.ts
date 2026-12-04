import './styles.css';
import { createDocumentView } from './document-view';
import { FIXTURES } from './fixtures';
import { createFixturePicker } from './inputs';
import { initialState, setLitFinding, withDocument, type AppState } from './state';

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing #${id}`);
  return node as T;
}

let state: AppState = initialState();

const status = el<HTMLParagraphElement>('doc-status');
const view = createDocumentView(el('document-view'), (index) => {
  state = setLitFinding(state, index);
  view.setLit(state.litFindingIndex);
});

function renderStatus(): void {
  const n = state.findings.length;
  const critical = state.findings.filter((f) => f.severity === 'critical').length;
  status.textContent =
    n === 0
      ? `${state.fileName}: no findings`
      : `${state.fileName}: ${n} finding${n === 1 ? '' : 's'}${critical ? `, ${critical} critical` : ''}`;
  status.classList.toggle('has-findings', n > 0);
}

const picker = createFixturePicker(el<HTMLSelectElement>('fixture-picker'), FIXTURES, (fixture) => {
  state = withDocument(state, fixture.content, { fileName: fixture.name, inputMode: 'fixture' });
  view.render(state.documentText, state.findings);
  renderStatus();
});

picker.select('poisoned-steering.md');