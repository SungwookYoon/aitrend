import { db } from '../db/index.js';
import { mockMode } from '../config.js';

export type ScoreInputs = {
  channelId: string;
  subs: number;
  viewVelocity7d: number;
  trendingKeywordMatch: number;
  engagementRate: number;
  uploadRecency: number;
  externalBuzz: number;
};

const W = {
  subs: 0.2,
  velocity: 0.25,
  trend: 0.25,
  engagement: 0.15,
  recency: 0.1,
  buzz: 0.05,
};

export function score(inputs: ScoreInputs) {
  const subsScore = Math.min(1, Math.log10(Math.max(1, inputs.subs)) / 6);
  const final =
    W.subs * subsScore +
    W.velocity * clamp01(inputs.viewVelocity7d) +
    W.trend * clamp01(inputs.trendingKeywordMatch) +
    W.engagement * clamp01(inputs.engagementRate) +
    W.recency * clamp01(inputs.uploadRecency) +
    W.buzz * clamp01(inputs.externalBuzz);

  const bonus = inputs.trendingKeywordMatch >= 0.9;
  return { subsScore, final, bonusEligible: bonus };
}

function clamp01(n: number) {
  return Math.max(0, Math.min(1, n));
}

export function persistScore(inputs: ScoreInputs) {
  const r = score(inputs);
  db.prepare(
    `INSERT INTO channel_scores
       (channel_id, subs_score, view_velocity_7d, trending_keyword_match, engagement_rate, upload_recency, external_buzz, final_score, computed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(channel_id) DO UPDATE SET
       subs_score=excluded.subs_score,
       view_velocity_7d=excluded.view_velocity_7d,
       trending_keyword_match=excluded.trending_keyword_match,
       engagement_rate=excluded.engagement_rate,
       upload_recency=excluded.upload_recency,
       external_buzz=excluded.external_buzz,
       final_score=excluded.final_score,
       computed_at=CURRENT_TIMESTAMP`
  ).run(
    inputs.channelId,
    r.subsScore,
    inputs.viewVelocity7d,
    inputs.trendingKeywordMatch,
    inputs.engagementRate,
    inputs.uploadRecency,
    inputs.externalBuzz,
    r.final
  );
  return r;
}

export function discoverCandidates(_keywords: string[] = []) {
  if (mockMode.youtube) {
    return [
      {
        channelId: 'mock_newcomer_AI',
        handle: 'AI충격',
        title: 'AI 충격 (mock 신생채널)',
        final: 0.78,
        reason: 'trending keyword bonus track',
      },
      {
        channelId: 'mock_growing_devTrend',
        handle: 'devtrend',
        title: 'DevTrend KR (mock)',
        final: 0.71,
        reason: 'high velocity + engagement',
      },
    ];
  }
  // 실 구현은 v2: YouTube search API + cron 통합
  return [];
}
