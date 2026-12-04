import type { Fixture } from './fixtures';

/** Fill the Fixture_Picker from the bundled Fixtures and report the chosen one. */
export function createFixturePicker(
  select: HTMLSelectElement,
  fixtures: readonly Fixture[],
  onPick: (fixture: Fixture) => void,
): { select(name: string): void } {
  const doc = select.ownerDocument;
  select.replaceChildren(
    ...fixtures.map((f) => {
      const option = doc.createElement('option');
      option.value = f.name;
      option.textContent = `${f.label} (${f.name})`;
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
  };
}