import { sanitize, scan, type Finding } from '@phantasmsoc/scanner-core';

export type InputMode = 'fixture' | 'paste' | 'upload';

export type ExorcismResult = {
  clean: string;
  removed: Finding[];
  rescanFindings: Finding[];
};

export type AppState = {
  documentText: string;
  /** File name (with extension) used for download; `document.txt` for pasted text. */
  fileName: string;
  inputMode: InputMode;
  /** `scan(documentText)`, ascending by start. */
  findings: Finding[];
  /** Index into `findings`, or null. */
  litFindingIndex: number | null;
  revealAllOpen: boolean;
  /** Null until the exorcism runs; cleared on every Document change. */
  exorcism: ExorcismResult | null;
  inputMessage: string | null;
};

export const DEFAULT_FILE_NAME = 'document.txt';

export function initialState(): AppState {
  return {
    documentText: '',
    fileName: DEFAULT_FILE_NAME,
    inputMode: 'fixture',
    findings: [],
    litFindingIndex: null,
    revealAllOpen: false,
    exorcism: null,
    inputMessage: null,
  };
}

/** Scan the Document exactly as given: no trim, no normalization. */
export function setDocument(text: string): { findings: Finding[] } {
  return { findings: scan(text) };
}

/**
 * Replace the Document. Updates findings and clears the lit Finding, the
 * exorcism output and any input message in the same update.
 */
export function withDocument(
  state: AppState,
  text: string,
  source: { fileName?: string; inputMode?: InputMode } = {},
): AppState {
  return {
    ...state,
    documentText: text,
    fileName: source.fileName ?? DEFAULT_FILE_NAME,
    inputMode: source.inputMode ?? state.inputMode,
    findings: setDocument(text).findings,
    litFindingIndex: null,
    exorcism: null,
    inputMessage: null,
  };
}

/** Light one Finding. Shared by Marker taps and Findings_List focus. Out-of-range indexes clear it. */
export function setLitFinding(state: AppState, index: number | null): AppState {
  const valid = index !== null && Number.isInteger(index) && index >= 0 && index < state.findings.length;
  return { ...state, litFindingIndex: valid ? index : null };
}

/** Sanitize the Document and re-scan the result. */
export function runExorcism(documentText: string): ExorcismResult {
  const { clean, removed } = sanitize(documentText);
  return { clean, removed, rescanFindings: scan(clean) };
}