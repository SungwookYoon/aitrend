import Anthropic from '@anthropic-ai/sdk';
import { config, mockMode } from '../config.js';
import { db } from '../db/index.js';
import { recordClaudeCall } from './costTracker.js';

const client = mockMode.claude ? null : new Anthropic({ apiKey: config.anthropicApiKey });

export type Lang = 'ko' | 'en' | 'ja';

const LANG_NAMES: Record<Lang, string> = {
  ko: 'Korean',
  en: 'English',
  ja: 'Japanese',
};

const SYSTEM = `You are a high-quality bilingual translator for tech/AI content.
You translate JSON payloads while preserving:
- the exact JSON structure and keys
- proper nouns, brand names, model names, code identifiers (GPT, Claude, OpenAI, RAG, LLM, MCP, etc.)
- numbers, URLs, hashtag tokens

Translate every string VALUE to the target language. Keep keys unchanged. Output JSON only.`;

async function callClaudeJson<T>(payload: unknown, lang: Lang): Promise<T> {
  if (!client) throw new Error('Claude not configured');
  const user = `Target language: ${LANG_NAMES[lang]} (${lang})

Translate every string value in this JSON to the target language while preserving structure and proper nouns. Respond with the translated JSON only, no commentary.

JSON:
${JSON.stringify(payload)}`;
  // Use a smaller, faster model for translation — Haiku handles structural
  // JSON-string translation accurately at a fraction of Sonnet's cost.
  const res = await client.messages.create({
    model: config.anthropicTranslateModel,
    max_tokens: 4096,
    system: SYSTEM,
    messages: [{ role: 'user', content: user }],
  });
  recordClaudeCall({
    operation: 'translate',
    model: config.anthropicTranslateModel,
    inputTokens: res.usage?.input_tokens ?? 0,
    outputTokens: res.usage?.output_tokens ?? 0,
  });
  const text = res.content
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('\n');
  // Strip markdown fences if Claude returned them
  const jsonMatch = text.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
  if (!jsonMatch) throw new Error('No JSON in translation response');
  return JSON.parse(jsonMatch[0]) as T;
}

/**
 * Returns a translated copy of `payload` in the requested language. Caches the
 * result so repeated reads cost nothing. If the target language is Korean (the
 * canonical generation language), the original payload is returned unchanged.
 */
export async function translateCached<T>(args: {
  scope: string;
  refId: string;
  lang: Lang;
  payload: T;
}): Promise<T> {
  if (args.lang === 'ko') return args.payload;
  if (mockMode.claude) return args.payload;

  const cached = db
    .prepare('SELECT payload_json FROM translations WHERE scope = ? AND ref_id = ? AND lang = ?')
    .get(args.scope, args.refId, args.lang) as { payload_json: string } | undefined;
  if (cached?.payload_json) {
    try {
      return JSON.parse(cached.payload_json) as T;
    } catch {
      /* fall through to regenerate */
    }
  }

  const translated = await callClaudeJson<T>(args.payload, args.lang);
  db.prepare(
    'INSERT OR REPLACE INTO translations (scope, ref_id, lang, payload_json) VALUES (?, ?, ?, ?)'
  ).run(args.scope, args.refId, args.lang, JSON.stringify(translated));
  return translated;
}

/**
 * Batch-translate a list of {id, text} entries. Each entry is cached
 * individually under (scope, id, lang) so a partial cache hit only triggers
 * a Claude call for the missing ones.
 */
export async function translateBatch<T extends { id: string; text: string }>(args: {
  scope: string;
  lang: Lang;
  items: T[];
}): Promise<T[]> {
  if (args.lang === 'ko' || mockMode.claude || args.items.length === 0) return args.items;

  // Pull existing cache entries in one SELECT
  const placeholders = args.items.map(() => '?').join(',');
  const cached = db
    .prepare(
      `SELECT ref_id, payload_json FROM translations WHERE scope = ? AND lang = ? AND ref_id IN (${placeholders})`
    )
    .all(args.scope, args.lang, ...args.items.map((i) => i.id)) as Array<{
    ref_id: string;
    payload_json: string;
  }>;

  const cacheMap = new Map<string, string>();
  for (const row of cached) {
    try {
      const obj = JSON.parse(row.payload_json) as { text: string };
      if (obj?.text) cacheMap.set(row.ref_id, obj.text);
    } catch {
      /* ignore malformed cache */
    }
  }

  const missing = args.items.filter((i) => !cacheMap.has(i.id));
  if (missing.length > 0) {
    try {
      const payload = missing.map((m) => ({ id: m.id, text: m.text }));
      const translated = await callClaudeJson<Array<{ id: string; text: string }>>(payload, args.lang);
      const insert = db.prepare(
        'INSERT OR REPLACE INTO translations (scope, ref_id, lang, payload_json) VALUES (?, ?, ?, ?)'
      );
      const tx = db.transaction(() => {
        for (const t of translated) {
          if (!t?.id || !t?.text) continue;
          cacheMap.set(t.id, t.text);
          insert.run(args.scope, t.id, args.lang, JSON.stringify({ text: t.text }));
        }
      });
      tx();
    } catch (err) {
      console.warn('[translateBatch] failed:', (err as Error).message);
      // Fall through — return items with whatever cache we had
    }
  }

  return args.items.map((i) => ({ ...i, text: cacheMap.get(i.id) ?? i.text }));
}

export function isLang(v: unknown): v is Lang {
  return v === 'ko' || v === 'en' || v === 'ja';
}

export function parseLang(v: unknown, fallback: Lang = 'ko'): Lang {
  return isLang(v) ? v : fallback;
}
