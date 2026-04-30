import { db } from '../db/index.js';

// Anthropic published prices ($ per 1M tokens). Update when Anthropic changes pricing.
// (Approximate; we surface this in-app so consumers can see how costs accumulate.)
const PRICE: Record<string, { input: number; output: number }> = {
  'claude-sonnet-4-6': { input: 3.0, output: 15.0 },
  'claude-sonnet-4-20250514': { input: 3.0, output: 15.0 },
  'claude-haiku-4-5-20251001': { input: 0.8, output: 4.0 },
  'claude-haiku-4-5': { input: 0.8, output: 4.0 },
};

function priceFor(model: string) {
  return PRICE[model] ?? PRICE['claude-sonnet-4-6'];
}

export type Provider = 'claude' | 'kie';
export type Operation =
  | 'summary'
  | 'learning'
  | 'translate'
  | 'topic_cluster'
  | 'learning_items'
  | 'webtoon';

const insert = db.prepare(
  'INSERT INTO api_calls (provider, operation, model, input_tokens, output_tokens, cost_usd) VALUES (?, ?, ?, ?, ?, ?)'
);

export function recordClaudeCall(args: {
  operation: Operation;
  model: string;
  inputTokens: number;
  outputTokens: number;
}) {
  const p = priceFor(args.model);
  const cost = (args.inputTokens / 1_000_000) * p.input + (args.outputTokens / 1_000_000) * p.output;
  insert.run('claude', args.operation, args.model, args.inputTokens, args.outputTokens, cost);
  return cost;
}

export function recordKieCall(args: { operation: Operation; estimateUsd?: number }) {
  // Kie Flux Kontext ≈ $0.02 per panel as of writing
  const cost = args.estimateUsd ?? 0.02;
  insert.run('kie', args.operation, 'flux-kontext-pro', null, null, cost);
  return cost;
}

export function recordPageView(path: string) {
  db.prepare('INSERT INTO page_views (path) VALUES (?)').run(path);
}
