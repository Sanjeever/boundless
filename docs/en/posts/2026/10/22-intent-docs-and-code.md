---
title: Intent, Docs, and Editable Code
date: 2026-10-22
tags:
  - AI
  - Software Engineering
  - Architecture
  - Vibe Coding
description: "When maintaining a repository with coding agents, rework usually comes from three gaps: unspoken intent, stale documentation, and layers of indirection that overflow working context."
outline: deep
aside: true
---

# Intent, Docs, and Editable Code

<!-- DESC SEP -->

When maintaining a repository with coding agents, rework usually comes from three gaps: unspoken intent, stale documentation, and layers of indirection that overflow working context.

<!-- DESC SEP -->

Suppose you ask an AI agent to add an Export button to an admin report.

A minute later, the button is on screen and clicking it downloads an Excel file. Then you open the sheet and find only the 20 rows from the current page—when what you actually needed was to reconcile the entire quarter’s sales totals.

The code compiles and the button works, yet the feature misses the mark. Look a little further down the road, and most rework when maintaining a repository alongside coding agents falls into three places: translating an idea into a checkable spec, keeping documentation in step as code changes, and keeping the codebase shaped so a collaborator can understand a change locally.

## Before Coding: Turn Intent into a Checkable Spec

Three old software engineering terms make it easy to diagnose why a feature comes back wrong: `Intent`, `Spec`, and `Impl`.

- **Intent** is the real-world job you want done: reconciling quarterly sales without copying and pasting page by page.
- **Spec (Specification)** turns that goal into checkable rules: export every row matching the active filters, round currency to two decimal places, and make the bottom total match the summary header.
- **Impl (Implementation)** is the code that makes it happen: reusing the filter query, bypassing pagination, and streaming the workbook back to the browser.

Building software moves along `Intent → Spec → Impl`. As [Yanyan Jiang’s Generative Software Engineering notes](https://jyywiki.cn/GSE/2026/lect1.md) point out, every arrow in that chain is an act of translation—and every translation can lose something along the way.

The first crack sits between `Intent` and `Spec`. If you want to reconcile quarterly totals but only ask for “an export button,” data scope and rounding rules remain unspoken. Even if the code satisfies every word of your prompt, a single page of rows still leaves you doing manual work.

The second crack sits between `Spec` and `Impl`. If the spec explicitly calls for “all matching rows,” yet the code reuses a paginated list endpoint out of habit, the bug lives in the implementation.

The charm of vibe coding is how fast an agent fills in blanks; the trap is that it fills them in quietly. Leave out the row scope, and it defaults to the current page. Say nothing about currency formatting, and it dumps raw floats. Each guess looks reasonable on its own, until five silent guesses add up to the wrong feature.

When something comes back off-target, figuring out _which_ arrow bent is far more effective than telling the agent “still broken, try again.” Taking thirty seconds to anchor both ends up front pays off quickly:

1. **Share the real goal first**: “I need to reconcile the quarter’s sales totals without paging through the table.”
2. **Ask for a short spec before code**: Following the spirit of [GitHub’s Spec Kit](https://github.blog/ai-and-ml/generative-ai/spec-driven-development-with-ai-get-started-with-a-new-open-source-toolkit/), have the agent list the key behaviors, edge cases, and acceptance checks in a few lines first. Once those look right, let it write the code.

## After Code Changes: Stop Stale Docs from Seeding the Next Session

Stay with that same report endpoint.

Originally it streamed a file directly back to the caller. Six months later, as data volume grows tenfold, exports move to a background job: the endpoint now returns a `taskId` first, and the caller polls until the file is ready to download.

The code is merged and deployed, but the README and integration snippet still show the old synchronous call. In the next session, a coding agent reads that outdated example to build a new page—and dutifully saves the JSON `taskId` response to disk as an `.xlsx` file.

That gap between evolving code and frozen prose is **documentation drift**. When humans and AI agents share a repository, stale docs are more than an eyesore: they enter the next context window and actively seed new bugs.

### Are the Docs Stale, or Is the Code Wrong?

When documentation and code disagree, the reflex is to update the docs to match the code. Before doing that, pause and ask whether the design legitimately changed or the implementation cut a corner.

If the team deliberately moved exports to background jobs, updating the integration guide is the right call. But if the spec required exporting _all_ matching rows and the code accidentally exported only the first page, rewriting the docs to say “exports the current page only” canonizes a bug as a feature.

As [Yanyan Jiang notes in _The Origins of Software Engineering_](https://jyywiki.cn/GSE/2026/lect5.md), **code tells you what the system does today, while agreed specifications tell you whether that behavior is right**. Check code and tests to verify response shapes; check requirements and commit history to verify whether a promise still holds.

### Record the Decision and the Reason Behind It

Docs that only describe _how_ the code works go stale fast; docs that record _why_ a choice was made stay useful for years.

A single sentence beside the export docs—“Switched to async jobs because synchronous exports timed out past 100k rows; must still include all filtered rows”—captures both the constraint and the invariant (the core idea behind [_Requirements and Architecture (1)_](https://jyywiki.cn/GSE/2026/lect6.md) and Michael Nygard’s [Architecture Decision Records](https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions)).

Six months later, anyone reading that line can tell which part is an implementation mechanism (`async jobs`) and which part is a non-negotiable promise (`all filtered rows`). Line-by-line descriptions of internal helper calls, on the other hand, can be deleted—the code already speaks for itself.

### Keep Fewer Copies and Fold Doc Checks into the Same Change

If the same API response schema is copied into `README.md`, `docs/api.md`, an example file, and `AGENTS.md`, every future change is an invitation to miss one of the four. Borrowing the rule from [_Requirements and Architecture (2)_](https://jyywiki.cn/GSE/2026/lect7.md), store a volatile fact in one place and link or derive it everywhere else:

- **Clear division of labor**: Let `README.md` cover getting started, `docs/` hold contracts and design rationale, and `AGENTS.md` define working rules and pointers.
- **Executable examples**: When integration snippets run as tests or scripts alongside the code, a breaking API change fails CI immediately instead of waiting to mislead the next reader.

Whenever a change alters external behavior, follow the [traceability trail](https://jyywiki.cn/GSE/2026/lect4.md) with `rg` before wrapping up:

```bash
rg -n 'exportReport|/api/reports/export|returns the file directly|synchronous export' .
```

Updating code, tests, and affected docs in a single [atomic change](https://jyywiki.cn/GSE/2026/lect3.md) is far less painful than staging a massive documentation cleanup twice a year. A few lines in `AGENTS.md` are enough to keep that habit in place:

```text
Documentation Consistency
- When changing behavior, interfaces, or configuration, use rg to find and update affected docs, examples, and comments.
- If implementation and agreed requirements conflict, check the context of the requirement instead of documenting a bug as expected behavior.
- Record the rationale behind key decisions and avoid duplicating volatile facts across multiple files.
```

## The Code Itself: Make Local Edits Safe

Even with clear specs and current docs, the shape of the codebase determines whether a coding agent can land a change cleanly.

Many familiar architectural habits grew up around large human organizations: strict layering, premature abstraction, template-driven decomposition, and extension points for futures that may never arrive. At a certain organizational scale those habits had their reasons, yet they often left behind a familiar tax: a small, direct change stretched into a long reading expedition.

To add a single field, you march through `controller`, `service`, `assembler`, `domain`, `repository`, `dto`, `mapper`, `converter`, and `facade`. Each layer keeps its own near-identical copy of the field; miss one mapping along the way, and the data quietly falls out of sync.

Whether the person making the edit is a human or an AI agent, the relevant causal chain has to fit in working memory first. Putting understanding ahead of ceremony simply means every layer should earn its keep by reducing cognitive load, rather than making the reader play detective across pass-through wrappers.

Four everyday yardsticks usually tell you where a codebase stands:

- **How many files does one change touch?** Touching a dozen files makes sense when they guard real protocol, permission, or storage boundaries. When they merely hand the same parameter down a bucket brigade under slightly different names, keeping them synchronized is pure busywork.
- **Do names speak the domain directly?** Directories like `auth`, `order`, `invoice`, and `comment` tell a collaborator where to start looking. When a project is mostly `common`, `base`, `shared`, `engine`, and `support`, nobody can locate order validation without opening half the repository.
- **Is the middle layer doing real work?** Every layer deserves one plain question: if we deleted it, what real safeguard would we lose? Isolating an external API, enforcing permissions, or providing a clean test seam is real work. Acting as a megaphone is a sign to merge.
- **Can you make a safe edit with local context?** When a module has clear inputs and outputs and few hidden global rules, you can verify a change locally and trace outward effects along explicit interfaces. When any one-line edit might trip an invisible wire three directories away, everyone slows to a crawl.

Multi-tenant isolation, plugin systems, shared cross-client protocols, and independent deployment carry genuine complexity of their own. Those problems still call for modular boundaries; what deserves to go is ceremonial scaffolding built only to make a codebase look “enterprise.”

When the next session opens, an agent does not need a transcript of every conversation you had today. It only needs a repository with clear constraints, up-to-date docs, and code whose causal chain fits cleanly in view.
