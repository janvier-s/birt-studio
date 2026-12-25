// Reads the answer of an agent while it is being written.

/**
 * `say` gets the text for the user, `fail` what went wrong. Claude Code writes one JSON object per line; the other
 * agents write the text itself. A line that is not JSON is shown as it is: it can only be a message of the program.
 */
export function answerReader(agent, say, fail) {
  if (agent !== 'claude') return { push: say, end() {} };
  let rest = '';
  let spoken = false;

  function read(message) {
    // What a helper of the agent writes is not the answer
    if (message.parent_tool_use_id) return;
    const event = message.type === 'stream_event' ? message.event : null;
    if (event?.type === 'content_block_start' && event.content_block?.type === 'text' && spoken) say('\n\n');
    if (event?.type === 'content_block_delta' && event.delta?.type === 'text_delta' && event.delta.text) {
      say(event.delta.text);
      spoken = true;
    }
    if (message.type === 'result') {
      const text = message.result || (message.errors ?? []).join('\n') || message.subtype || '';
      if (message.is_error) fail(text);
      else if (!spoken) say(text);
    }
  }

  function line(text) {
    if (!text.trim()) return;
    let message;
    try {
      message = JSON.parse(text);
    } catch {
      // Not an object of Claude Code
    }
    if (message && typeof message === 'object') read(message);
    else say(`${text}\n`);
  }

  return {
    push(chunk) {
      const lines = (rest + chunk).split('\n');
      rest = lines.pop();
      lines.forEach(line);
    },
    end() {
      line(rest);
      rest = '';
    },
  };
}
