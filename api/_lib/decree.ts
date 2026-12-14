// api/_lib/decree.ts — the decree fallback, with no dependencies.
// ─────────────────────────────────────────────────────────────
// Split out for the same reason as crisis.ts and voice.ts: scripts/ can run
// it directly under `node --experimental-strip-types`. This is the text a
// user actually sees whenever the model is unreachable or its output is
// rejected, so it is the last screen of the whole session in the worst case —
// and until now nothing tested it.
//
// Two rules it has to satisfy at once, and they pull against each other.
//
// SHAPE-SAFE. Every answer is free text and may be a clause ("I keep
// questioning my competence"), a noun phrase ("my deep sense of insecurity"),
// or already a full sentence ("I will make bold step and let things unfold.").
// The original template used connectives that need a clause — "Standing in
// the truth that <truth>", "the fear that <fear>" — so the first real user to
// type a noun phrase got "Standing in the truth that My deep sense of
// insecurity, I am reclaiming my sovereignty." Colons take any of the three,
// which is why they are here.
//
// NOT A FORM. The first fix was shape-safe and read like one: "What I am
// dealing with: … The fear underneath it: … What I am doing about it: …"
// Correct, and nothing anyone would want as the closing line of a session.
// These keep the colons but use them as speech, and carry the same register
// as the prompt does, so a depleted person is not handed a forward-leaning
// decree by the fallback path.
// ─────────────────────────────────────────────────────────────

export interface DecreeAnswers {
  stressor?: string;
  fear?: string;
  truth?: string;
  action?: string;
}

/** Trailing punctuation off, so "…unfold." + "." does not become "…unfold..". */
const strip = (s: string) => (s ?? '').replace(/[\s.!?;:,]+$/, '').trim();
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

export type DecreeRegister = 'permission' | 'line' | 'forward' | 'standard';

export function registerFor(level: number, isBurnout: boolean): DecreeRegister {
  if (isBurnout || level <= 2) return 'permission';
  if (level <= 4) return 'line';
  if (level <= 6) return 'forward';
  return 'standard';
}

export function fallbackDecree(
  level: number,
  isBurnout: boolean,
  a: DecreeAnswers,
): string {
  const S = strip(a.stressor ?? '');
  const F = strip(a.fear ?? '');
  const T = strip(a.truth ?? '');
  const A = strip(a.action ?? '');

  // Every branch must read correctly with all four answers, with none, and
  // with any combination between — all of which the test exercises. Each of
  // the three Laser answers can be skipped and The Move can be sealed without
  // a cue, so "stressor only" is a real session, not a hypothetical: the
  // no-answer defaults carry the whole decree there and have to be sentences
  // worth reading rather than filler. They also must not claim something the
  // person did not do — someone who skipped the action has not decided on a
  // move, so no default says they have.
  const lines =
    registerFor(level, isBurnout) === 'permission'
      ? [
          S ? `I am not pretending this is nothing: ${S}.` : 'I am not pretending this is nothing.',
          F ? `Underneath it: ${F}.` : '',
          'I am not pushing through this one.',
          A ? `My move: ${A}.` : 'I stop here, for today.',
        ]
      : registerFor(level, isBurnout) === 'line'
        ? [
            S ? `${cap(S)}.` : 'I know what I am dealing with here.',
            F ? `Underneath it: ${F}.` : '',
            T ? `Here is what I keep coming back to: ${T}.` : 'I am not arguing with myself about this any more.',
            A ? `And here is what I am doing about it: ${A}.` : 'I am not leaving this where I found it.',
          ]
        : [
            S ? `${cap(S)}.` : 'I know exactly what I am dealing with.',
            F ? `I know what is underneath it: ${F}.` : '',
            'I am not letting that decide this.',
            T ? `What I know: ${T}.` : 'I know where I stand on this.',
            A ? `What I am doing: ${A}.` : 'I am moving on this, starting now.',
          ];

  return lines.filter(Boolean).join(' ');
}
