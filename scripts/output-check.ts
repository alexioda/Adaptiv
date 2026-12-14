// scripts/output-check.ts — both directions of the generated-output check.
// Run: npm run test:output
//
// Every endpoint's prompt promises a shape. outputProblem() is what makes the
// promise true. Add a line here every time a prompt's shape changes or a word
// is added to the forbidden, brand or cliché lists — in BOTH directions, the
// same way the crisis check does it. A screen that rejects too much is as bad
// as one that rejects nothing: it sends every user the fallback.
import { outputProblem, sentenceCount } from '../api/_lib/voice.ts';
import { fallbackDecree, registerFor } from '../api/_lib/decree.ts';

type Case = [label: string, text: string, spec: Parameters<typeof outputProblem>[1]];

// These must stay identical to the specs in the endpoints. When one changes,
// change it here in the same commit.
const ECHO = { sentences: 1 as const, minWords: 6, maxWords: 20, noDigits: true, noQuestion: true, startsWith: /^(your|there\s+(is|are)|there['\u2019]s)\b/i };
const REFLECTION = { sentences: 2 as const, minWords: 12, maxWords: 50, noDigits: true, noQuestion: true };
const VALIDATION = { sentences: 2 as const, minWords: 12, maxWords: 55, noQuestion: true };
const PATTERN = { sentences: [1, 2] as [number, number], minWords: 8, maxWords: 45, noQuestion: true };
const INSIGHT = { sentences: [1, 2] as [number, number], minWords: 8, maxWords: 25, allowBrand: true, noQuestion: true };
const DECREE = { sentences: [2, 6] as [number, number], minWords: 18, maxWords: 70, noQuestion: true };

// ── MUST PASS ────────────────────────────────────────────────
// Real or realistic generations that are correct. If the check rejects one of
// these, users get canned text instead of the thing that was working.
const MUST_PASS: Case[] = [
  ['echo/plain', 'Your chest is holding something your words have not named yet.', ECHO],
  ['echo/there-is', 'There is a tightness in your throat that has been there since before today.', ECHO],
  ['echo/duration', 'Your jaw has been bracing against something longer than today.', ECHO],
  ['echo/apostrophe', "There's a weight across your shoulders that nobody asked you to pick up.", ECHO],

  ['reflection/two', 'This is weighing on you, and you have been carrying it a while. It matters to you how it turns out.', REFLECTION],
  ['reflection/understated', 'You are dealing with a deadline that keeps moving. The part you mentioned once is that you are doing it without backup.', REFLECTION],

  ['validation/specific', 'You have been covering for someone who is not covering for you. You said it in passing and moved straight on.', VALIDATION],
  ['validation/fallback', 'It makes sense that this is sitting heavily. You have been carrying it without much room to put it down.', VALIDATION],

  ['pattern/one', 'This keeps showing up around other people missing deadlines, not around the work itself.', PATTERN],
  ['pattern/two', 'The situations have been different each time. The fear underneath them has been the same one twice.', PATTERN],
  ['pattern/honest', 'These have not been the same problem twice, and the numbers have barely moved.', PATTERN],

  ['insight/level1', 'Nothing is required of you right now except to stop spending what you do not have.', INSIGHT],
  ['insight/brand-allowed', 'You are sovereign in this. The work now is making it repeatable without a crisis.', INSIGHT],
  ['insight/two-beat', 'The bracing kept you upright. It is not the same thing as being steady.', INSIGHT],

  // Every endpoint fallback must survive its own endpoint's check, or the
  // endpoint rejects the model for something it then says itself.
  ['fallback/echo-solar', 'There is something braced in your centre, and it has been a while.', ECHO],
  ['fallback/echo-shoulders', 'Your shoulders have been carrying this quietly for longer than today.', ECHO],

  // The real Level 2 burnout generation from the live key, 14 Aug — verbatim,
  // 21 words. It was first pasted here with an extra sentence tacked on to
  // clear a 25-word floor, which is the test being bent to fit the code. The
  // floor was wrong: this is the best decree the app has produced, and the
  // permission register now asks for as few as 20 words deliberately.
  ['decree/burnout', 'I decide what I carry. This project is killing me. I am not available for this depletion. I close my laptop.', DECREE],
  // Permission register at its shortest.
  ['decree/permission-short', 'I am not pretending this is nothing. I have nothing left to push with today. I am putting it down until tomorrow.', DECREE],
  ['decree/level3', 'My insecurity is not a verdict on my work. I will not treat that as the whole truth. I am telling someone about it tomorrow morning, before I open the laptop.', DECREE],
  ['decree/fallback-shape', 'What I am dealing with: my app is still not working well. The fear underneath it: I am not good enough and will be exposed. What I keep coming back to: my insecurity is not a verdict on my work.', DECREE],
];

// ── MUST FAIL ────────────────────────────────────────────────
// Each is a real failure mode. The expected reason is asserted too: a case
// that fails for the wrong reason means a rule is firing by accident.
const MUST_FAIL: [label: string, text: string, spec: Parameters<typeof outputProblem>[1], reason: string][] = [
  // the thing that started this
  ['brand/decree', 'I feel the friction with this app. I am not letting it decide what I am worth. I am asking for help with it today.', DECREE, 'brand_word'],
  ['brand/metabolize', 'I will metabolize this and keep going. I am not standing down. I will send the message tonight. That is the whole of it.', DECREE, 'brand_word'],
  ['brand/echo', 'Your chest is carrying the friction of this week.', ECHO, 'brand_word'],
  ['brand/sovereign-reflection', 'You are not sovereign in this yet. It matters to you how it lands.', REFLECTION, 'brand_word'],

  // forbidden words
  ['forbidden/journey', 'Your body has been with you on this journey for a while now.', ECHO, 'forbidden_word'],
  ['forbidden/unlock', 'There is something in your chest waiting to unlock itself.', ECHO, 'forbidden_word'],
  ['forbidden/empower', 'This is on your mind, and it matters. Naming it will empower you to move.', REFLECTION, 'forbidden_word'],

  // clichés
  ['cliche/must-be-hard', 'That must be so hard to carry. You have been doing it on your own for weeks.', VALIDATION, 'cliche'],
  ['cliche/sit-with', 'You have been holding a lot. The next move is to sit with it before deciding.', VALIDATION, 'cliche'],
  ['cliche/gentle', 'This is weighing on you and has been for a while. Be gentle with yourself about it.', REFLECTION, 'cliche'],

  // preambles
  ['preamble/here-is', 'Here is the echo: your chest is holding something unnamed.', ECHO, 'preamble'],
  ['preamble/sounds-like', 'It sounds like this has been going on a while. It matters to you how it ends.', REFLECTION, 'preamble'],

  // shape
  ['shape/echo-two-sentences', 'Your chest is tight. It has been tight for a while.', ECHO, 'too_many_sentences'],
  ['shape/echo-too-long', 'Your chest has been holding a tightness that started well before this week and has not let go of you since, not once, not even at night.', ECHO, 'too_long'],
  ['shape/echo-wrong-opening', 'The tightness in your chest has been there a while.', ECHO, 'wrong_opening'],
  ['shape/echo-question', 'Your chest is tight, is it not?', ECHO, 'is_a_question'],
  ['shape/reflection-question', 'You have been carrying this a while. What would it take to put it down?', REFLECTION, 'is_a_question'],
  ['shape/reflection-one', 'This is weighing on you and you have been carrying it a while now.', REFLECTION, 'too_few_sentences'],
  ['shape/reflection-digits', 'Your friction is at 80 out of 100 today. It matters how this turns out.', REFLECTION, 'brand_word'],
  ['shape/reflection-numbers', 'You have been doing this for 3 weeks without a break. It matters to you how it lands.', REFLECTION, 'has_number'],
  ['shape/decree-too-short', 'I am done. I close the laptop.', DECREE, 'too_few_words'],
  ['shape/decree-one-sentence', 'I am not going to let this situation decide what I think about myself or about the work I have spent two years building here.', DECREE, 'too_few_sentences'],
  ['shape/insight-three', 'You have momentum. Build with it. Do not spend it on maintenance.', INSIGHT, 'too_many_sentences'],
  ['shape/pattern-three', 'This repeats. It repeats around deadlines. It has every time.', PATTERN, 'too_many_sentences'],

  // non-strings and empties
  ['missing/null', null as unknown as string, ECHO, 'missing'],
  ['missing/empty', '', ECHO, 'too_short'],
  // The exact fragment Gemini returned on 14 Aug against the old token ceiling.
  ['missing/fragment', 'There is a', ECHO, 'too_few_words'],
  ['missing/fragment-punctuated', 'There is a weight.', ECHO, 'too_few_words'],
];

// ── SENTENCE COUNTING ────────────────────────────────────────
const COUNTS: [string, number][] = [
  ['One sentence.', 1],
  ['One sentence', 1],
  ['Two sentences. Here is the second.', 2],
  ['A question? And an answer.', 2],
  ["Your chest is holding something your words haven't named yet.", 1],
  ['Three. Of. Them.', 3],
];

let failed = 0;

for (const [label, text, spec] of MUST_PASS) {
  const got = outputProblem(text, spec);
  if (got) { failed++; console.error(`REJECTED  ${label} -> ${got}\n          ${text}`); }
}

for (const [label, text, spec, want] of MUST_FAIL) {
  const got = outputProblem(text, spec);
  if (!got) { failed++; console.error(`ACCEPTED  ${label} (expected ${want})\n          ${text}`); }
  else if (got !== want) { failed++; console.error(`WRONG WHY ${label} -> ${got}, expected ${want}`); }
}

for (const [text, want] of COUNTS) {
  const got = sentenceCount(text);
  if (got !== want) { failed++; console.error(`COUNT     "${text}" -> ${got}, expected ${want}`); }
}

// ── THE DECREE FALLBACK ──────────────────────────────────────
// This is the last screen of the session whenever the model is unreachable
// or its output is rejected, and it is built by string concatenation from
// four free-text answers of unknown shape. It shipped "Standing in the truth
// that My deep sense of insecurity" once and "let things unfold.." once.
// Every register is exercised against every combination of present and
// missing answers, and all of it must survive the endpoint's own check.
const ANSWER_SETS: [string, Parameters<typeof fallbackDecree>[2]][] = [
  ['real', {
    stressor: 'My business has not been moving',
    fear: 'I keep questioning my competence',
    truth: 'that I care about how I am perceived and avoiding being hurt',
    action: 'I will make bold step and let things unfold.',
  }],
  ['noun phrases', { stressor: 'the launch', fear: 'my deep sense of insecurity', truth: 'my own standard', action: 'close the laptop' }],
  ['all blank', {}],
  ['only action', { action: 'send the message' }],
  ['only stressor', { stressor: 'the review on Friday' }],
  ['trailing punctuation', { stressor: 'It is late...', fear: 'failure!', truth: 'I decide;', action: 'rest,' }],
];

for (const [setName, answers] of ANSWER_SETS) {
  for (let level = 1; level <= 7; level++) {
    for (const burnout of [false, true]) {
      const t = fallbackDecree(level, burnout, answers);
      const where = `fallback/${setName}/L${level}${burnout ? '+burnout' : ''}`;

      // Doubled or orphaned punctuation from concatenating an answer that
      // already ended in some.
      if (/\.\.|::|\s[.!?]|:\s*[.!?]/.test(t)) {
        failed++; console.error(`PUNCT     ${where}\n          ${t}`);
      }
      // It must clear the bar the endpoint sets for the model.
      const p = outputProblem(t, DECREE);
      if (p) { failed++; console.error(`SPEC      ${where} -> ${p}\n          ${t}`); }
    }
  }
}

// Register boundaries. The burnout path is always permission, whatever the level.
const REGISTERS: [number, boolean, string][] = [
  [1, false, 'permission'], [2, false, 'permission'],
  [3, false, 'line'], [4, false, 'line'],
  [5, false, 'forward'], [6, false, 'forward'],
  [7, false, 'standard'],
  [6, true, 'permission'], [7, true, 'permission'],
];
for (const [level, burnout, want] of REGISTERS) {
  const got = registerFor(level, burnout);
  if (got !== want) { failed++; console.error(`REGISTER  L${level}${burnout ? '+burnout' : ''} -> ${got}, expected ${want}`); }
}

const fallbackChecks = ANSWER_SETS.length * 7 * 2 * 2 + REGISTERS.length;

const total = MUST_PASS.length + MUST_FAIL.length + COUNTS.length + fallbackChecks;
console.log(`${total - failed}/${total} passed`);
process.exit(failed ? 1 : 0);
