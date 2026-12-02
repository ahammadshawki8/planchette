/**
 * Natural AI voices (Orpheus on Groq, through the Worker). Stored in settings as `ai:<id>`; a null
 * voice means automatic: the default AI voice when the network allows it, otherwise the most
 * natural voice this device has.
 */
export const AI_VOICES = [
  { id: 'hannah', name: 'Hannah' },
  { id: 'diana', name: 'Diana' },
  { id: 'autumn', name: 'Autumn' },
  { id: 'troy', name: 'Troy' },
  { id: 'daniel', name: 'Daniel' },
  { id: 'austin', name: 'Austin' },
] as const;

export type AiVoiceId = (typeof AI_VOICES)[number]['id'];

export const DEFAULT_AI_VOICE: AiVoiceId = 'hannah';
export const AI_VOICE_PREFIX = 'ai:';

export function aiVoiceId(voiceURI: string | null): AiVoiceId | null {
  if (voiceURI === null) return DEFAULT_AI_VOICE;
  if (!voiceURI.startsWith(AI_VOICE_PREFIX)) return null;
  const id = voiceURI.slice(AI_VOICE_PREFIX.length);
  return AI_VOICES.some((v) => v.id === id) ? (id as AiVoiceId) : null;
}

/**
 * Natural voices made on this device (Kokoro, free and open source). Stored as `local:<id>`.
 * They also step in for the AI voices whenever those are unavailable, and they work in privacy
 * mode, because the text never leaves the device.
 */
export const LOCAL_VOICES = [
  { id: 'af_heart', name: 'Heart' },
  { id: 'af_bella', name: 'Bella' },
  { id: 'af_nicole', name: 'Nicole' },
  { id: 'bf_emma', name: 'Emma (British)' },
  { id: 'am_michael', name: 'Michael' },
  { id: 'bm_george', name: 'George (British)' },
] as const;

export const LOCAL_VOICE_PREFIX = 'local:';
const MALE_AI_VOICES = new Set<string>(['troy', 'daniel', 'austin']);

/** The on-device natural voice for a setting, or null when a device voice was chosen. */
export function localVoiceId(voiceURI: string | null): string | null {
  if (voiceURI === null) return 'af_heart';
  if (voiceURI.startsWith(LOCAL_VOICE_PREFIX)) {
    const id = voiceURI.slice(LOCAL_VOICE_PREFIX.length);
    return LOCAL_VOICES.some((v) => v.id === id) ? id : 'af_heart';
  }
  if (voiceURI.startsWith(AI_VOICE_PREFIX)) {
    // Standing in for an AI voice: keep its gender.
    return MALE_AI_VOICES.has(voiceURI.slice(AI_VOICE_PREFIX.length)) ? 'am_michael' : 'af_heart';
  }
  return null;
}

/** Device voices ranked by how natural they usually sound (neural and online voices first). */
export function rankDeviceVoice(voice: Pick<SpeechSynthesisVoice, 'name' | 'lang'>): number {
  const name = voice.name.toLowerCase();
  let score = 0;
  if (/natural|neural/.test(name)) score += 8;
  if (/online/.test(name)) score += 3;
  if (/premium|enhanced|siri/.test(name)) score += 5;
  if (/google/.test(name)) score += 4;
  if (voice.lang === 'en-US') score += 1;
  return score;
}

export function bestDeviceVoice<T extends Pick<SpeechSynthesisVoice, 'name' | 'lang'>>(
  voices: readonly T[],
): T | null {
  let best: T | null = null;
  for (const v of voices) {
    if (best === null || rankDeviceVoice(v) > rankDeviceVoice(best)) best = v;
  }
  return best;
}
