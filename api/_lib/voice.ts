// api/_lib/voice.ts — the voice rules and the output check, with no
// dependencies.
// ─────────────────────────────────────────────────────────────
// Split out of shared.ts for the same reason crisis.ts was: nothing in here
// touches process.env or fetch, so the checks can be run directly by
// scripts/output-check.ts (and by the client, if a generated line ever needs
// screening in the browser). shared.ts re-exports everything here, so
// endpoints keep importing from './_lib/shared' as before.
//
// Why there is a check at all: every prompt in this folder promises a shape
// — a word count, a sentence count, no clichés. Until now only
// coaching-questions.ts checked that the promise was kept; the rest accepted
// any string over a few characters long. At temperature 0.75-0.85 the model
// breaks a word count or reaches for "sit with it" often enough that "the
// prompt says not to" is not a control. A failing generation is swapped for
// the endpoint's fallback, which is always complete and in voice, and the
// response is labelled 'fallback'.
// ─────────────────────────────────────────────────────────────

// ── VOICE ────────────────────────────────────────────────────
// The brand substitutions (friction/sovereign/metabolize/decree/protocol/
// alchemy) used to live in here and went into six prompts. They belong in
// app copy — headings, buttons, the descriptions the app writes about
// itself — not in a sentence said TO a person or AS a person. The model
// obeyed them literally and produced "I feel the friction with this app"
// and "I will metabolize the friction of being here": nobody says that out
// loud, and the decree is the one place the app puts words in the user's
// own mouth. coaching-questions.ts already banned the same list from its
// questions for the same reason; this applies that decision everywhere
// else. The rule that replaces them is stronger anyway — use the person's
// own nouns — because a question or a reflection built from their words is
// what makes it feel written for them.
export const VOICE = `
LIVEADAPTIV VOICE — these rules are absolute.

NEVER use these words: leverage, optimize, unlock, game-changer,
journey, passion, seamless, intentional (as a lifestyle adjective),
empower, holistic, transformative.

THEIR NOUNS, NOT YOURS: write about their situation using the words
they used for it. Do not relabel it. That rules out clinical words and
it rules out this app's own vocabulary — friction, protocol, decree,
sovereign, metabolize, alchemy, kinetic, mindset — which belongs on
buttons and headings, never in a sentence addressed to the person or
written as the person. If they gave you no word for something, say
"this" or name the thing plainly.

STYLE: Short declarative sentences. Specificity over abstraction.
Plain words. No therapy-speak, no coaching clichés, no mysticism,
no exclamation marks, no em-dash pile-ups. Never open with a hedge,
a summary of the request, or "it sounds like".

BOUNDARIES: You are not a clinician. Never diagnose, never name a
disorder, never imply medical or clinical authority, never promise
an outcome. Reflect and direct — do not assess.`.trim();

// ── OUTPUT CHECK ─────────────────────────────────────────────

const FORBIDDEN_RE =
  /\b(leverag\w*|optimiz\w*|optimis\w*|unlock\w*|game.?chang\w*|journey|passion\w*|seamless\w*|empower\w*|holistic\w*|transformativ\w*)\b/i;

// The app's own vocabulary. Right on a heading, jargon in a sentence said to
// the person. energy-analysis is the one endpoint that may use it: the
// Kinetic ladder is literally its subject (allowBrand).
const BRAND_RE =
  /\b(friction|protocol|decree|sovereign\w*|metaboli[sz]\w*|alchem\w*|kinetic|mindset)\b/i;

// Therapy and coaching wallpaper. Each of these makes a sentence sound like
// every other wellness app the person has already ignored.
const CLICHE_RE =
  /\b(must be (so |really )?(hard|tough|difficult)|sit with (it|that|this)|hold(ing)? space|lean into|show up for yourself|be (gentle|kind) with yourself|give yourself (grace|permission)|honou?r (your|the) (feelings|process|journey)|trust the process|you (are|'re) not alone|take a deep breath|self.care)\b/i;

// Preambles the model bolts on in front of the real sentence.
const PREAMBLE_RE =
  /^(sure|certainly|of course|here('s| is)\b|okay|ok|absolutely|i understand|i hear that|it sounds like|great question)\b/i;

export function sentenceCount(s: string): number {
  return s.split(/[.!?]+(?:\s|$)/).filter(x => x.trim().length > 1).length;
}

export interface ShapeSpec {
  minWords?: number;
  maxWords?: number;
  /** Exact count, or an inclusive [min, max] range. */
  sentences?: number | [number, number];
  /** The generation must open this way. */
  startsWith?: RegExp;
  /** energy-analysis only: the Kinetic ladder is its subject. */
  allowBrand?: boolean;
  /** Reflections and echoes must not read the sliders back as numbers. */
  noDigits?: boolean;
  /**
   * Every endpoint but coaching-questions and horizon-question tells the
   * model not to ask a question, and every one of them was shipping any
   * question the model felt like asking. "Your chest is tight, is it not?"
   * passed every other check.
   */
  noQuestion?: boolean;
}

export function outputProblem(text: unknown, spec: ShapeSpec = {}): string | null {
  if (typeof text !== 'string') return 'missing';
  const t = text.trim();
  if (t.length < 8) return 'too_short';
  if (PREAMBLE_RE.test(t)) return 'preamble';
  if (FORBIDDEN_RE.test(t)) return 'forbidden_word';
  if (!spec.allowBrand && BRAND_RE.test(t)) return 'brand_word';
  if (CLICHE_RE.test(t)) return 'cliche';
  if (spec.noDigits && /\d/.test(t)) return 'has_number';
  if (spec.noQuestion && t.includes('?')) return 'is_a_question';

  const w = t.split(/\s+/).filter(Boolean).length;
  if (spec.minWords && w < spec.minWords) return 'too_few_words';
  if (spec.maxWords && w > spec.maxWords) return 'too_long';

  if (spec.sentences) {
    const [lo, hi] = Array.isArray(spec.sentences)
      ? spec.sentences
      : [spec.sentences, spec.sentences];
    const n = sentenceCount(t);
    if (n < lo) return 'too_few_sentences';
    if (n > hi) return 'too_many_sentences';
  }

  if (spec.startsWith && !spec.startsWith.test(t)) return 'wrong_opening';
  return null;
}
