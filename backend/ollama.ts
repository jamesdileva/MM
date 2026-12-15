import type { FetchLike } from './scrapers/http';

export const DEFAULT_OLLAMA_BASE_URL = 'http://127.0.0.1:11434';

export interface OllamaClientOptions {
  fetchFn?: FetchLike;
  baseUrl?: string;
  timeoutMs?: number;
}

export interface OllamaChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

function resolveFetch(options: OllamaClientOptions): FetchLike {
  return options.fetchFn ?? ((url, init) => fetch(url, init));
}

async function requestText(
  options: OllamaClientOptions,
  path: string,
  init: { method?: string; body?: string },
  timeoutMs: number,
): Promise<string> {
  const baseUrl = (options.baseUrl ?? DEFAULT_OLLAMA_BASE_URL).replace(/\/+$/, '');
  const response = await resolveFetch(options)(`${baseUrl}${path}`, {
    method: init.method ?? 'GET',
    headers: init.body ? { 'Content-Type': 'application/json' } : undefined,
    body: init.body,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await response.text();
  if (response.status < 200 || response.status >= 300) {
    throw new Error(`Ollama HTTP ${response.status}: ${text.slice(0, 200)}`);
  }
  return text;
}

/** Lists locally installed model names via GET /api/tags. */
export async function listOllamaModels(
  options: OllamaClientOptions = {},
): Promise<string[]> {
  const text = await requestText(options, '/api/tags', {}, options.timeoutMs ?? 3000);
  const parsed = JSON.parse(text) as { models?: { name?: unknown }[] };
  const models = Array.isArray(parsed.models) ? parsed.models : [];
  return models
    .map((m) => (typeof m.name === 'string' ? m.name : ''))
    .filter((name) => name !== '');
}

export interface OllamaStatus {
  reachable: boolean;
  models: string[];
}

export async function checkOllama(
  options: OllamaClientOptions = {},
): Promise<OllamaStatus> {
  try {
    return { reachable: true, models: await listOllamaModels(options) };
  } catch {
    return { reachable: false, models: [] };
  }
}

/** Single-turn chat completion (stream:false) returning assistant text. */
export async function chatWithOllama(
  options: OllamaClientOptions & { model: string },
  messages: OllamaChatMessage[],
): Promise<string> {
  const text = await requestText(
    options,
    '/api/chat',
    {
      method: 'POST',
      body: JSON.stringify({
        model: options.model,
        messages,
        stream: false,
        options: { temperature: 0.2 },
      }),
    },
    options.timeoutMs ?? 120000,
  );
  const parsed = JSON.parse(text) as { message?: { content?: unknown } };
  const content = parsed.message?.content;
  if (typeof content !== 'string' || content.trim() === '') {
    throw new Error('Ollama returned an empty response');
  }
  return content.trim();
}
