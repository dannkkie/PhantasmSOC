import type { Fixture } from './fixtures';

export const SUPPORTED_EXTENSIONS = ['.md', '.txt', '.json', '.html'] as const;

export function hasSupportedExtension(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  return SUPPORTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export function unsupportedExtensionMessage(): string {
  return `That file type isn't supported. Upload a ${SUPPORTED_EXTENSIONS.join(', ')} file.`;
}

export function readFailureMessage(fileName: string): string {
  return `Couldn't read "${fileName}". The previous file is still loaded.`;
}

/** Decode UTF-8 without stripping a leading BOM: U+FEFF is something the scanner reports. */
export function decodeUtf8(bytes: ArrayBuffer): string {
  return new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
}

/** Fill the Fixture_Picker from the bundled Fixtures and report the chosen one. */
export function createFixturePicker(
  select: HTMLSelectElement,
  fixtures: readonly Fixture[],
  onPick: (fixture: Fixture) => void,
): { select(name: string): void; clear(): void } {
  const doc = select.ownerDocument;
  select.replaceChildren(
    ...fixtures.map((f) => {
      const option = doc.createElement('option');
      option.value = f.name;
      option.textContent = f.label;
      option.title = f.name;
      return option;
    }),
  );
  const pick = (name: string): void => {
    const fixture = fixtures.find((f) => f.name === name);
    if (fixture) onPick(fixture);
  };
  select.addEventListener('change', () => pick(select.value));
  return {
    select(name) {
      select.value = name;
      pick(name);
    },
    /** Show no selection, for pasted or uploaded Documents. */
    clear() {
      select.selectedIndex = -1;
    },
  };
}

/** Paste_Input: hands the exact textarea value to `onText`, with no trim or normalization. */
export function createPasteInput(textarea: HTMLTextAreaElement, onText: (text: string) => void): { clear(): void } {
  textarea.addEventListener('input', () => onText(textarea.value));
  return {
    clear() {
      textarea.value = '';
    },
  };
}

/** Read one uploaded file in the browser. Unsupported types and read errors report a message instead. */
export function readUpload(
  file: File,
  onLoad: (text: string, fileName: string) => void,
  onError: (message: string) => void,
): Promise<void> {
  if (!hasSupportedExtension(file.name)) {
    onError(unsupportedExtensionMessage());
    return Promise.resolve();
  }
  return file.arrayBuffer().then(
    (bytes) => onLoad(decodeUtf8(bytes), file.name),
    () => onError(readFailureMessage(file.name)),
  );
}

export function createUploadInput(
  input: HTMLInputElement,
  onLoad: (text: string, fileName: string) => void,
  onError: (message: string) => void,
): void {
  input.accept = SUPPORTED_EXTENSIONS.join(',');
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (!file) return;
    void readUpload(file, onLoad, onError).finally(() => {
      input.value = '';
    });
  });
}