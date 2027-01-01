import { z } from "zod";

/** Speech in and out. Attic works the same without it. */
export type Voice = {
  /** The words in a recording. */
  listen(audio: Uint8Array<ArrayBuffer>, type: string, signal?: AbortSignal): Promise<string>;
  /** An MP3 of these words. */
  speak(text: string, signal?: AbortSignal): Promise<Uint8Array<ArrayBuffer>>;
};

export const MAX_RECORDING = 10 * 1024 * 1024;
/** Deepgram reads out at most this many letters at once. */
export const MAX_SPOKEN = 2_000;
const TIMEOUT_MS = 60_000;
const Heard = z.object({ results: z.object({ channels: z.array(z.object({ alternatives: z.array(z.object({ transcript: z.string() })) })) }) });

export class VoiceFailed extends Error {}

/** Through a Sprite's connector, which holds the key, or straight to Deepgram from your own computer. Null when neither is set. */
export function voiceFromEnv(env: Record<string, string | undefined>, send: (url: string, init: RequestInit) => Promise<Response> = fetch): Voice | null {
  const connector = env.ATTIC_VOICE_URL?.trim().replace(/\/+$/, "");
  const key = env.DEEPGRAM_API_KEY?.trim();
  if (!connector && !key) return null;
  const base = connector || "https://api.deepgram.com";
  const auth: Record<string, string> = connector ? {} : { authorization: `Token ${key}` };

  const ask = async (path: string, type: string, body: BodyInit, signal?: AbortSignal) => {
    // Opted out of being used to train their models: this is a family's own voice.
    const answer = await send(`${base}${path}&mip_opt_out=true`, { method: "POST", headers: { ...auth, "content-type": type }, body, signal: AbortSignal.any([AbortSignal.timeout(TIMEOUT_MS), ...(signal ? [signal] : [])]) }).catch(() => null);
    if (!answer) throw new VoiceFailed("Deepgram could not be reached");
    // What it answered could repeat what was said, so only the number is kept.
    if (!answer.ok) throw new VoiceFailed(`Deepgram answered ${answer.status}`);
    return answer;
  };
  return {
    async listen(audio, type, signal) {
      const heard = Heard.safeParse(await (await ask("/v1/listen?model=nova-3&smart_format=true", type, audio, signal)).json().catch(() => null));
      if (!heard.success) throw new VoiceFailed("Deepgram's answer could not be read");
      return heard.data.results.channels[0]?.alternatives[0]?.transcript.trim() ?? "";
    },
    async speak(text, signal) {
      return (await ask("/v1/speak?model=aura-2-thalia-en&encoding=mp3", "application/json", JSON.stringify({ text: text.slice(0, MAX_SPOKEN) }), signal)).bytes();
    },
  };
}
