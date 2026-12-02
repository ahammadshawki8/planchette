/// <reference lib="webworker" />
/**
 * Kokoro, a free open-source natural voice (82M parameters, Apache-2.0), running entirely on this
 * device in a background worker so the board never stutters while it speaks. The model is
 * downloaded once from Hugging Face and cached by the browser; the text never leaves the device.
 */
import { KokoroTTS } from 'kokoro-js';

const MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX';

type Request = { kind: 'load' } | { kind: 'speak'; id: number; text: string; voice: string };
export type KokoroReply =
  | { kind: 'ready' }
  | { kind: 'audio'; id: number; audio: Blob }
  | { kind: 'error'; id?: number; message: string };

let tts: Promise<KokoroTTS> | null = null;

function load(): Promise<KokoroTTS> {
  // The compact 8-bit model (about 90 MB, cached after the first visit) on WebAssembly: a modest
  // download and fast enough for short messages on any computer.
  tts ??= KokoroTTS.from_pretrained(MODEL, { dtype: 'q8', device: 'wasm' });
  return tts;
}

const scope = self as unknown as DedicatedWorkerGlobalScope;

scope.addEventListener('message', (event: MessageEvent<Request>) => {
  const request = event.data;
  if (request.kind === 'load') {
    load()
      // Say one short word nobody hears, so the voice data is fetched and the first real message
      // does not wait for it.
      .then((model) => model.generate('Ready.', { voice: 'af_heart' }))
      .then(() => {
        scope.postMessage({ kind: 'ready' } satisfies KokoroReply);
      })
      .catch((err: unknown) => {
        tts = null;
        scope.postMessage({
          kind: 'error',
          message: err instanceof Error ? err.message : 'load failed',
        } satisfies KokoroReply);
      });
    return;
  }
  load()
    .then((model) => model.generate(request.text, { voice: request.voice as 'af_heart' }))
    .then((audio) => {
      scope.postMessage({
        kind: 'audio',
        id: request.id,
        audio: audio.toBlob(),
      } satisfies KokoroReply);
    })
    .catch((err: unknown) => {
      scope.postMessage({
        kind: 'error',
        id: request.id,
        message: err instanceof Error ? err.message : 'speak failed',
      } satisfies KokoroReply);
    });
});
