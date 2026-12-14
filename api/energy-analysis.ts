// api/energy-analysis.ts — one-line shift insight for a Kinetic State.
// NOTE: filename must be energy-analysis.ts to match the client fetch.
import {
  guard, generate, json, clean, unquote, outputProblem,
  KINETIC_STATES, KINETIC_LADDER, VOICE,
} from './_lib/shared';

export const config = { runtime: 'edge' };

const FALLBACKS: Record<number, string> = {
  1: 'Nothing is required of you right now except to stop spending what you do not have.',
  2: 'The bracing kept you upright. It is not the same thing as being steady.',
  3: 'You are coping well enough that nobody is asking. That is the risk.',
  4: 'You give it away all day. Point some of it back at the asset before it breaks.',
  5: 'You have momentum. Build with it rather than spending it on maintenance.',
  6: 'You are creating rather than reacting. Protect the conditions that got you here.',
  7: 'You are sovereign in this. The work now is making it repeatable without a crisis.',
};

export default async function handler(req: Request): Promise<Response> {
  const g = await guard(req);
  if (!g.ok) return g.response;
  const { body, cors, apiKey } = g;

  // No crisis screen here, and that is deliberate: both inputs are written by
  // the app, not the person. `level` is a number and `type` is one of the
  // Burnout Assessment's own labels. If a free-text field is ever wired into
  // this endpoint, add screenForCrisis() with it — that is the rule.
  const n = Number(body.level);
  const level = Number.isFinite(n) ? Math.min(7, Math.max(1, Math.round(n))) : 3;
  const type = clean(body.type, 120);
  const label = KINETIC_STATES[level];

  const system = `${VOICE}

The LiveAdaptiv Kinetic States ladder runs ${KINETIC_LADDER}.

This person is at Level ${level}: ${label}.${type ? ` Context: ${type}.` : ''}

Write ONE sentence that names the single move available to them from
this state. They have just been told which state they are in, and this
is the sentence that decides whether that reads as a label or as
something useful.

THE ONE THING THAT MAKES THIS LAND
Say the thing a person in this exact state does not want to hear and
will recognise anyway. Levels 1 and 2 are the ones that matter most
here, and they are where generic advice does real harm: a depleted
person has already been told to push through, and it is why they are
depleted. Give them permission with a reason, not encouragement.

RULES
- One or two short sentences. Maximum 25 words in total. Second person.
  Two sentences usually land harder than one: the second can turn the
  first ("The bracing kept you upright. It is not the same as steady.").
- Grounded and plain. No mysticism, no grandeur, no clinical framing.
- Speak to Level ${level} specifically. A Depleted person and a
  Sovereign person do not get the same sentence.
- At levels 1 and 2, ask for less, not more. Never push a depleted person
  toward output, effort, reframing or "one small step".
- No slogans. Nothing that would fit on a poster.
- No question.

Output the sentence only.`;

  const { text, blocked, reason } = await generate({
    apiKey, system, user: 'Write the insight.',
    temperature: 0.8, maxOutputTokens: 80,
  });

  // allowBrand: this is the one endpoint whose subject IS the Kinetic ladder,
  // so "sovereign" and the rest are on-topic rather than jargon here.
  const insight = unquote(text);
  // Two sentences, not one: six of the seven fallbacks below are two, and the
  // turn in the second is what gives them their force. The prompt asked for
  // one sentence while the fallbacks modelled two — the fallbacks were right.
  const problem = outputProblem(insight, {
    sentences: [1, 2], minWords: 8, maxWords: 25, allowBrand: true, noQuestion: true,
  });
  if (problem) console.warn('[liveadaptiv] energy-analysis replaced:', problem, '|', insight.slice(0, 80));

  return json({
    insight: problem ? FALLBACKS[level] : insight,
    level, state: label,
    source: problem ? 'fallback' : 'ai',
    reason: problem ?? reason,
    blocked,
  }, 200, cors);
}
