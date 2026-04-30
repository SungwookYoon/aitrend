import { fetchTranscript as ytdlpFetchTranscript } from './ytdlp.js';

export async function fetchTranscript(videoId: string): Promise<string> {
  return ytdlpFetchTranscript(videoId);
}
