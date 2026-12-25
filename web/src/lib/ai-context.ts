/** What the AI receives as selected element. The one the user took out of the chat stays out until another is selected. */
export function aiSelection(id: number, dropped: number | null): { sent: number | null; dropped: number | null } {
  return id === dropped ? { sent: null, dropped } : { sent: id, dropped: null };
}
