import fs from 'node:fs';
import path from 'node:path';
import MarkdownIt from 'markdown-it';
import { db } from '../db/index.js';
import { config } from '../config.js';
import { generateWebtoonScenes } from './claude.js';
import { generateImage } from './kie.js';

const md = new MarkdownIt({ html: true, linkify: true, breaks: true });

export type ReportOptions = {
  title: string;
  videoIds: string[];
  format: 'md' | 'pdf';
  includeWebtoon: boolean;
  panelsPerVideo: 1 | 2 | 4;
  style: 'webtoon' | 'manga' | 'sketch';
};

type VideoRow = {
  id: string;
  title: string;
  channel_title: string;
  published_at: string;
  duration_sec: number;
  one_line: string;
  bullets_json: string;
  keywords_json: string;
  description: string | null;
  hashtags_json: string | null;
  outline_json: string | null;
  steps_json: string | null;
  details_json: string | null;
  quiz_json: string | null;
};

export async function buildReport(opts: ReportOptions): Promise<{ markdown: string; pdf?: Buffer; assetMap: Record<string, string> }> {
  const placeholders = opts.videoIds.map(() => '?').join(',');
  const rows = db
    .prepare(
      `SELECT v.id, v.title, c.title as channel_title, v.published_at, v.duration_sec,
              s.one_line, s.bullets_json, s.keywords_json,
              s.description, s.hashtags_json,
              s.outline_json, s.steps_json, s.details_json, s.quiz_json
       FROM videos v
       LEFT JOIN channels c ON c.id = v.channel_id
       LEFT JOIN summaries s ON s.video_id = v.id
       WHERE v.id IN (${placeholders})`
    )
    .all(...opts.videoIds) as VideoRow[];

  const assetMap: Record<string, string> = {};
  if (opts.includeWebtoon) {
    for (const row of rows) {
      const bullets = JSON.parse(row.bullets_json ?? '[]') as string[];
      const scenesRes = await generateWebtoonScenes({
        title: row.title,
        bullets,
        panels: opts.panelsPerVideo,
        style: opts.style,
      });
      let idx = 0;
      for (const scene of scenesRes.scenes) {
        const filename = `${row.id}_p${idx}.jpg`;
        const out = path.join(config.webtoonDir, filename);
        const cached = db
          .prepare('SELECT image_path FROM webtoon_panels WHERE video_id=? AND panel_idx=?')
          .get(row.id, idx) as { image_path: string } | undefined;
        let finalPath = cached?.image_path && fs.existsSync(cached.image_path)
          ? cached.image_path
          : await generateImage({ prompt: scene.prompt, outPath: out });
        if (!cached) {
          db.prepare(
            'INSERT OR REPLACE INTO webtoon_panels (video_id, panel_idx, scene_prompt, image_path, model) VALUES (?, ?, ?, ?, ?)'
          ).run(row.id, idx, scene.prompt, finalPath, config.kieModel);
        }
        assetMap[`${row.id}:${idx}`] = finalPath;
        idx++;
      }
    }
  }

  const markdown = renderMarkdown(opts, rows, assetMap);

  if (opts.format === 'pdf') {
    const pdf = await renderPdf(opts.title, markdown, assetMap);
    return { markdown, pdf, assetMap };
  }
  return { markdown, assetMap };
}

function renderMarkdown(
  opts: ReportOptions,
  rows: VideoRow[],
  assetMap: Record<string, string>
): string {
  const lines: string[] = [];
  lines.push(`# ${opts.title}`);
  lines.push('');
  lines.push(`> 생성일: ${new Date().toISOString().slice(0, 10)} · 영상 ${rows.length}개`);
  lines.push('');

  const allKw = new Set<string>();
  rows.forEach((r) => {
    const kws = JSON.parse(r.keywords_json ?? '[]') as string[];
    kws.forEach((k) => allKw.add(k));
  });
  if (allKw.size) {
    lines.push('## 이번 보고서 키워드');
    lines.push('');
    lines.push([...allKw].map((k) => `\`#${k}\``).join(' '));
    lines.push('');
  }

  rows.forEach((r, i) => {
    lines.push(`## ${i + 1}. ${r.title}`);
    lines.push('');
    lines.push(`**채널**: ${r.channel_title} · **업로드**: ${r.published_at?.slice(0, 10) ?? '-'} · **길이**: ${fmtDur(r.duration_sec)}`);
    lines.push('');
    lines.push(`🔗 https://youtube.com/watch?v=${r.id}`);
    lines.push('');
    if (r.description) {
      lines.push(`_${r.description}_`);
      lines.push('');
    }
    const tags = JSON.parse(r.hashtags_json ?? '[]') as string[];
    if (tags.length) {
      lines.push(tags.map((k) => `\`#${k}\``).join(' '));
      lines.push('');
    }
    if (opts.includeWebtoon) {
      const imgs: string[] = [];
      for (let p = 0; p < opts.panelsPerVideo; p++) {
        const file = assetMap[`${r.id}:${p}`];
        if (file) imgs.push(`![panel${p}](${path.basename(file)})`);
      }
      if (imgs.length) {
        lines.push(imgs.join(' '));
        lines.push('');
      }
    }
    if (r.one_line) {
      lines.push(`> 💡 ${r.one_line}`);
      lines.push('');
    }

    const outline = JSON.parse(r.outline_json ?? '[]') as Array<{ emoji: string; label: string; bullets: string[] }>;
    if (outline.length) {
      lines.push('### 📋 개요');
      lines.push('');
      outline.forEach((g) => {
        lines.push(`**${g.emoji} ${g.label}**`);
        g.bullets.forEach((b) => lines.push(`- ${b}`));
        lines.push('');
      });
    }

    const steps = JSON.parse(r.steps_json ?? '[]') as Array<{ n: number; title: string }>;
    if (steps.length) {
      lines.push('### 🪜 학습 단계');
      lines.push('');
      steps.forEach((s) => lines.push(`${s.n}. ${s.title}`));
      lines.push('');
    }

    const details = JSON.parse(r.details_json ?? '[]') as Array<{ n: number; title: string; oneLine: string; bullets: string[] }>;
    if (details.length) {
      lines.push('### 📚 상세 내용');
      lines.push('');
      details.forEach((d) => {
        lines.push(`**${d.n}. ${d.title}**`);
        if (d.oneLine) lines.push(d.oneLine);
        d.bullets.forEach((b) => lines.push(`  - ${b}`));
        lines.push('');
      });
    }

    const quiz = JSON.parse(r.quiz_json ?? '[]') as Array<{ q: string; choices: string[]; answerIdx: number; explanation: string }>;
    if (quiz.length) {
      lines.push('### ❓ 퀴즈');
      lines.push('');
      quiz.forEach((q, qi) => {
        lines.push(`**Q${qi + 1}. ${q.q}**`);
        q.choices.forEach((c, ci) => lines.push(`  ${String.fromCharCode(65 + ci)}. ${c}`));
        lines.push(`> 정답: **${String.fromCharCode(65 + q.answerIdx)}** — ${q.explanation}`);
        lines.push('');
      });
    }

    if (!outline.length) {
      // 폴백: 학습 콘텐츠 없으면 기존 bullet 출력
      const bullets = JSON.parse(r.bullets_json ?? '[]') as string[];
      bullets.forEach((b) => lines.push(`- ${b}`));
      lines.push('');
    }

    lines.push('---');
    lines.push('');
  });
  return lines.join('\n');
}

async function renderPdf(
  title: string,
  markdown: string,
  assetMap: Record<string, string>
): Promise<Buffer> {
  // 이미지 경로를 file:// URL로 치환
  let mdRewritten = markdown;
  for (const [, file] of Object.entries(assetMap)) {
    const base = path.basename(file);
    const fileUrl = 'file:///' + file.replace(/\\/g, '/');
    mdRewritten = mdRewritten.split(`(${base})`).join(`(${fileUrl})`);
  }
  const html = `<!doctype html>
<html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>
  body { font-family: -apple-system, "Pretendard", system-ui, sans-serif; color: #37352F; padding: 48px 56px; max-width: 900px; margin: 0 auto; background: #fff; }
  h1 { font-size: 28px; margin-top: 0; }
  h2 { font-size: 18px; border-bottom: 1px solid #EBECED; padding-bottom: 4px; margin-top: 28px; }
  blockquote { border-left: 3px solid #2E7CD8; margin: 8px 0; padding: 8px 12px; background: #F7F6F3; color: #37352F; }
  code { background: #F1EFEC; padding: 1px 5px; border-radius: 3px; font-size: 13px; }
  ul { padding-left: 20px; }
  li { margin: 4px 0; line-height: 1.55; }
  hr { border: none; border-top: 1px solid #EBECED; margin: 24px 0; }
  img { max-width: 48%; border: 1px solid #EBECED; border-radius: 6px; margin: 4px 4px 8px 0; }
  a { color: #2E7CD8; text-decoration: none; }
</style>
</head><body>${md.render(mdRewritten)}</body></html>`;

  // Lazy import puppeteer
  const { default: puppeteer } = await import('puppeteer');
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0' });
    const pdf = await page.pdf({ format: 'A4', printBackground: true, margin: { top: '20mm', bottom: '20mm', left: '16mm', right: '16mm' } });
    return Buffer.from(pdf);
  } finally {
    await browser.close();
  }
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
}

function fmtDur(sec: number) {
  if (!sec) return '-';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
