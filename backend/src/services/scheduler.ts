import { buildWeeklyDigest } from './digest.js';

const KST_OFFSET_H = 9; // UTC+9
const TARGET_DOW = 1; // Monday in KST
const TARGET_HOUR_KST = 8; // 08:00 KST

function nowKst(): { dow: number; hour: number; iso: string } {
  const utc = new Date();
  const kst = new Date(utc.getTime() + KST_OFFSET_H * 3600 * 1000);
  return { dow: kst.getUTCDay(), hour: kst.getUTCHours(), iso: kst.toISOString() };
}

let lastFiredId: string | null = null;

function tickKey(): string {
  const { dow, hour, iso } = nowKst();
  // Fire only once per Monday-08:00 KST window (between 08:00 and 09:00).
  if (dow === TARGET_DOW && hour === TARGET_HOUR_KST) {
    return iso.slice(0, 10) + '-' + hour;
  }
  return '';
}

export function startWeeklyDigestCron() {
  const tick = () => {
    try {
      const key = tickKey();
      if (!key || key === lastFiredId) return;
      const rec = buildWeeklyDigest({ force: false });
      lastFiredId = key;
      console.log(`[digest] built ${rec.id} (${rec.weekStart}~${rec.weekEnd}) — ${rec.videoIds.length} videos`);
    } catch (err) {
      console.warn('[digest] build failed:', (err as Error).message);
    }
  };
  // Check every 10 minutes; cheap and avoids heavy cron deps.
  tick();
  setInterval(tick, 10 * 60 * 1000);
}
