First Sign Up Flow: 

1. User first selects his goals and the answers of the relevant questions.
2. The above info will go to the second generate plan agent and that wil output n of tasks to do on that day
3. And then the next day the goals of the user and the answers and also tasks and state of each will go to the generate plan agent so that it can generate the next set of actions of the next day
4. Now if the user has completed all the tasks of the previous day then on the next day the generate plan agent will generate a bit more chalenging tasks to meet the user selected goals
5. And if the user has not completed all the tasks then the generate plan agent will generate a slighly lineancy tasks list for the next day
6. Now there is one thing to be cleared that what should happen to the tasks that the user has not completed either they will add up in the next day's tasks or overriden from the new days tasks ?
7. We also need to mark some tasks of day automatically like if a task is to maintain a screentime of 6h, or to complete 5k steps or to watch 2h max of instagram, youtube or tiktok then if the user dont mark that as completed in the app then the app will mark those tasks automatically based on the whole day data and only then it will get sent to the generate plan agent to give next day's plans


Things to do: 

1. Adjust the brain rot level controller as per the below thresholds and the generate plan agent will give the brain rot threshold on which we will show the brain rot content modal also try to pass all the frames instead of one to test:

- If brain rot >= 0.35 then increment the brain rot counter

- If ai generated >= 0.45 then increment the same brain rot counter as AI generated content will also be counted as brain rot in the app

---

## Status (implemented, 2026-11-10)

| Item | Where |
|---|---|
| Goals and setup answers go to the plan agent on the first day | Already in place (`src/sync/index.ts`) |
| The next day's request carries yesterday's tasks, their state and measured numbers, plus 7 days of history | `planHistory` in `src/sync/index.ts`, checked by `src/plan/ai/progression.ts` (it was a Supabase edge function when this was written; the planner now runs in the app through Firebase AI Logic) |
| Harder after a fully done plan, lighter after a partly done one | `progression` and `nextTargets` in `src/plan/ai/progression.ts`, rule 4 and rule 11 of the prompt |
| Unfinished tasks | Decided: the new plan replaces them; the planner may bring back at most one, smaller and reworded (rule 12) |
| Automatic ticks for steps, short-video time and whole-phone screen time | `src/plan/autoComplete.ts`; "at most" targets settle the next day and count for their own day's streak |
| Brainrot counter at P(brainrot) >= 0.35, P(AI) >= 0.45, AI counted as brainrot | `Labels.isRot`, `WellbeingWatch.kt`. These cut-offs were written for SmolVLM2, which is gone: Gemini Nano answers yes or no, so only yes or no counts now |
| The plan agent sets the brainrot box limit | `brainrot_limit_minutes` (5 to 20, default 10), applied in `src/state/AppState.tsx` |
| All frames to the model | Capture keeps up to 3 frames (the first 0.6 s in, then every 1 s), but Gemini Nano takes a single image, so it gets the best one |

Details: `docs/ARCHITECTURE.md`, section 4, "The day-to-day planning loop".
