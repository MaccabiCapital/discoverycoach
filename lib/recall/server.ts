/**
 * Minimal Recall.ai REST client. Recall doesn't ship a Node SDK we need —
 * a thin fetch wrapper covers what we use: create a bot, leave the call,
 * fetch the transcript.
 *
 * Region defaults to us-east-1. Override via RECALL_REGION env if needed.
 */

const REGION = process.env.RECALL_REGION ?? "us-east-1";
const BASE = `https://${REGION}.recall.ai/api/v1`;

function authHeaders() {
  return {
    Authorization: `Token ${process.env.RECALL_API_KEY}`,
    "Content-Type": "application/json",
  };
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { ...authHeaders(), ...(init.headers ?? {}) },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Recall ${init.method ?? "GET"} ${path} → ${res.status}: ${body.slice(0, 400)}`);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export type RecallBot = {
  id: string;
  meeting_url: string;
  status_changes?: { code: string; created_at: string }[];
};

export type RecallTranscriptWord = {
  text: string;
  start_timestamp: { relative: number; absolute?: string } | number;
  end_timestamp?: { relative: number; absolute?: string } | number;
};

export type RecallTranscriptSegment = {
  speaker: string;
  words: RecallTranscriptWord[];
};

export type NormalizedTurn = {
  speaker: string;
  role: "rep" | "prospect";
  content: string;
};

export async function createBot(opts: {
  meetingUrl: string;
  botName?: string;
  metadata?: Record<string, unknown>;
}): Promise<RecallBot> {
  return request<RecallBot>("/bot/", {
    method: "POST",
    body: JSON.stringify({
      meeting_url: opts.meetingUrl,
      bot_name: opts.botName ?? "DiscoveryCoach",
      recording_config: {
        transcript: {
          provider: { meeting_captions: {} },
        },
      },
      metadata: opts.metadata,
    }),
  });
}

export async function leaveCall(botId: string): Promise<void> {
  await request<unknown>(`/bot/${botId}/leave_call/`, { method: "POST" });
}

export async function getTranscript(botId: string): Promise<RecallTranscriptSegment[]> {
  return request<RecallTranscriptSegment[]>(`/bot/${botId}/transcript/`);
}

export async function getBot(botId: string): Promise<RecallBot> {
  return request<RecallBot>(`/bot/${botId}/`);
}

/**
 * Normalize a Recall transcript into REP/PROSPECT turns. The user gives us
 * their display name (as it shows in the Zoom/Meet/Teams call) and any
 * matching speaker is labeled REP — everyone else is PROSPECT.
 */
export function normalize(
  segments: RecallTranscriptSegment[],
  userDisplayName: string,
): NormalizedTurn[] {
  const lower = userDisplayName.trim().toLowerCase();
  return segments.map((s) => {
    const content = s.words.map((w) => w.text).join(" ").trim();
    const role: "rep" | "prospect" =
      lower && s.speaker.toLowerCase().includes(lower) ? "rep" : "prospect";
    return { speaker: s.speaker, role, content };
  });
}

export function asTextForCoach(turns: NormalizedTurn[]): string {
  return turns
    .filter((t) => t.content)
    .map((t) => `${t.role === "rep" ? "REP" : "PROSPECT"}: ${t.content}`)
    .join("\n");
}
