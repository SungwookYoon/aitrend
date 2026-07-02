import Anthropic from '@anthropic-ai/sdk';
import { config, mockMode } from '../config.js';
import { recordClaudeCall, type Operation } from './costTracker.js';

const client = mockMode.claude
  ? null
  : new Anthropic({ apiKey: config.anthropicApiKey });

export type SummaryResult = {
  oneLine: string;
  bullets: string[];
  keywords: string[];
};

export type OutlineGroup = { emoji: string; label: string; bullets: string[] };
export type StepItem = { n: number; title: string };
export type DetailSection = { n: number; title: string; oneLine: string; bullets: string[] };
export type QuizQuestion = {
  q: string;
  choices: [string, string, string, string];
  answerIdx: 0 | 1 | 2 | 3;
  explanation: string;
};

export type LearningContent = {
  description: string;
  hashtags: string[];
  outline: OutlineGroup[];
  steps: StepItem[];
  details: DetailSection[];
  quiz: QuizQuestion[];
};

export type LearningGenResult = {
  items: Array<{
    text: string;
    bulletIdx?: number;
    difficulty: 'easy' | 'medium' | 'hard';
    estMinutes: number;
  }>;
};

export type TopicCluster = {
  label: string;
  desc: string;
  videoIds: string[];
  momentum: number;
};

export type WebtoonScene = {
  bulletIdx: number;
  prompt: string;
};

const SUMMARY_SYSTEM = `당신은 한국어 AI 유튜브 콘텐츠 큐레이터다.
자막에서 잡담·인사·광고를 걸러내고 정보 가치 있는 부분만 뽑는다.
응답은 반드시 JSON 한 덩어리. 다른 텍스트 금지.`;

async function callJson<T>(
  system: string,
  user: string,
  maxTokens = 2000,
  operation: Operation = 'summary'
): Promise<T> {
  if (!client) throw new Error('Claude client not initialized (mock mode)');

  // When the transcript is thin/empty (e.g. yt-dlp got rate-limited), Claude
  // sometimes replies in prose ("자막이 없어 요약할 수 없습니다") with no JSON at
  // all. Retry once with a forceful JSON-only nudge before giving up.
  let m: RegExpMatchArray | null = null;
  for (let attempt = 0; attempt < 2 && !m; attempt++) {
    const content =
      attempt === 0
        ? user
        : `${user}\n\n반드시 위 스키마의 JSON 객체 하나만 출력하라. 자료가 부족하면 제목·키워드만으로 합리적으로 채워라. 설명·사과·코드펜스 금지.`;
    const res = await client.messages.create({
      model: config.anthropicModel,
      max_tokens: maxTokens,
      system,
      messages: [{ role: 'user', content }],
    });
    recordClaudeCall({
      operation,
      model: config.anthropicModel,
      inputTokens: res.usage?.input_tokens ?? 0,
      outputTokens: res.usage?.output_tokens ?? 0,
    });
    // A max_tokens stop means the JSON was cut off mid-structure — surface that
    // clearly instead of letting it fall through as a generic parse failure.
    if (res.stop_reason === 'max_tokens') {
      throw new Error(
        `Claude response truncated at max_tokens=${maxTokens} (operation=${operation}); raise the limit.`
      );
    }
    const text = res.content
      .filter((b): b is Anthropic.TextBlock => b.type === 'text')
      .map((b) => b.text)
      .join('\n');
    m = text.match(/\{[\s\S]*\}/);
  }
  if (!m) throw new Error('No JSON in Claude response');

  // Try strict parse first — that's the happy path. On failure, run a small
  // repair pass that handles the two breakages we see in practice from
  // Claude: (1) /* ... */ or // comments echoed back from the schema example,
  // (2) trailing commas before ] or }. If that still fails, throw the
  // original error with a snippet so we can debug.
  try {
    return JSON.parse(m[0]) as T;
  } catch (err) {
    const repaired = m[0]
      .replace(/\/\*[\s\S]*?\*\//g, '')      // /* ... */ block comments
      .replace(/(^|[^:])\/\/[^\n]*/g, '$1')   // // line comments (avoid breaking URLs)
      .replace(/,(\s*[\]}])/g, '$1');         // trailing commas
    try {
      return JSON.parse(repaired) as T;
    } catch (err2) {
      const at = (err as Error).message.match(/position (\d+)/)?.[1];
      const ctx = at ? m[0].slice(Math.max(0, +at - 80), +at + 80) : m[0].slice(0, 200);
      throw new Error(
        `Claude returned malformed JSON (${(err2 as Error).message}). Context: ...${ctx}...`
      );
    }
  }
}

export async function summarizeTranscript(args: {
  title: string;
  channel: string;
  transcript: string;
}): Promise<SummaryResult> {
  if (mockMode.claude) {
    return {
      oneLine: `${args.title} — 핵심을 자동 요약 (mock 모드).`,
      bullets: [
        `${args.title}의 도입부 핵심`,
        '본문 주요 논점 정리',
        '실용적 인사이트',
        '관련 도구/링크 언급',
      ],
      keywords: ['AI', '트렌드', args.channel],
    };
  }
  const user = `다음 유튜브 영상 자막을 요약하라. 스키마:
{"oneLine":"1문장 핵심 요약","bullets":["핵심 5~10개"],"keywords":["키워드 3~8"]}

영상 제목: ${args.title}
채널: ${args.channel}

자막:
${args.transcript.slice(0, 24000)}`;
  return callJson<SummaryResult>(SUMMARY_SYSTEM, user, 2000, 'summary');
}

export async function generateLearningContent(args: {
  title: string;
  channel: string;
  oneLine: string;
  bullets: string[];
  keywords: string[];
}): Promise<LearningContent> {
  if (mockMode.claude) {
    return mockLearningContent(args);
  }
  const system = `당신은 AI 트렌드 학습 큐레이터다. 영상 요약을 바탕으로 학습자가 체계적으로 따라갈 수 있는 학습 자료를 만든다.
응답은 반드시 JSON 한 덩어리. 한국어로 작성. 각 섹션을 누락하지 말 것.`;

  // Schema example uses prose annotations OUTSIDE the JSON instead of
  // /* ... */ inside it — Claude tends to echo schema comments back into
  // its output, and JSON.parse rejects them. Prose annotations are unambiguous
  // for the model and don't pollute the response.
  const user = `다음 영상 요약으로 학습 자료를 생성하라.

영상 제목: ${args.title}
채널: ${args.channel}
한 줄 요약: ${args.oneLine}
키워드: ${args.keywords.join(', ')}

핵심 bullets:
${args.bullets.map((b, i) => `${i + 1}. ${b}`).join('\n')}

세부 요구사항:
- description: 2~3문장으로 영상 소개
- hashtags: 5~10개, 영문/한글 혼용
- outline: 4~6개 그룹. emoji는 🎯 🛠️ 📊 ⚙️ 🚀 💡 🔥 📚 🌐 🤖 중에서 적절히 선택. 각 그룹 bullets 3~5개
- steps: 5~10개 단계, title은 15자 이내
- details: steps와 동일한 개수, n 값 일치, bullets 3~5개
- quiz: 정확히 5문항, choices 4개 보기, answerIdx는 0~3

응답은 정확히 다음 JSON 스키마. 주석/설명 금지, JSON 한 덩어리만 출력:
{
  "description": "...",
  "hashtags": ["..."],
  "outline": [{"emoji": "🎯", "label": "...", "bullets": ["..."]}],
  "steps": [{"n": 1, "title": "..."}],
  "details": [{"n": 1, "title": "...", "oneLine": "...", "bullets": ["..."]}],
  "quiz": [{"q": "...", "choices": ["A", "B", "C", "D"], "answerIdx": 1, "explanation": "..."}]
}`;
  // Korean learning content (description + hashtags + 4-6 outline groups +
  // 5-10 steps + matching details + 5 quiz items with explanations) routinely
  // exceeds 4k output tokens; the old limit truncated the JSON mid-array and
  // parsing failed. 8k leaves comfortable headroom.
  return callJson<LearningContent>(system, user, 8000, 'learning');
}

function mockLearningContent(args: {
  title: string;
  channel: string;
  oneLine: string;
  bullets: string[];
  keywords: string[];
}): LearningContent {
  const buckets = chunkBullets(args.bullets);
  const emojis = ['🎯', '🛠️', '📊', '🚀', '💡', '🔥'];
  const outline: OutlineGroup[] = buckets.map((bs, i) => ({
    emoji: emojis[i % emojis.length],
    label: `핵심 ${i + 1}: ${shortLabel(bs[0])}`,
    bullets: bs,
  }));

  const steps: StepItem[] = args.bullets.slice(0, 6).map((b, i) => ({
    n: i + 1,
    title: shortLabel(b, 22),
  }));
  const details: DetailSection[] = steps.map((s, i) => ({
    n: s.n,
    title: s.title,
    oneLine: args.bullets[i] ?? args.oneLine,
    bullets: [
      `${args.keywords[i % Math.max(1, args.keywords.length)] ?? 'AI'} 관련 학습 포인트`,
      `${args.title.slice(0, 20)}... 영상의 ${i + 1}번째 핵심`,
      `직접 따라하면서 익히기 권장`,
    ],
  }));

  const quiz: QuizQuestion[] = args.bullets.slice(0, 5).map((b, i) => ({
    q: `다음 중 영상에서 강조한 "${shortLabel(b, 20)}" 관련 내용으로 옳은 것은?`,
    choices: [
      `이 주제와 무관한 일반론`,
      shortLabel(b, 30),
      `반대 의미의 잘못된 진술`,
      `영상에 등장하지 않은 다른 주제`,
    ] as [string, string, string, string],
    answerIdx: 1,
    explanation: `영상에서 "${b}" 라고 언급되었습니다.`,
  }));
  while (quiz.length < 5) {
    quiz.push({
      q: `이 영상의 채널은?`,
      choices: ['알 수 없음', args.channel, '다른 채널', '미정'] as [string, string, string, string],
      answerIdx: 1,
      explanation: `${args.channel} 채널에서 발행된 영상입니다.`,
    });
  }

  return {
    description: `${args.title} — ${args.oneLine}`,
    hashtags: args.keywords.slice(0, 8),
    outline,
    steps,
    details,
    quiz: quiz.slice(0, 5),
  };
}

function chunkBullets(bullets: string[]): string[][] {
  const groups: string[][] = [];
  const size = Math.max(2, Math.ceil(bullets.length / 3));
  for (let i = 0; i < bullets.length; i += size) {
    groups.push(bullets.slice(i, i + size));
  }
  return groups.length ? groups : [['(요약 없음)']];
}

function shortLabel(text: string, max = 18): string {
  const t = text.replace(/^[\-\•\s]+/, '').trim();
  return t.length > max ? t.slice(0, max - 1) + '…' : t;
}

export async function generateLearningItems(args: {
  title: string;
  bullets: string[];
}): Promise<LearningGenResult> {
  if (mockMode.claude) {
    return {
      items: args.bullets.slice(0, 4).map((b, i) => ({
        text: `${b} — 직접 실습해 보기`,
        bulletIdx: i,
        difficulty: i === 0 ? 'easy' : i < 3 ? 'medium' : 'hard',
        estMinutes: 15 + i * 20,
      })),
    };
  }
  const system = `당신은 학습 코치다. 영상 요약 bullets에서 학습자가 직접 해볼 만한 액션 항목을 도출한다. 응답은 JSON.`;
  const user = `다음 bullets에서 액션형 학습 항목 3~6개를 뽑아라.
난이도(easy/medium/hard)와 예상 학습 시간(분) 추정.
이해/암기는 easy, 구현/실험은 medium~hard.

영상 제목: ${args.title}
bullets:
${args.bullets.map((b, i) => `${i}. ${b}`).join('\n')}

JSON 스키마:
{"items":[{"text":"...","bulletIdx":0,"difficulty":"medium","estMinutes":45}]}`;
  return callJson<LearningGenResult>(system, user, 2000, 'learning_items');
}

export async function clusterTrendTopics(args: {
  videos: Array<{ id: string; title: string; oneLine: string; keywords: string[] }>;
}): Promise<{ topics: TopicCluster[] }> {
  if (mockMode.claude) {
    const buckets: Record<string, string[]> = {};
    for (const v of args.videos) {
      const key = v.keywords[0] ?? 'AI';
      buckets[key] = buckets[key] ?? [];
      buckets[key].push(v.id);
    }
    return {
      topics: Object.entries(buckets).map(([label, ids]) => ({
        label,
        desc: `${label} 관련 영상 묶음 (mock)`,
        videoIds: ids,
        momentum: Math.round(Math.random() * 30) / 10,
      })),
    };
  }
  const system = `당신은 AI 콘텐츠 큐레이터다. 의미 기반으로 영상을 토픽 클러스터로 묶고 momentum을 추정한다. JSON만.`;
  const user = `지난 1주간 영상들을 의미 기반 토픽으로 클러스터링.
각 토픽: label(영문/한글), desc(한 줄), videoIds(배열), momentum(0~3, 전주 대비 증가율).

영상 목록:
${args.videos
  .map((v) => `- [${v.id}] ${v.title} | ${v.oneLine} | keywords:${v.keywords.join(',')}`)
  .join('\n')}

JSON: {"topics":[{"label":"...","desc":"...","videoIds":["..."],"momentum":2.1}]}`;
  return callJson<{ topics: TopicCluster[] }>(system, user, 2000, 'topic_cluster');
}

export async function generateWebtoonScenes(args: {
  title: string;
  bullets: string[];
  panels: number;
  style: 'webtoon' | 'manga' | 'sketch';
}): Promise<{ scenes: WebtoonScene[] }> {
  const stylePrefix =
    args.style === 'manga'
      ? 'japanese manga style, black and white, dynamic linework'
      : args.style === 'sketch'
        ? 'pencil sketch style, hand drawn, light shading'
        : 'korean webtoon style, clean line art, soft pastel colors';

  if (mockMode.claude) {
    return {
      scenes: args.bullets.slice(0, args.panels).map((b, i) => ({
        bulletIdx: i,
        prompt: `${stylePrefix}, single panel, scene depicting: ${b}`,
      })),
    };
  }
  const system = `당신은 만화 콘티 작가다. 한국어 요약을 영문 시각 묘사 프롬프트로 변환한다. JSON만.`;
  const user = `다음 bullets에서 시각화하기 좋은 ${args.panels}개 장면을 골라 영문 이미지 프롬프트로 변환.
각 prompt는 다음 prefix 포함: "${stylePrefix}, single panel, "

영상 제목: ${args.title}
bullets:
${args.bullets.map((b, i) => `${i}. ${b}`).join('\n')}

JSON: {"scenes":[{"bulletIdx":0,"prompt":"${stylePrefix}, single panel, ..."}]}`;
  return callJson<{ scenes: WebtoonScene[] }>(system, user, 2000, 'webtoon');
}
