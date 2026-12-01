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
