import type { Lang } from './types';

/** Speaking and listening with the browser's built-in, free APIs. */

const LOCALE: Record<Lang, string> = { en: 'en-IN', te: 'te-IN' };

const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
export const canSpeak = Boolean(synth);

const voiceFor = (lang: Lang) => {
  const voices = synth?.getVoices() ?? [];
  const code = (v: SpeechSynthesisVoice) => v.lang.replace('_', '-').toLowerCase(); // Android uses te_IN
  return voices.find((v) => code(v) === LOCALE[lang].toLowerCase()) ?? voices.find((v) => code(v).startsWith(lang));
};

/** Whether this device can speak Telugu. Voices load late, so check again on `voiceschanged`. */
export const hasVoice = (lang: Lang) => Boolean(voiceFor(lang));
export function onVoicesChanged(cb: () => void) {
  synth?.addEventListener('voiceschanged', cb);
  return () => synth?.removeEventListener('voiceschanged', cb);
}

let listening = false;
let held: (() => void)[] = [];
const speaking = new Set<SpeechSynthesisUtterance>(); // Chrome drops utterances nobody references

/**
 * Speaks a message in the chosen language, or in English if the device has no Telugu voice.
 * While the mic is on, messages wait so the phone does not listen to itself.
 */
export function speak(lang: Lang, message: (l: Lang) => string) {
  if (!synth) return;
  if (listening) {
    held.push(() => speak(lang, message));
    return;
  }
  const actual: Lang = lang === 'te' && !hasVoice('te') ? 'en' : lang;
  const u = new SpeechSynthesisUtterance(message(actual));
  u.lang = LOCALE[actual];
  u.voice = voiceFor(actual) ?? null;
  u.rate = 0.95;
  u.onend = u.onerror = () => speaking.delete(u);
  speaking.add(u);
  synth.speak(u);
}

type Recognition = {
  lang: string;
  maxAlternatives: number;
  interimResults: boolean;
  onresult: ((e: { results: { transcript: string }[][] }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
};
const w = (typeof window !== 'undefined' ? window : {}) as unknown as Record<string, (new () => Recognition) | undefined>;
const RecognitionClass = w.SpeechRecognition ?? w.webkitSpeechRecognition;
export const canListen = Boolean(RecognitionClass);

const MIC_ERRORS: Record<string, string> = {
  'not-allowed': 'The microphone is blocked. Allow it in the browser settings.',
  'service-not-allowed': 'The microphone is blocked. Allow it in the browser settings.',
  'no-speech': 'Nothing heard. Tap the mic and try again.',
  'audio-capture': 'No microphone found.',
  network: 'Voice needs the internet. Please use the buttons.',
};

/** Listens once. Returns a function that stops listening. */
export function listen(lang: Lang, on: { heard: (text: string) => void; error: (message: string) => void; end: () => void }) {
  if (!RecognitionClass) return () => {};
  const r = new RecognitionClass();
  r.lang = LOCALE[lang];
  r.interimResults = false;
  r.maxAlternatives = 1;
  r.onresult = (e) => on.heard(e.results[0]?.[0]?.transcript ?? '');
  r.onerror = (e) => {
    if (e.error !== 'aborted') on.error(MIC_ERRORS[e.error] ?? 'Voice did not work. Please use the buttons.');
  };
  r.onend = () => {
    listening = false;
    const waiting = held;
    held = [];
    waiting.forEach((f) => f());
    on.end();
  };
  synth?.cancel();
  listening = true;
  r.start();
  return () => r.abort();
}
