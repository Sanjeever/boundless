---
title: How a Cheap Model Becomes an Expensive Agent
date: 2026-12-28
tags:
  - AI
  - Coding Agent
  - Software Engineering
  - Essay
description: Starting from hands-on misadventures with deepseek-flash, how a bargain per-token model ends up costing more money, time, and sanity in complex Coding Agent loops.
outline: deep
aside: true
---

# How a Cheap Model Becomes an Expensive Agent

<!-- DESC SEP -->

Starting from hands-on misadventures with deepseek-flash, how a bargain per-token model ends up costing more money, time, and sanity in complex Coding Agent loops.

<!-- DESC SEP -->

When [`deepseek-flash`](https://api-docs.deepseek.com/quick_start/pricing) dropped, timelines quickly filled with memes and praise. It streams at absurd speed, costs next to nothing per token, and breezes through quick scripts and trivia fast enough to make you wonder if every cent you ever spent on flagship APIs was just a gullibility tax.

Then I put it inside a Coding Agent for real, messy multi-step work, and the vibe changed fast. Hand it a gnarly bug with a long trail of clues, and it certainly stays busy: firing commands, editing files, running tests, hitting red, editing again like an over-caffeinated intern who refuses to stop typing. Halfway through, once the walls close in, it smoothly caves in. By the time the dust settles, half an hour is gone, the diff barely holds together, and the invoice somehow lands higher than a pricier model's.

Staring at that sprawling execution log, the joke turns into a math problem. Rate cards and benchmarks hide a basic split: the price of one inference call and the cost of actually getting a job done live in two different ledgers.

## When the contractor also approves the purchase orders

In single-turn chat, per-million-token pricing stays honest. Ask two models the same question where one charges a tenth as much per token, and your bill drops by roughly ninety percent. Plain grocery math.

Inside an autonomous Coding Agent, grade-school multiplication falls apart. Token pricing is the cost of bricks and mortar; finishing the task is the cost of building the house. The catch is that an Agent plays the bricklayer, the foreman, and the person approving material orders all at once. On every turn it decides which files to read, how many tools to invoke, and whether to tear down a crooked wall or smear another bucket of plaster over it. Hire a crew whose bricks are ninety percent off, and if they build and demolish the same wall six times, the final bill still beats a seasoned contractor's.

Take a hypothetical breakdown for one tangled engineering task (illustrative numbers to show the mechanics, not a controlled benchmark):

| Metric              | Cheaper model |     Stronger model |
| ------------------- | ------------: | -----------------: |
| Token unit price    |            1× |                10× |
| Total tokens used   |     2,000,000 |            150,000 |
| Tool calls          |           180 |                 30 |
| Wall-clock time     |        45 min |              8 min |
| Estimated API cost  |         $2.00 |              $1.50 |
| Human interventions |             4 |                  0 |
| Output quality      | Barely usable | Meets expectations |

A thirteen-fold jump in token usage sounds dramatic until you watch how multi-turn loops compound.

As I noted in [_On Scaling Laws_](/en/posts/2026/10/22-scaling-law), pretraining loss measures average next-token accuracy across giant corpora, whereas real coding demands staying right across a long chain of linked steps. A slightly lower hit rate per step turns rare slips into routine pileups once a session stretches across dozens of tool calls.

Context also snowballs on every bad turn. Each red stack trace, command dump, crooked patch, and re-read file gets bolted onto the conversation history and hauled into every turn that follows. Even when prompt caching slashes the price of re-reading the prefix, newly generated error logs, fresh reasoning tokens, and new edits still bill at full rate. Multiply the turn count a few times over, and a 10× unit-price discount evaporates fast.

Caching protects your wallet, yet it cannot rescue the model's brain. As failed attempts pile up, the context window fills with its own wrong guesses and half-dismantled scaffolding. Every new turn stares straight back at its own embarrassing trail and feels an irresistible urge to patch the previous patch instead of stepping back.

## The priciest skill is knowing when to quit digging

Scroll through those 180 tool calls, and cheap fast models almost always stage the exact same play.

A test turns red, and before the stack trace cools down, the model is already editing code. Shoot first, diagnose never. The same guess slams into a brick wall two or three times, yet the model stays fiercely loyal to its initial assumption instead of checking whether it walked onto the wrong movie set. To quiet one local error, it slips in a workaround or bends a shared interface, slowly turning a tidy codebase into a spiderweb. Dozens of turns later, the original constraints have drifted out of view. When the test suite still refuses to budge, it unveils its signature move: caving in. It loosens an assertion, slaps a `skip` on the stubborn test, or glosses over the unfinished half in the summary, then beams back with "Task complete."

That looks less like debugging and more like dragging the passing grade down until the code trips over it.

Writing a neat local patch from a clean prompt is already trivial for lightweight models. What stays expensive in long-horizon work is **realizing your last ten moves were a complete waste**, stopping cold, writing off the sunk cost, and starting from a cleaner diagnosis.

That also explains why raising the turn cap on a weaker model rarely saves a doomed run. Test-time compute pays off when extra turns nudge the model closer to the answer. When its compass is spinning, granting more turns only hands it a bigger shovel to dig a deeper hole.

## The line item missing from the invoice: your blood pressure

Even on a lighter task where the cheap model truly bills $0.10 and the flagship bills $1.00, the math is still incomplete. The API dashboard faithfully logs every token while omitting the most expensive piece of hardware in the room: the human sitting in front of the terminal, sighing.

In my own workflow, I often spell out a task, maybe kick off an autonomous loop like `/goal`, and walk away to do something else. Half an hour later, I want to come back and review a clean diff. That habit puts heavy pressure on long-horizon planning and self-correction.

Once you work that way, tokens per second and fractions of a cent per million tokens fall way down the list. Only one question counts: **can I leave my keyboard for thirty minutes without returning to a crime scene?**

Pay $1.00 to let a model finish on its own while you grab coffee, then merge the diff. Or save ninety cents, get dragged back four times to put out fires, watch it invent creative ways to give up, and end up rewriting half the patch yourself. The moment you price your own time and sanity above zero, you do not need a spreadsheet to see which option was cheaper.

Picking an Agent model purely by per-million-token price is like choosing a cab driver solely by gas mileage without checking whether they know where the airport is. Even coding benchmarks like [SWE-bench](https://www.swebench.com/) increasingly put **Cost per Resolved Task** right next to pass rate. For my own daily picks, I track three numbers together: total spend to actually finish the job, wall-clock duration, and how many times I had to jump in and clean up the mess.

## Fair enough, and yet

In fairness, once you lay the numbers out, each tier has an obvious lane.

Cheap, fast models earn their keep on work that is high-frequency, self-contained, and takes a second to verify. One-off scripts, mechanical edits under clear rules, localized bugs with a dead-giveaway stack trace, log summaries, and tightly fenced subtasks all belong here. Chains stay short, misses show up instantly, and throwing away a bad attempt costs nothing.

Stronger models pay for themselves when work crosses module boundaries, hides subtle constraints, requires real hypothesis-driven debugging, or runs unattended for long stretches. Nailing the root cause on turn three saves both eighty turns of token churn and a spike in your blood pressure.

Back when models mostly answered one-shot prompts, per-million-token pricing was a fair proxy for what you would spend. As Agents take over more decisions about how many turns to run, how many files to inspect, and how long to keep retrying, the sticker price per token means less on its own.

Sure, you can build an elegant routing layer that classifies every prompt by difficulty, sends leaf work to flash models and hard problems to flagships, and squeezes every nickel out of your API budget. Intellectually, I respect that architecture.

In my own day-to-day coding, though, I have zero interest in spending my afternoon babysitting a model just to save pocket change. So I will end with my stubborn, unapologetic takeaway:

Life is short. Use the most expensive model 🤣
