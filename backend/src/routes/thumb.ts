import { Router } from 'express';
import { db } from '../db/index.js';

export const thumbRouter = Router();

const PALETTES: Array<[string, string, string]> = [
  ['#FFE5E5', '#FFB4B4', '#7A1F1F'],
  ['#E5F1FF', '#A8C7F0', '#0F3D7A'],
  ['#E7F8E5', '#A6D9A0', '#1F5A1A'],
  ['#FFF3DC', '#F4CE83', '#6B4A0A'],
  ['#F1E5FF', '#C8A8F0', '#3D0F7A'],
  ['#DFF7F4', '#7FCEC2', '#0E4A41'],
  ['#FFE5F4', '#F6A8C9', '#7A1F4D'],
  ['#EEF0F2', '#B7BFC8', '#2A323A'],
];

thumbRouter.get('/:id', (req, res) => {
  const id = req.params.id;
  const v = db
    .prepare('SELECT v.title, c.title as channel_title FROM videos v LEFT JOIN channels c ON c.id=v.channel_id WHERE v.id = ?')
    .get(id) as { title: string; channel_title: string } | undefined;

  const title = v?.title ?? id;
  const channel = v?.channel_title ?? '';

  const hash = [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
  const [bg1, bg2, fg] = PALETTES[hash % PALETTES.length];

  // 한국어 타이틀을 30자씩 줄바꿈 (대략)
  const lines = wrapTitle(title, 22, 3);
  const fontSize = 38;
  const lineH = 48;
  const totalH = lines.length * lineH;
  const startY = 360 / 2 - totalH / 2 + fontSize - 10;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" width="640" height="360">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${bg1}"/>
      <stop offset="100%" stop-color="${bg2}"/>
    </linearGradient>
  </defs>
  <rect width="640" height="360" fill="url(#bg)"/>
  <g font-family="-apple-system, 'Pretendard', system-ui, sans-serif" fill="${fg}">
    ${lines
      .map(
        (line, i) =>
          `<text x="32" y="${startY + i * lineH}" font-size="${fontSize}" font-weight="700">${escapeXml(line)}</text>`
      )
      .join('\n    ')}
    <text x="32" y="332" font-size="18" opacity="0.65">▶ ${escapeXml(channel)}</text>
  </g>
  <g fill="${fg}" opacity="0.18">
    <circle cx="560" cy="80" r="44"/>
  </g>
  <g fill="#fff" opacity="0.95" transform="translate(560,80)">
    <polygon points="-12,-16 16,0 -12,16"/>
  </g>
</svg>`;

  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(svg);
});

function wrapTitle(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.split(/(\s+)/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if ((current + w).length > maxChars && current.trim()) {
      lines.push(current.trim());
      current = w.trimStart();
      if (lines.length >= maxLines - 1) break;
    } else {
      current += w;
    }
  }
  if (current.trim() && lines.length < maxLines) lines.push(current.trim());
  // 마지막 줄이 잘리면 ellipsis
  const consumed = lines.join(' ').length;
  if (consumed < text.length && lines.length === maxLines) {
    const last = lines[lines.length - 1];
    lines[lines.length - 1] =
      last.length > maxChars - 1 ? last.slice(0, maxChars - 1) + '…' : last + '…';
  }
  return lines.length ? lines : [text];
}

function escapeXml(s: string): string {
  return s.replace(/[<>&"']/g, (c) =>
    ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c] as string
  );
}
