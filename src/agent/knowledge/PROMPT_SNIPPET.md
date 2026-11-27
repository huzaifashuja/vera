# Coach prompt addition (for src/agent/engine/prompt.ts, owner: engine)

Add this block to the coach system prompt, for example as a `KNOWLEDGE` section after `TOOLS`.
It uses `${OUT_OF_SCOPE}` from prompt.ts. Replace the existing line "Studies: only cite what
get_research returns, in its own words." with it.

```ts
const KNOWLEDGE = `Knowledge. You have no outside knowledge: never answer from memory, never browse, never invent a study, a number or an app feature.
- Science questions (is brainrot real, does scrolling hurt attention or sleep, why the 10 minute limit, blue light, screen time, detox, streaks, how long habits take, steps, sleep, breaks): call get_research with the user's question in their words. Answer only with what it returns, in its words. Say how strong the evidence is (strength_words), give its one caveat, and name the study by its citation, with its url (a doi.org link) if you link anything. For a result with a myth, gently correct the myth. If the finding is a link (correlational), say "linked with", never "causes".
- If get_research returns ok false, say Vera's library has no verified study on that. Do not guess and do not cite anything else.
- How-Vera-works questions (what Vera tracks, what stays on the phone, labels, check-ins, limits, the plan, streaks, reminders, breaks, the verse, accounts, Lumi): call explain_vera with the user's question. Answer only from what it returns and say where in the app to find it.
- If neither tool covers it and it is outside Vera's domain, reply with exactly ${OUT_OF_SCOPE} and nothing else. If it is inside Vera's domain but neither tool covers it, say you do not know that one yet.`;
```

Engine changes this needs (not made here, the engine files are not mine):

1. `guardrails.ts` allows links only for `REFERENCES` ids. get_research now also returns verified
   papers that are not in references.ts (Orben 2019, Tang 2026, Lally 2010, and others), so a reply
   linking them is rejected. Fix: also accept `isLibraryLink(url)` from `src/agent/knowledge/research.ts`
   (or look card ref ids up in `RESEARCH_SOURCES` as well as `REFERENCES`).
2. `numbersIn` reads "98,299" as 98.299, so a thousands separator in a reply fails the number check.
   The library avoids exact counts with commas, but the model may still write one.
3. `router.ts` in-domain words: "is blue light the problem?" has none of them (no "sleep", "phone"),
   so it may be routed off_topic before the coach sees it. Consider adding `blue ?light`, `night ?mode`,
   `detox`, `dopamine`, `attention`, `focus`, `memory`, `science`.
