---
name: grilling
description: Question the owner thoroughly about a change before its intent is written. Use at the start of every Draf code change, or when the user asks to be grilled or interviewed about a plan, decision or idea.
---

<!-- Adapted from mattpocock/skills (MIT), commit 688f28b1fffc493a91d0d92f4a41ec1a8a853194. See LICENSE. -->

Interview the owner until you reach a shared understanding. Treat the change as a
**design tree**: every decision branches into the decisions that depend on it.

## Asking

- Ask **one question at a time** and wait for the answer. Start with a decision that
  others depend on.
- Give your recommended answer with every question, with a short reason. Word the
  question so that "yes" accepts it.
- Keep questions short and in plain language. Briefly note the previous answer first.
- After each answer, work out which decisions are now settled and which have opened up.
- If an answer conflicts with an earlier one, an ADR or the code, say so and resolve it.

Use this format:

> **Question 3:** <question>
>
> **Recommended:** <answer and short reason>

## Facts and decisions

Finding facts is your job: look them up in the code, documentation or tools before you
ask. Decisions are the owner's: put them to the owner and never fill them in silently.

## Depth

Match the number of questions to the change. A small fix may need one to three. A new
feature needs every branch covered. Where relevant, cover:

- the goal, who it is for and what is out of scope;
- what the runner sees, including errors, empty states and wrong or late input;
- existing data, privacy and location data;
- architecture, new dependencies and costs, so the build does not have to stop for them;
- whether the look changes, which means mockups are needed;
- how the owner will recognize that it works.

## Finishing

You are done when no decision is open and nothing is silently assumed. Summarize the
decisions and list any remaining assumptions, then ask the owner to confirm. Do not
write the intent or change anything else until they do.
