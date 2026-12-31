import type { Mode } from './tools';

export type Prediction = {category: string; evidence: string[]};
export type Source = {paragraph: number; passage: string};
type Chunk = {text: string; done: boolean; sources?: Source[]};

function isChunk(value: unknown): value is Chunk {
  return !!value && typeof value === 'object' && 'text' in value && typeof value.text === 'string'
    && 'done' in value && typeof value.done === 'boolean' && (!('sources' in value) ||
      (Array.isArray(value.sources) && value.sources.every(s => Number.isInteger(s?.paragraph) && typeof s.passage === 'string')));
}

export async function analyse(action: Mode | 'explain', text: string, question: string,
  signal: AbortSignal, append: (delta: string) => void): Promise<Prediction | Source[]> {
  const response = await fetch('/api/' + action, {method: 'POST', signal,
    headers: {'Content-Type': 'application/json'}, body: JSON.stringify({text, question})});
  if (!response.ok || !response.body) {
    if (response.status === 429) throw Error('Qwen is busy. Try again in a moment.');
    if (response.status === 413) throw Error('Use a shorter document with at most 100 passages.');
    if (response.status === 503) throw Error('Check Ollama and the local models: qwen2.5:14b and all-minilm:22m.');
    throw Error('Check the input and try again.');
  }
  if (action === 'log') {
    const value = await response.json();
    if (typeof value?.category !== 'string' || !Array.isArray(value.evidence)
        || !value.evidence.every((item: unknown) => typeof item === 'string')) throw Error('Invalid classification.');
    return value;
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  try {
    while (true) {
      const {value, done} = await reader.read();
      if (done) throw Error('Stream interrupted. The response is incomplete.');
      const lines = (buffer + value).split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const event: unknown = JSON.parse(line);
        if (!isChunk(event)) throw Error('Unexpected response from the model.');
        append(event.text);
        if (event.done) return event.sources ?? [];
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}
