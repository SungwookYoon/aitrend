import axios from 'axios';
import fs from 'node:fs';
import path from 'node:path';
import { config, mockMode } from '../config.js';
import { recordKieCall } from './costTracker.js';

type GenerateResp = {
  code: number;
  msg: string;
  data: { taskId: string };
};

type StatusResp = {
  code: number;
  data: {
    taskId: string;
    status?: string;
    info?: { resultImageUrl?: string; originImageUrl?: string };
  };
};

const ASPECT = '4:3';

export async function generateImage(args: {
  prompt: string;
  outPath: string;
}): Promise<string> {
  if (mockMode.kie) {
    return writePlaceholder(args.outPath, args.prompt);
  }

  const client = axios.create({
    baseURL: config.kieBaseUrl,
    headers: {
      Authorization: `Bearer ${config.kieApiKey}`,
      'Content-Type': 'application/json',
    },
    timeout: 30000,
  });

  const create = await client.post<GenerateResp>('/api/v1/flux/kontext/generate', {
    prompt: args.prompt,
    enableTranslation: false,
    aspectRatio: ASPECT,
    outputFormat: 'jpeg',
    model: config.kieModel,
    safetyTolerance: 2,
  });
  const taskId = create.data?.data?.taskId;
  if (!taskId) throw new Error('Kie: no taskId');

  const imageUrl = await pollUntilDone(client, taskId);
  await downloadTo(imageUrl, args.outPath);
  recordKieCall({ operation: 'webtoon' });
  return args.outPath;
}

async function pollUntilDone(
  client: ReturnType<typeof axios.create>,
  taskId: string
): Promise<string> {
  const started = Date.now();
  const TIMEOUT = 90_000;
  const INTERVAL = 2500;
  while (Date.now() - started < TIMEOUT) {
    await sleep(INTERVAL);
    const r = await client.get<StatusResp>('/api/v1/flux/kontext/record-info', {
      params: { taskId },
    });
    const url = r.data?.data?.info?.resultImageUrl;
    if (url) return url;
    const status = r.data?.data?.status;
    if (status === 'failed' || status === 'error') {
      throw new Error(`Kie task failed: ${taskId}`);
    }
  }
  throw new Error(`Kie task timeout: ${taskId}`);
}

async function downloadTo(url: string, outPath: string) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const r = await axios.get<ArrayBuffer>(url, { responseType: 'arraybuffer' });
  fs.writeFileSync(outPath, Buffer.from(r.data));
}

function sleep(ms: number) {
  return new Promise((res) => setTimeout(res, ms));
}

function writePlaceholder(outPath: string, prompt: string): string {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const svgPath = outPath.replace(/\.(jpe?g|png)$/i, '.svg');
  const safe = prompt.slice(0, 60).replace(/[<&>]/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#FDF6EC"/><stop offset="1" stop-color="#E8E0F2"/>
  </linearGradient></defs>
  <rect width="800" height="600" fill="url(#g)"/>
  <rect x="20" y="20" width="760" height="560" fill="none" stroke="#37352F" stroke-width="3"/>
  <text x="400" y="280" font-family="sans-serif" font-size="28" fill="#37352F" text-anchor="middle">[Webtoon Panel]</text>
  <text x="400" y="320" font-family="sans-serif" font-size="16" fill="#787774" text-anchor="middle">mock mode (Kie API key not set)</text>
  <text x="400" y="360" font-family="sans-serif" font-size="14" fill="#787774" text-anchor="middle">${safe}</text>
</svg>`;
  fs.writeFileSync(svgPath, svg);
  return svgPath;
}
