import QRCode from 'qrcode';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db } from '../db/index.js';
import { translateCached, type Lang } from './translate.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// scripts/render-pdf.mjs lives at backend/scripts/, this file is backend/{src|dist}/services/.
const RENDER_SCRIPT = path.resolve(__dirname, '..', '..', 'scripts', 'render-pdf.mjs');

function htmlToPdf(html: string, timeoutMs = 30_000): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [RENDER_SCRIPT], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    const chunks: Buffer[] = [];
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error(`render-pdf timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    child.stdout.on('data', (c) => chunks.push(c));
    child.stderr.on('data', (c) => (stderr += c.toString()));
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) return reject(new Error(`render-pdf exit ${code}: ${stderr.trim()}`));
      resolve(Buffer.concat(chunks));
    });
    child.stdin.write(html, 'utf8');
    child.stdin.end();
  });
}

type SummaryRow = {
  one_line: string;
  bullets_json: string;
  keywords_json: string;
  description: string | null;
  hashtags_json: string | null;
  outline_json: string | null;
  steps_json: string | null;
  details_json: string | null;
  quiz_json: string | null;
  curator_note: string | null;
};

type VideoRow = {
  id: string;
  title: string;
  channel_title: string;
  channel_handle: string;
  published_at: string | null;
  duration_sec: number | null;
};

type LearningPayload = {
  oneLine: string;
  bullets: string[];
  outline: Array<{ emoji: string; label: string; bullets: string[] }>;
  steps: Array<{ n: number; title: string }>;
  details: Array<{ n: number; title: string; oneLine: string; bullets: string[] }>;
  quiz: Array<{ q: string; choices: string[]; answerIdx: number; explanation: string }>;
  description: string;
  hashtags: string[];
};

export async function generateVideoPdf(args: { videoId: string; lang: Lang }): Promise<{ buffer: Buffer; filename: string }> {
  const { videoId, lang } = args;
  const t0 = Date.now();
  const log = (m: string) => console.log(`[pdf:${videoId}] +${Date.now() - t0}ms ${m}`);
  log('start');
  const v = db
    .prepare(
      `SELECT v.id, v.title, c.title as channel_title, c.handle as channel_handle,
              v.published_at, v.duration_sec
         FROM videos v LEFT JOIN channels c ON c.id = v.channel_id
        WHERE v.id = ?`
    )
    .get(videoId) as VideoRow | undefined;
  if (!v) throw new Error('video not found');

  const sum = db
    .prepare(
      `SELECT one_line, bullets_json, keywords_json, description, hashtags_json,
              outline_json, steps_json, details_json, quiz_json, curator_note
         FROM summaries WHERE video_id = ?`
    )
    .get(videoId) as SummaryRow | undefined;
  if (!sum) throw new Error('summary required first — open the video page once to generate it');

  const basePayload: LearningPayload = {
    oneLine: sum.one_line,
    bullets: JSON.parse(sum.bullets_json ?? '[]'),
    outline: sum.outline_json ? JSON.parse(sum.outline_json) : [],
    steps: sum.steps_json ? JSON.parse(sum.steps_json) : [],
    details: sum.details_json ? JSON.parse(sum.details_json) : [],
    quiz: sum.quiz_json ? JSON.parse(sum.quiz_json) : [],
    description: sum.description ?? '',
    hashtags: sum.hashtags_json ? JSON.parse(sum.hashtags_json) : [],
  };

  // Translate the learning payload as a whole (uses existing cache)
  const localized = await translateCached<LearningPayload>({
    scope: 'learning',
    refId: videoId,
    lang,
    payload: basePayload,
  });

  // Translate the title separately (its own cache)
  let title = v.title;
  if (lang !== 'ko') {
    const t = await translateCached<{ text: string }>({
      scope: 'video_title',
      refId: videoId,
      lang,
      payload: { text: title },
    });
    title = t.text;
  }

  log('translation done');
  const youtubeUrl = `https://youtube.com/watch?v=${videoId}`;
  const qrDataUrl = await QRCode.toDataURL(youtubeUrl, { margin: 1, scale: 6, errorCorrectionLevel: 'M' });
  log('qr generated');

  const html = renderHtml({
    title,
    channel: v.channel_title ?? '',
    handle: v.channel_handle ?? '',
    publishedAt: v.published_at,
    durationSec: v.duration_sec,
    youtubeUrl,
    qrDataUrl,
    curatorNote: sum.curator_note,
    lang,
    ...localized,
  });

  log('rendering pdf via child process');
  const pdf = await htmlToPdf(html);
  log(`pdf rendered (${pdf.length} bytes)`);
  const safeTitle = (title || videoId).replace(/[\\/:*?"<>|]/g, '').slice(0, 60).trim() || videoId;
  return {
    buffer: pdf,
    filename: `${safeTitle}.pdf`,
  };
}

function fmtDur(sec: number | null) {
  if (!sec) return '-';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function escapeHtml(s: string): string {
  return s.replace(/[<>&"']/g, (c) =>
    ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c] as string
  );
}

function labels(lang: Lang) {
  if (lang === 'en')
    return {
      genAt: 'Generated',
      qr: 'Scan to open the video',
      curator: "Editor's note",
      summary: 'Summary',
      outline: 'Outline',
      steps: 'Learning steps',
      details: 'Details',
      quiz: 'Quiz',
      answer: 'Answer',
      source: 'Source',
    };
  if (lang === 'ja')
    return {
      genAt: '生成日',
      qr: 'スキャンして動画を開く',
      curator: 'エディターズノート',
      summary: '要約',
      outline: '概要',
      steps: '学習ステップ',
      details: '詳細',
      quiz: 'クイズ',
      answer: '正解',
      source: '出典',
    };
  return {
    genAt: '생성일',
    qr: '스캔하여 영상 보기',
    curator: '에디터 노트',
    summary: '요약',
    outline: '개요',
    steps: '학습 단계',
    details: '상세 내용',
    quiz: '퀴즈',
    answer: '정답',
    source: '출처',
  };
}

function renderHtml(args: LearningPayload & {
  title: string;
  channel: string;
  handle: string;
  publishedAt: string | null;
  durationSec: number | null;
  youtubeUrl: string;
  qrDataUrl: string;
  curatorNote: string | null;
  lang: Lang;
}): string {
  const L = labels(args.lang);
  const today = new Date().toISOString().slice(0, 10);
  const meta = [args.channel && escapeHtml(args.channel), args.publishedAt?.slice(0, 10), fmtDur(args.durationSec)]
    .filter(Boolean)
    .join(' · ');

  const hashtagHtml = args.hashtags?.length
    ? `<div class="tags">${args.hashtags.map((h) => `<span>#${escapeHtml(h)}</span>`).join('')}</div>`
    : '';

  const curatorHtml = args.curatorNote
    ? `<aside class="curator">
         <div class="curator-label">${L.curator}</div>
         <p>${escapeHtml(args.curatorNote)}</p>
       </aside>`
    : '';

  const summaryHtml = `
    <section class="block">
      <h2>${L.summary}</h2>
      <blockquote>${escapeHtml(args.oneLine)}</blockquote>
      <ul>${args.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>
    </section>`;

  const outlineHtml = args.outline?.length
    ? `<section class="block">
         <h2>${L.outline}</h2>
         ${args.outline
           .map(
             (g, i) => `
             <article class="outline-group">
               <header>
                 <span class="num">${String(i + 1).padStart(2, '0')}</span>
                 <h3>${escapeHtml(g.label)}</h3>
               </header>
               <ul>${g.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>
             </article>`
           )
           .join('')}
       </section>`
    : '';

  const stepsHtml = args.steps?.length
    ? `<section class="block">
         <h2>${L.steps}</h2>
         <ol class="steps">${args.steps.map((s) => `<li>${escapeHtml(s.title)}</li>`).join('')}</ol>
       </section>`
    : '';

  const detailsHtml = args.details?.length
    ? `<section class="block">
         <h2>${L.details}</h2>
         ${args.details
           .map(
             (d) => `
             <article class="detail">
               <h3><span class="num">#${d.n}</span> ${escapeHtml(d.title)}</h3>
               ${d.oneLine ? `<p class="lead">${escapeHtml(d.oneLine)}</p>` : ''}
               <ul>${d.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>
             </article>`
           )
           .join('')}
       </section>`
    : '';

  const quizHtml = args.quiz?.length
    ? `<section class="block">
         <h2>${L.quiz}</h2>
         ${args.quiz
           .map(
             (q, i) => `
             <article class="quiz">
               <p class="q"><strong>Q${i + 1}.</strong> ${escapeHtml(q.q)}</p>
               <ol type="A" class="choices">
                 ${q.choices.map((c) => `<li>${escapeHtml(c)}</li>`).join('')}
               </ol>
               <p class="answer"><strong>${L.answer}:</strong> ${String.fromCharCode(65 + q.answerIdx)} — ${escapeHtml(q.explanation)}</p>
             </article>`
           )
           .join('')}
       </section>`
    : '';

  return `<!doctype html>
<html lang="${args.lang}">
<head>
<meta charset="utf-8">
<title>${escapeHtml(args.title)}</title>
<style>
  @page { size: A4; }
  * { box-sizing: border-box; }
  body {
    font-family: 'Pretendard', -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans CJK KR", system-ui, sans-serif;
    color: #2A2A2A;
    line-height: 1.55;
    margin: 0;
    font-size: 11pt;
  }
  header.cover {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 16px;
    align-items: start;
    padding-bottom: 14px;
    border-bottom: 2px solid #2E7CD8;
    margin-bottom: 18px;
  }
  header.cover h1 {
    font-size: 18pt;
    line-height: 1.25;
    margin: 0 0 6px;
    color: #1A1A1A;
    letter-spacing: -0.01em;
  }
  header.cover .meta { font-size: 10pt; color: #666; margin-bottom: 6px; }
  .qrbox {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }
  .qrbox img { width: 96px; height: 96px; display: block; }
  .qrbox span { font-size: 8pt; color: #666; }
  .tags { margin-top: 6px; }
  .tags span {
    display: inline-block;
    font-size: 8.5pt;
    color: #555;
    background: #F1EFEC;
    border-radius: 3px;
    padding: 2px 6px;
    margin: 2px 4px 2px 0;
  }
  aside.curator {
    background: #FFFBEB;
    border-left: 3px solid #F59E0B;
    padding: 10px 14px;
    border-radius: 4px;
    margin: 14px 0;
  }
  aside.curator .curator-label {
    font-size: 8pt;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: #92400E;
    font-weight: 700;
    margin-bottom: 3px;
  }
  aside.curator p { margin: 0; }
  .block { margin-top: 22px; page-break-inside: avoid; }
  h2 {
    font-size: 13pt;
    color: #1A1A1A;
    border-bottom: 1px solid #E5E5E5;
    padding-bottom: 4px;
    margin: 0 0 12px;
    letter-spacing: -0.005em;
  }
  blockquote {
    margin: 0 0 10px;
    padding: 8px 12px;
    border-left: 3px solid #2E7CD8;
    background: #F4F8FD;
    font-size: 11.5pt;
  }
  ul, ol { margin: 4px 0 6px; padding-left: 22px; }
  li { margin: 2.5px 0; }
  .outline-group { margin-bottom: 12px; page-break-inside: avoid; }
  .outline-group header { display: flex; align-items: baseline; gap: 8px; }
  .outline-group .num {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 9pt;
    color: #999;
  }
  .outline-group h3 {
    margin: 0 0 4px;
    font-size: 11.5pt;
    color: #1A1A1A;
  }
  ol.steps li { padding: 3px 0; }
  .detail { padding: 10px 12px; border: 1px solid #ECECEC; border-radius: 4px; margin-bottom: 10px; page-break-inside: avoid; }
  .detail h3 { margin: 0 0 4px; font-size: 11.5pt; }
  .detail .num { font-family: ui-monospace, monospace; color: #999; font-size: 9pt; margin-right: 4px; }
  .detail .lead { margin: 4px 0 6px; color: #444; }
  .quiz { padding: 8px 0 12px; border-bottom: 1px dashed #E5E5E5; page-break-inside: avoid; }
  .quiz:last-child { border-bottom: none; }
  .quiz .q { margin: 0 0 4px; }
  ol.choices { margin: 4px 0; padding-left: 26px; }
  ol.choices li { margin: 1px 0; }
  .quiz .answer { margin: 6px 0 0; padding: 4px 8px; background: #ECFDF5; border-left: 2px solid #10B981; font-size: 10pt; color: #065F46; }
  footer {
    margin-top: 28px;
    padding-top: 10px;
    border-top: 1px solid #E5E5E5;
    font-size: 8.5pt;
    color: #888;
    display: flex;
    justify-content: space-between;
  }
  footer a { color: #2E7CD8; text-decoration: none; word-break: break-all; }
</style>
</head>
<body>
  <header class="cover">
    <div>
      <h1>${escapeHtml(args.title)}</h1>
      <div class="meta">${meta}</div>
      ${hashtagHtml}
    </div>
    <div class="qrbox">
      <img src="${args.qrDataUrl}" alt="QR" />
      <span>${L.qr}</span>
    </div>
  </header>

  ${curatorHtml}
  ${summaryHtml}
  ${outlineHtml}
  ${stepsHtml}
  ${detailsHtml}
  ${quizHtml}

  <footer>
    <span>AITrend · ${L.genAt} ${today}</span>
    <a href="${args.youtubeUrl}">${args.youtubeUrl}</a>
  </footer>
</body>
</html>`;
}
