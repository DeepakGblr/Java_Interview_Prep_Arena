# ADR-0012: Open-source practice library and AI-free review

- Status: Accepted
- Date: 2026-12-09

## Context
Without an AI key the app had about 280 curated questions, and written answers could only be self-rated on a slider. Free AI tiers all have daily caps. Unlimited practice without a server means content that ships with the app and review that runs locally.

## Decision
- **Practice library** (`public/library/*.json`, loaded into IndexedDB on first use):
  - **Exercism Java track (MIT)**: 131 of 136 active exercises. Each runs its own JUnit-style test class against the learner's file through the arena test kit (`tools/testkit`), our own minimal stand-ins for the JUnit 5/4 annotations and AssertJ assertions those tests use. `scripts/import_exercism.py` keeps an exercise only if its reference solution passes every test and its starter compiles, using the same compiler jar and test kit as the browser. It dropped 5: 2 need external libraries, 2 have helper test files, and 1 uses a custom assertion.
  - **HumanEval (MIT) and MBPP (CC BY 4.0), as translated to Java by MultiPL-E (BSD-3-Clause with a no-ML-training clause)**: 462 of 561 problems, using the app's standard argument/expected harness. MultiPL-E has no Java solutions, so verification is that the starter and every test compile together. HumanEval shows the benchmark's Python solution as the reference approach; MBPP problems say plainly that the tests decide. Problems that need the javatuples library, or that the translator can't express, were left out.
- **Self-check for written answers**: key points come from the question's rubric focus, else the model answer's bullets, else its sentences (`engine/keypoints.ts`). A conservative keyword match pre-ticks points the answer mentions, and the learner confirms each tick. The score is the share of points covered. Missed points become feedback gaps and feed the existing SM-2 review schedule. "Self-check (no AI)" is offered even when AI is connected.

## Consequences
- About 900 practice items work with no key and no network after first load.
- Self-check scores count as self-assessed (reduced mastery weight), as before.
- The library grows only when the import scripts are re-run, or when new sources are added the same way. Content quality follows the upstream sources: MBPP prompts are terse.
