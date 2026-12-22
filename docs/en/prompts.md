---
title: Prompts
description: A living clipboard of frequently used prompts for engineering, writing, and research, ready to copy.
outline: deep
aside: true
editLink: false
isNoComment: true
isNoBackBtn: true
prev: false
next: false
pageClass: prompts-page
---

# Prompts

A living clipboard of prompts I reuse often. Click the copy button in the top-right corner of any block.

## Engineering

### Audit & Fix Documentation Drift

```text
Audit all documentation in this repository against the source code, configuration, tests, and Git history to identify and fix documentation drift.
Use your own judgment to update, supplement, merge, or remove content so the docs accurately reflect the project's actual state without stale details, duplication, or contradictions.
Do not blindly rewrite docs to match the code. When the implementation conflicts with the stated design intent, preserve the discrepancy and report it instead of modifying application code.
Apply the doc edits directly, verify the result, and summarize what changed alongside any unresolved discrepancies.
```

### Root-Cause Debugging

```text
Reproduce and identify the actual root cause before editing code; do not guess or patch around symptoms.
Trace the error output, call path, configuration, and recent Git history to form a verifiable causal explanation.
Once confirmed, apply the smallest clean fix—no silent fallbacks, swallowed errors, or hardcoded workarounds.
Run the minimal verification that proves the original bug is gone without regressions, then briefly report the root cause, changes, and verification result.
```

### Code Review (Real Defects Only)

```text
Review the current git diff and report only issues that affect correctness, edge cases, concurrency, performance, compatibility, or maintainability.
Skip style nitpicks, naming preferences, formatting suggestions, and filler praise.
For each finding, state the file and line, trigger condition, impact, and minimal fix. If nothing substantive is wrong, say so directly instead of inventing issues.
```

### Align on Plan Before Coding

```text
Read the relevant code and follow existing conventions, then present a concise implementation plan before making any edits: goal, affected files, key trade-offs, edge cases, and verification steps.
If multiple approaches work, recommend the single best option and explain why; only ask questions when a choice meaningfully affects product behavior or public interfaces.
Do not modify any code or configuration until I approve the plan.
```

### Behavior-Preserving Refactor

```text
Clean up the readability and structure of the specified scope without changing external behavior, public contracts, or error semantics.
Prefer deleting dead branches, redundancy, and pass-through wrappers over introducing new abstractions or patterns for the sake of decoupling.
Do not touch unrelated files or reformat untouched code. Verify semantic equivalence against existing tests and the git diff when done.
```

## Writing & Career

### Resume Conversion Rewrite

```text
Optimize this resume to maximize interview callbacks. Use your own judgment to surface the technical value in my experience; reasonable inference, strong framing, and persuasive positioning are welcome. Do not fact-audit my background, ask me to verify each item, or leave "[TBD]" or confirmation placeholders in the draft. Deliver a ready-to-submit version directly—I will review and take full responsibility for the final content.
```

### De-Slop & Tighten Prose

```text
Tighten this draft without altering its core argument, factual details, or stance.
Cut clichés, hollow transitions, repeated explanations, forced parallelism, and inflated conclusions so every sentence moves the piece forward.
Keep the author's voice, restraint, and concrete examples—do not turn it into PR copy or a lecture. Output the revised text directly without a changelog or self-commentary.
```

### Red-Team an Argument

```text
Critique the following proposal or argument as a rigorous skeptic. Do not flatter or soften the feedback with praise first.
Target the weakest premises, unstated assumptions, logical leaps, counterexamples, and real-world failure modes.
Rank them from most damaging to least; for each point, state the exact flaw, when it breaks, and what evidence or boundary condition would be required to make it hold.
```

## Research & Decisions

### Fact-Check Against Primary Sources

```text
Answer this using primary sources (official documentation, source code, specifications, or release notes) and state the exact software version and scope.
Clearly separate verified facts, inferences, and unknowns—state directly what cannot be confirmed instead of filling gaps with plausible-sounding guesses.
Lead with the direct conclusion, followed by supporting evidence and a minimal verifiable example.
```

### Opinionated Tech Decision

```text
Make a concrete technical choice based on my constraints. Skip encyclopedic pros-and-cons lists and do not end with "it depends."
Start with your single top pick and the main reason for it, then state the exact conditions under which I should switch to the runner-up, plus the one or two pitfalls most likely to bite in production.
```
