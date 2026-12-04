export type CopyResult = 'copied' | 'failed';

/** Copy text to the clipboard. A missing API or a rejected write reports 'failed'. */
export async function copyText(text: string, onResult: (result: CopyResult) => void): Promise<void> {
  try {
    const clipboard = globalThis.navigator?.clipboard;
    if (!clipboard || typeof clipboard.writeText !== 'function') throw new Error('Clipboard unavailable');
    await clipboard.writeText(text);
    onResult('copied');
  } catch {
    onResult('failed');
  }
}