/**
 * Turn a button into a show/hide toggle for `region`: sets aria-expanded and
 * aria-controls, swaps the label, and adds a chevron that CSS rotates when open.
 * The button starts closed.
 */
export function wireToggle(
  button: HTMLButtonElement,
  region: HTMLElement,
  labels: { show: string; hide: string },
): void {
  const doc = button.ownerDocument;
  const label = doc.createElement('span');
  label.className = 'toggle-label';
  label.textContent = labels.show;
  const chevron = doc.createElement('span');
  chevron.className = 'chevron';
  chevron.setAttribute('aria-hidden', 'true');
  // One right-pointing chevron, rotated 90° to point down when open.
  chevron.textContent = '▸';
  button.replaceChildren(label, chevron);
  button.type = 'button';
  button.classList.add('btn', 'btn-secondary', 'btn-toggle');
  button.setAttribute('aria-controls', region.id);
  button.setAttribute('aria-expanded', 'false');
  region.hidden = true;
  button.addEventListener('click', () => {
    const open = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(open));
    label.textContent = open ? labels.hide : labels.show;
    region.hidden = !open;
  });
}
