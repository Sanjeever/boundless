---
title: When Open-Source Foundations Freeze
date: 2026-12-22
tags:
  - AI
  - Open Source
  - Software Engineering
  - Essay
description: Starting from the libjpeg-turbo maintainer's distress post, how AI squeezes open-source foundations from both sides and pushes the software stack toward a black box where humans can only verify outputs.
outline: deep
aside: true
---

# When Open-Source Foundations Freeze

<!-- DESC SEP -->

Starting from the libjpeg-turbo maintainer's distress post, how AI squeezes open-source foundations from both sides and pushes the software stack toward a black box where humans can only verify outputs.

<!-- DESC SEP -->

Open a web page, scroll through photos on your phone, or glance at a screenshot, and the JPEG pixels on your screen almost certainly passed through [libjpeg-turbo](https://libjpeg-turbo.org/). Powered by hand-tuned [SIMD](https://en.wikipedia.org/wiki/Single_instruction,_multiple_data) routines across architectures, it encodes and decodes images two to six times faster than baseline `libjpeg`. It sits quietly inside Chrome, Firefox, Android, and nearly every Linux distribution, serving billions of people every day.

On December 17, 2026, its longtime maintainer DRC posted a blunt note on GitHub titled [*The Future of libjpeg-turbo*](https://github.com/libjpeg-turbo/libjpeg-turbo/discussions/959). The opening line leaves no room for softening:

> I won't mince words. The future of libjpeg-turbo is very uncertain.

At the bottom of the post sits an updated version of [xkcd #2347](https://xkcd.com/2347/). The original shows a towering stack of modern digital infrastructure balanced on one tiny peg labeled "a project some random person in Nebraska has been thanklessly maintaining since 2003." In DRC's edit, a robot stands in the corner with a rope tied around that tiny peg, leaning forward to yank it out.

![DRC's modified version of xkcd #2347: a robot at the bottom right leans forward, pulling a rope tied around the tiny supporting block holding up all modern digital infrastructure](/images/posts/2026/12/xkcd-2347-libjpeg-turbo.png)

Reading that thread left me with an uncomfortable prediction. Foundational libraries like this are likely to lose their human maintainers one by one, freeze or crack, and splinter into countless AI-generated forks that barely care about licenses or upstream consensus. From there, AI will gradually take over the software stack—from low-level libraries through middleware and up into the operating system—until most humans can only judge the output AI hands back, while fewer and fewer people remain capable of reading or auditing the process underneath.

That sounds dramatic on the surface. Walk through what is actually happening inside `libjpeg-turbo`, though, and each link in the chain already has a clear mechanical cause.

## Two blades closing at once

Underpaid, exhausted open-source maintainers are nothing new. DRC laid out the numbers plainly: after seventeen years of building enterprise-grade free software across `libjpeg-turbo`, VirtualGL, and TurboVNC, in a good year he nets five to six times less than a corporate salary—barely above what he earned at his first job thirty years ago.

What snapped a balance that had somehow held for over a decade was a pair of blades closing from opposite sides at the same time.

The first blade hits **maintenance cost**. AI has multiplied incoming bug reports by at least tenfold, compressing five years of reports into a few months.

Notice how the failure mode has shifted. Back in January 2026, when Daniel Stenberg [shut down curl's bug bounty program](https://daniel.haxx.se/blog/2026/01/26/the-end-of-the-curl-bug-bounty/), the flood was still mostly hallucinated "AI slop"—imaginary function names and fabricated traces that dragged valid vulnerability rates from above 15% to below 5%. By December, `libjpeg-turbo` was facing the next phase. DRC concedes that LLMs are getting better and false positives have dropped. What broke him is subtler: AI-driven fuzzing now combs through complex, twentieth-century C interfaces and unearths technically legal, hyper-pedantic edge cases that real-world applications will almost never trigger, wrapped inside five-page LLM essays that "beat 15 dead horses before finally reaching the point."

Finding an edge case takes minutes of compute; doing due diligence on it still takes human hours. By the 3.2.1 release in late October 2026, DRC was 200 hours in the hole. Six weeks later, another bug-fix release pushed him to 300 hours of unfunded labor over six months, while the project's General Fund replenishes at roughly 25 hours a month at a modest rate. He shut down public pull requests and security advisories and froze features until at least 2028. Even so, within 72 hours of posting, 15 new public issues and several private security reports landed in his lap.

The second blade is quieter and deadlier: it cuts off **funding**.

Historically, `libjpeg-turbo` stayed afloat because companies paid DRC to build features upstream, with overhead baked into those contracts to subsidize ongoing bug fixes. Now those same companies would rather let AI maintain a downstream fork that is "good enough for them." The market value of seventeen years of judgment—the craft required to make a feature solid enough for the entire world—drops toward zero.

In the comments, someone compared DRC to a farmer whose land suddenly grew tenfold while refusing to try a tractor: why not spend a hundred dollars a month on a frontier coding agent to triage and reproduce reports?

That sounds neat until it meets two hard walls. The first is provenance. There are only a handful of JPEG codebases in the world for an LLM to train on, and DRC has seen LLM code "borrowing" first-hand. If an AI patch quietly pulls code from a source incompatible with `libjpeg-turbo`'s IJG and 3-clause BSD licenses, an upstream maintainer has no reliable way to verify legal provenance. The second wall is the review bottleneck itself. In his December 20 follow-up referencing the [Hacker News thread](https://news.ycombinator.com/item?id=50951802), DRC noted the `libtiff` maintainer's experience: they already use AI to triage AI-generated bug reports, and it only goes so far—the humans who still have to review and sign off on the final fix cannot keep up with the submission rate.

Filing reports now approaches zero cost, verifying them stays bounded by human hours and legal liability, and private downstream forks drain away the funding that used to pay for upstream care. Asking big companies to stop taking maintainers for granted will not close a structural gap like that.

## After the shared block cracks, licenses lose their pull

DRC laid out three paths for the industry: live with a feature-frozen codec and stop treating every pedantic corner case as a zero-day emergency; fund the work properly; or watch him burn out and let forks fight to replace it—many packed with legally murky AI-generated code and missing seventeen years of test infrastructure.

That third path is no longer hypothetical. A preview already played out earlier this year.

In March 2026, the widely used Python encoding library `chardet` shipped version 7.0.0. Maintainer Dan Blanchard fed only the public API and test suite to Claude Code, generated a ground-up rewrite, and switched the license from its twenty-year copyleft LGPL to MIT. Original author Mark Pilgrim broke fifteen years of public silence to open [Issue #327](https://github.com/chardet/chardet/issues/327), arguing that someone steeped in the original codebase had no right to launder copyleft protections through a code generator.

Lawyers will argue for years over whether AI-assisted rewrites count as clean-room implementations or derivative works. Beneath the legal arguments, open-source licenses have always rested on a blunt economic calculation.

For decades, GPL, LGPL, and BSD pulled developers onto shared upstream trunks because **rewriting and maintaining battle-tested infrastructure from scratch was prohibitively expensive**. Respecting the license, contributing patches upstream, and waiting for maintainers was simply cheaper than going it alone.

Once an AI agent can maintain a private fork or regenerate a test-passing clone in an afternoon, that economic gravity weakens. Downstream teams do not even need to publish a fork and pick a public legal fight. As more organizations treat upstream as a one-time seed, pull it behind closed doors, and let agents patch it directly for production, the public commons starves. The license text in `LICENSE` stays untouched, while its real-world leverage erodes alongside the cost of rewriting code.

## How takeover settles layer by layer

Whenever someone suggests that AI will take over foundational libraries, middleware, and eventually operating systems, the obvious pushback arrives quickly: Linux kernels, browser engines, and hardware drivers are far too intricate to be replaced by AI overnight.

They will not be replaced overnight. Core layers backed by enormous commercial stakes, hardware quirks, real-time constraints, and compliance liabilities will not simply be abandoned. What gives way first is the independent, single-maintainer commons sitting at the bottom of xkcd #2347: C codecs, parsers, compression tools, format libraries. Even DRC concluded on December 20 that the only viable future for `libjpeg-turbo` is freezing its API as a hyper-stable SIMD core—where changes are bounded and historically safe—while leaving new formats and memory-safe front ends to brand-new projects.

The takeover will not arrive as a dramatic headline announcing an "AI OS." It behaves more like silt settling in a riverbed, layer upon layer.

At the base, frozen legacy C libraries spawn private, agent-maintained forks and AI-written memory-safe replacements. One layer up, middleware—SDKs, protocol adapters, data pipelines, glue code—loses the need for human-curated consensus first, because regenerating or patching it locally beats waiting on an upstream release. Deeper inside runtimes and operating systems, human organizations may still hold the merge keys, yet once the volume of drivers, compatibility shims, fuzz harnesses, and patches produced by agents persistently outpaces human line-by-line review, control drifts all the same.

Whether a foundational library shatters into wild AI forks or gets absorbed into big tech's AI-assisted internal pipelines, the trajectory points to the same place: the share of the stack written and modified by machines keeps climbing, while the share fully held inside any human mind shrinks.

## When humans are left only to check the output

What feels genuinely unsettling about this shift is the slow loss of human understanding underneath.

In 1985, Turing Award winner Peter Naur wrote a paper that reads sharper today than ever: [*Programming as Theory Building*](https://pages.cs.wisc.edu/~remzi/Naur.pdf). He argued that the real artifact of programming is the **theory** built inside the programmers' minds—why the system maps onto the world the way it does, which invariants hold weight, and which layer absorbs malformed input. Source code and documentation are only projections of that theory. Once the people carrying the theory leave, the program does not crash the next morning; it dies slowly as newcomers patch surface symptoms without grasping the structure.

People often reach for a reassuring analogy here: decades ago, programmers stopped writing assembly and reading machine code line by line once compilers matured, and software kept growing just fine.

That analogy misses the hinge. A compiler performs a **deterministic, semantics-preserving translation**. Giving up assembly did not mean giving up the theory of the program; the theory simply moved up into C, Go, or Rust, where humans still wrote and understood it.

When AI agents maintain downstream forks, patch obscure bugs discovered by other AI agents, and rewrite modules to satisfy test suites, **source code itself begins turning into something like compiler output**—an intermediate artifact nobody reads end to end. As I wrote in [*Intent, Docs, and Editable Code*](/en/posts/2026/10/22-intent-docs-and-code), even in everyday work, once a causal chain exceeds human working memory, editing degrades into guesswork. Across hundreds of thousands of lines of low-level infrastructure, humans retreat to the outer boundary: **verifying outputs**.

Does the JPEG decode cleanly? Do latency and throughput stay on target? Did the automated security scanner turn green?

Harder still to reverse is the generational gap. DRC spent seventeen years building a living theory of Huffman tables, pixel layouts, and cross-platform SIMD pipelines inside his head—and the market just told him that theory is worth less than a downstream AI fork that works well enough. Once the industry stops paying for bottom-up mastery, fewer new engineers have any reason to spend a decade learning codecs, linkers, and kernels from the ground up. Deep understanding withers quietly once it stops paying its keep.

## What remains outside the black box

A small detail near the end of DRC's December 20 update sticks with me. After explaining why he could not use AI in his coding workflow, worn down by the nonstop wave of reports, he relented on one point: he would look into free AI credits to help with initial triage.

Reports generated by AI end up triaged by AI.

`libjpeg-turbo` will probably not collapse tomorrow. It may sit there for another decade as a frozen, rock-solid SIMD core quietly decoding images across the world's devices. What is already cracking is a quiet assumption software engineering leaned on for decades: no matter how many layers of abstraction you stack, dig far enough down and you will still find a human who understands how the whole thing holds together.

As outputs grow easier to check and processes grow harder to inspect, the last foothold left in human hands narrows down to the verification boundary—specs, invariants, sandboxes, and black-box tests. As for what lives in the deep water outside our test suites, we are left hoping that the models writing the code and the models auditing it do not happen to share the same blind spots.
