// Use the same list in the settings panel and in outgoing searches. An explicit
// empty selection is intentional. A list containing only retired IDs is stale.
export function resolvePluginSelection(available: string[], saved: unknown): string[] {
  if (!Array.isArray(saved)) return available;
  if (!saved.length) return [];
  const selected = new Set(saved);
  // Older backends can still expose imjiaozi as its own selectable plugin.
  if (selected.has('imjiaozi') && !available.includes('imjiaozi')) {
    selected.add('quarkres');
  }
  const active = available.filter(name => selected.has(name));
  return active.length ? active : available;
}
