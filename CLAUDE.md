# LiveAdaptiv — Adaptiv App

React + TypeScript (Vite) client in `src/`, Vercel Edge Functions in `api/`,
deployed by the Vercel project `adaptiv`. Pushing to `main` deploys to
production.

## Layout
- `src/App.tsx` — the whole client: every screen is a `viewState` string, not a
  router. Add screens the same way.
- `src/lib/adaptivAI.ts` — the only place the client calls the API. Each
  function returns usable data even when the network fails.
- `api/*.ts` — one endpoint per AI job (`reflection`, `horizon-question`,
  `horizon-validation`, `coaching-questions`, `somatic-echo`, `manifesto`,
  `energy-analysis`, `pattern-insight`), plus `verify-cipher` (access codes) and
  `verify-license` (Lemon Squeezy license keys), neither of which calls AI.
- `api/_lib/shared.ts` — shared server code: origin check, rate limit, scale
  normalisation, voice rules, the Gemini call. The underscore stops Vercel from
  deploying `_lib` as an endpoint. `src/lib/adaptivAI.ts` lives in `src/`, not
  `api/` — a misplaced copy of either broke the build once (#5).
- `api/_lib/crisis.ts` — the crisis gate. No dependencies, because the client
  imports it too: `adaptivAI.ts` runs the same screen before every request.
- `api/_lib/decree.ts` — the decree's register ladder and its fallback text.
  Dependency-free like the two below, so `scripts/output-check.ts` covers it:
  it is the last screen of the session whenever the model is unreachable or
  its output is rejected, and it is built by concatenating four free-text
  answers of unknown shape.
- `api/_lib/voice.ts` — the `VOICE` block and `outputProblem()`, the check every
  generation passes before it is shown. No dependencies either, for the same
  reason: `scripts/output-check.ts` runs it directly under
  `node --experimental-strip-types`, which cannot load `shared.ts` (it touches
  `process.env` and imports without extensions). `shared.ts` re-exports it, so
  endpoints still import everything from `./_lib/shared`.

## Architecture rules
- Every endpoint is `export default async function handler(req: Request)` with
  `export const config = { runtime: 'edge' }`. Never `export async function
  POST` — that is Next.js App Router and does not route here.
- AI endpoints start with `guard(req)`. It refuses non-POST, disallowed origins,
  oversized bodies (8 KB), and more than 20 requests/minute/IP. A missing API
  key is logged, not refused, so the endpoint's crisis screen still runs.
- Endpoints return 200 with usable content even when the model fails. Callers
  never see a 500 for a model failure.
- Every AI response carries `source: 'ai' | 'fallback' | 'partial' | 'crisis'`,
  and the label must match what is actually returned. `trace()` in
  `adaptivAI.ts` logs it on localhost and `*.vercel.app` previews.
- Prompts live server-side only. User text goes into prompts through `clean()`
  and `asData()` as delimited data, never as bare interpolation.
- Model: `gemini-2.5-flash`, `thinkingBudget: 0`. Output cut off at the token
  limit is discarded, not shown half-finished.
- Every prompt's promised shape is enforced in code by `outputProblem()`
  (`api/_lib/voice.ts`), not just asked for in the prompt. At temperature
  0.75–0.85 the model breaks a word count or reaches for a cliché often enough
  that the prompt alone is not a control. A failing generation is swapped for
  the endpoint's fallback and the response is labelled `'fallback'`, with the
  reason in the `reason` field — so `[adaptiv:*]` in the browser console now
  prints *why* (`brand_word`, `too_many_sentences`, `cliche`), not just that it
  fell back. The spec per endpoint lives at its call site; keep the copies in
  `scripts/output-check.ts` identical in the same commit.
- A fallback must survive its own endpoint's check, or the endpoint rejects the
  model for something it then says itself. Three did when the check went in
  (two somatic openers, and energy-analysis's prompt asking for one sentence
  while six of its seven fallbacks were two — the fallbacks were right). The
  one knowing exception is the manifesto fallback when *every* answer was
  skipped: 18 words, below its own floor, and padding it would be worse.
- `energy-analysis` is the one AI endpoint with no `screenForCrisis()`, because
  both its inputs are written by the app, not the person. Wire any free-text
  field into it and the screen goes in with it.

## Safety — non-negotiable
- Safety settings stay at `BLOCK_ONLY_HIGH`. Never `BLOCK_NONE`. (Gemini's
  default, `BLOCK_MEDIUM_AND_ABOVE`, trips on ordinary distress language.)
- `screenForCrisis()` runs before any model call on every endpoint that touches
  user text. Never remove it or move it after generation.
- The client runs the same screen first (`adaptivAI.ts`, and `isCrisisText()`
  on screens whose answers aren't sent straight away: Parts Work, Diffuser,
  Laser answers, Insight, the Integration cue). That is what makes a failed
  request safe. Any new free-text field gets screened the same way.
- The crisis screen runs before the burnout intercept, the paywall, and
  anything else on Horizon.
- Integration renders nothing that reads as product, and saves no session,
  until the decree's crisis check has come back.
- Leaving the Crisis view (`exitCrisis`) clears the cycle and lands on the
  dashboard. It never returns to the screen that raised it, and never routes
  to checkout.
- A crisis response is never followed by generated content, upsells, share
  buttons, or level readouts. The client shows the bare `Crisis` view.
- Tuning the crisis gate: `CRISIS_PATTERNS` and `CONTRACTIONS` in
  `api/_lib/crisis.ts`. Changing the output check is the same discipline:
  `scripts/output-check.ts`, both directions, every time. A screen that rejects
  too much is as bad as one that rejects nothing — it sends every user the
  fallback. Writing that file caught three bugs in the check on its first run,
  including one that accepted `"There is a"`, the exact fragment Gemini
  returned live in August.
- Test both directions every time: `npm run test:crisis`
  (`scripts/crisis-check.ts`), and add the phrases you tuned for to it. It
  must fire on "I do not want to be here anymore" / "don't" / "dont", "I can't go on", "I want to kill myself", and
  stay quiet on "I cannot go on with this vendor", "die on that hill", "this
  project is killing me", "I'm dead tired", "I could kill for a coffee".

## Origins and domains
- `ALLOWED_ORIGINS` in `api/_lib/shared.ts`: `liveadaptiv.com`,
  `www.liveadaptiv.com`, `app.liveadaptiv.com`, localhost 3000/5173.
  `*.vercel.app` previews are allowed only when `VERCEL_ENV !== 'production'`.
- Requests from any other origin get 403. A new production domain must be added
  here, or every AI call on it silently falls back to canned text.

## Environment variables (Vercel project `adaptiv`)
- `GEMINI_API_KEY` (falls back to `GOOGLE_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`).
- `ACCESS_CIPHERS` — comma-separated access codes for `api/verify-cipher.ts`,
  case-insensitive. This is the only name for it. Do not add `VALID_CIPHERS`.
- `LEMONSQUEEZY_STORE_ID` (295177), `LEMONSQUEEZY_ALLOWED_VARIANTS`
  (comma-separated: 1576863 monthly, 1576855 yearly) for `api/verify-license.ts`. Unset means
  every license key is refused with `not_configured`.
- `MAILERLITE_API_KEY` — optional, `api/verify-license.ts` only. On a valid
  license, looks up the buyer's email (from the License API's `meta.customer_email`)
  in MailerLite and attaches `archetype`/`tier` from the `kinetic_archetype`/
  `kinetic_tier` subscriber fields (set by The Kinetic Audit quiz) to the
  verdict. Unset, or no matching subscriber, just means those fields are
  absent — never affects whether the license is accepted.
- Read them with `process.env`, never `globalThis`.

## Access and payment
- Free first cycle, then `CheckoutGate` (Lemon Squeezy links at
  `billing.liveadaptiv.com`). A locked user (free cycle done, no access)
  lands on it from "Return to Orbit" or when starting a new cycle; it has no
  back link. Unlocked users never see it. The key field ("Already subscribed?")
  is always visible there, not behind a link, so buyers coming back with a
  key from the receipt see where it goes.
- Unlocked (`hasAccess` in `App.tsx`) = a valid access code **or** a Monthly
  Access license key on this device. Both are entered in one field ("Have an
  access code or license key?"); a UUID-shaped entry goes to
  `/api/verify-license`, anything else to `/api/verify-cipher`.
- Access code: sets `la_adaptiv_manual_access`. Never expires.
- License key (`la_adaptiv_license`: key, instanceId, expiresAt, checkedAt,
  validAt):
  - First use activates the device in Lemon Squeezy (3 devices per key).
  - Re-checked about once a day, and whenever `expiresAt` has passed.
  - A definite no (expired, disabled, deactivated device) removes it at once.
    No verdict (offline, Lemon Squeezy down) keeps it for 7 days after the last yes.
  - The License API answers "valid" for any store's key, so
    `verify-license` also checks the store ID and variant, and validates
    before activating, so a foreign key never spends a slot.
  - Only the app subscription (monthly or yearly) unlocks the app. The Field
    Guide and Stress Transformation Guide do not.
- Both non-AI endpoints use `createLimiter()` from `shared.ts`: 8 tries per
  10 minutes per IP, plus the same origin check and 1 KB body cap.
- Access is still client-side state, not server-side entitlement: the AI
  endpoints don't check it.

## Voice (the `VOICE` block in `api/_lib/voice.ts` goes into every prompt)
Never: leverage, optimize, unlock, game-changer, journey, passion, seamless,
intentional (as a lifestyle adjective), empower, holistic, transformative.
Short declarative sentences. No therapy-speak. Never diagnose or imply clinical
authority. Avoid iPEC's trademarked "Energy Leadership", "catabolic" and
"anabolic" — use "Kinetic States" (1 Depleted … 7 Sovereign).

**The brand words are app copy, not generated text.** friction, protocol,
decree, sovereign, metabolize, alchemy, kinetic, mindset belong on headings,
buttons and anything the app says about itself. They are banned from anything
the model writes to the person or as the person, and `outputProblem()` enforces
that. `VOICE` used to tell six prompts to substitute them in ("friction, not
stress"), and the model complied: "I feel the friction with this app", "I will
metabolize the friction of being here". The decree is the one place the app
puts words in the user's mouth, so this mattered most exactly where it was
worst. The rule that replaced it — use the person's own nouns, and "this" when
they gave you none — is what makes a line feel written for them.
`energy-analysis` is the single exception (`allowBrand: true`): the Kinetic
ladder is its subject.

## Laser Coaching and The Move
Laser Coaching asks three questions, then the Integration screen asks one Move:
1. **The Story** (AI) — what they tell themselves the situation means. Placeholder "I tell myself…".
2. **True or Familiar** (fixed wording, from the Diffuser label; their Story answer is shown above it) — assumption: "If that’s an assumption, what else could it mean?"; fact: "If that’s a fact, what part is still up to you?"; none (Body path): "Is that true, or just familiar?". Never ask them to re-judge what they already labelled. Placeholder "It's…".
3. **The Signal** (AI) — what the situation is showing them. Placeholder "It's showing me…".
4. **The Move** (AI action question, same API call) — one thing they will *do*, answerable as "I will ___", aimed at how they handle the hard part (what they avoid or put off), never a chore on the object itself. `moveProblem()` rejects chores ("check / look at / review…"), noticing/feeling/thinking questions, and any question without "will you / are you going to / can you". Then "When will you do it?". Sentence: "[When], I will [action]." The answer field rejects non-actions ("that…", "I am…", "I feel…") with a hint instead of building "I will that…".

- `api/coaching-questions.ts` returns every question with an `alternate` for "Say it another way". The fallback and fixed wording live there and in `src/lib/adaptivAI.ts` (`coachingFallback`); keep both copies identical.
- The prompt uses its own plain-language rules, not `VOICE`: no brand words in questions, no state or pacing notes repeated to the person, shaped by one detail rather than restating their situation, under 14 words, no "Why", no yes/no. Describe what a question should *do*; never put copyable question wording in the prompt (that is how "What does that buy you?" happened).
- `questionProblem()` enforces this in code: a failing question (banned shape, brand word, statement opener, yes/no, too long, restating input) is swapped for its fallback and the response is labelled `'partial'` (`'fallback'` if nothing survived).
- Answers can be skipped ("Skip for now") and save as blank. All three go to the decree (`story`, `truthCheck`, `signal`) and to session history; the Signal answer becomes `expandingBelief`, the decree's truth. Sentence-starter chips fill an empty field and add to typed text, never overwrite.

## Honest outcomes
- The Integration read (`getAssessment()`) has one branch per real outcome:
  stress down to the clear zone, stress down, stress up, stress held with
  energy up / down / unchanged. It states what the numbers did and never
  claims a shift that didn't happen. "No change" is presented as useful
  information, not failure. The readout heading says "Kinetic Shift" only
  when the level actually rose.
- The decree is written at Seal It, before the post-session sliders, so it
  never knows the outcome. Its prompt keeps the person's claims the size
  they made them, drops fragments rather than stitching them in, and never
  uses "decree" or victory language.
- **It scales on entry state, through four registers** (`registerFor()` in
  `api/_lib/decree.ts`), and each one changes what the decree *is*, not just
  its adjectives — its purpose, its opening, its ending and its length:
  **permission** (L1–2 or burnout; stopping is the strong move, 20–35 words,
  nothing that asks them for effort), **a line drawn** (L3–4, 30–45),
  **forward** (L5–6, 35–55, builds to the action), **the standard** (L7,
  35–55, spare authority). An earlier version split this three ways but only
  swapped adjectives, and every decree came out the same shape, which read
  flat. The fallback carries the same four registers, so a depleted person is
  never handed a forward-leaning decree by the fallback path.
- The prompt matches their force **in both directions**. Not upgrading a claim
  was already a rule; not flattening one was the missing half. A person who
  wrote something decisive and got back an even-handed decree has been talked
  down to.
- The decree cannot know the shift, by design (it is written before the
  sliders). Entry level is the proxy. If it should ever reflect the actual
  movement, generation has to move after the re-assessment — which trades the
  instant decree for a wait, and is a decision to make deliberately.
- `minWords` on the decree is 18, and it is a truncation guard, not a quality
  bar. It was 25 once, which would have rejected the best decree this app has
  produced ("I decide what I carry. This project is killing me. I am not
  available for this depletion. I close my laptop." — 21 words). Short is what
  makes it land. If a floor ever rejects real output, the floor is wrong; do
  not pad the test case to fit it, which is how that one survived review.
- No clinical labels in the UI ("The Read", not "Clinical Read").

## Other prompts that mirror the person
- `reflection` and `horizon-question` use only what the person wrote. Never
  seed them with example symptoms ("cognitive fog", "racing thoughts") — the
  model repeats them back as if the person said them.
- `horizon-question` answers their last chat reply; "not sure" gets an
  easier question, not the same one reworded. Generic shapes ("what are you
  observing", "what signs") are swapped for a fallback.
- Diffuser asks for the loop as a statement. A question or "I don't know"
  gets one nudge before the Fact/Assumption filter.

## Careful with
- Every slider in the app is 1–10. `normalizeScale()` converts to 0–100 for
  prompt thresholds. Don't "simplify" it — a mismatch once made three of four
  somatic-echo tones unreachable.
- Scroll containers need `min-h-0` alongside `flex-1 overflow-y-auto`, or
  buttons fall off the bottom of the viewport.
- Vite loads `vite.config.js` before `vite.config.ts`. Both are committed and
  currently identical; change them together (or delete the `.js`).
- `clearCycleState()` in `App.tsx` resets one cycle's answers. When adding cycle
  state, add it there too, or it bleeds into the next session.

## Verify before pushing
```bash
npm ci
npm run build        # tsc -b && vite build
npm test             # crisis gate + output check, both directions

# tsc -b only covers src/ (tsconfig include). Vercel typechecks api/ during the
# function build, which is how three `process` errors reached a red deploy once
# after a green local build. Check it the same way:
npx tsc --noEmit --strict --target ES2022 --module ESNext \
  --moduleResolution bundler --skipLibCheck --types node --lib ES2022,DOM \
  api/*.ts api/_lib/*.ts
```
`npm run lint` currently fails on its own config.
For AI changes, check the browser console on a preview: `[adaptiv:*]` lines
show `ai` or `fallback` for each call. `fallback` on every call means the
endpoints aren't being reached.

## How we work
- Change code on a branch and merge through a PR. Don't upload files through
  GitHub's web editor — that is how `adaptivAI.ts` and `shared.ts` once landed
  in the wrong folders and broke the build for weeks.
- One Claude session per repo at a time. Parallel sessions produced
  overlapping branches that conflicted.
