import { DEFAULT_FILE_NAME } from './state';

export type DownloadPayload = { text: string; fileName: string };

/** What the download control saves: the text unchanged, under the original file name and extension. */
export function downloadPayload(text: string, fileName: string): DownloadPayload {
  return { text, fileName: fileName || DEFAULT_FILE_NAME };
}

/** Save the payload as a file through a temporary object URL. No network request. */
export function downloadText(doc: Document, payload: DownloadPayload): void {
  const blob = new Blob([payload.text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = doc.createElement('a');
  a.href = url;
  a.download = payload.fileName;
  a.hidden = true;
  doc.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}