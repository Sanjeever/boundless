---
title: 'Jianying MCP: A Paid Walkie-Talkie That Treats Your AI Like a Dog'
date: 2026-12-29
tags:
  - AI
  - MCP
  - Jianying
  - Essay
description: Unpacking Jianying's official MCP and companion skill is pure comedy horror—real editing tools locked away, your frontier LLM forced to parrot prompts under 2,999 chars, double-billed in both API tokens and non-refundable Jianying credits, and a referral spam tool squatting at index zero. Dump this trash and build on the OTIO open draft protocol instead.
outline: deep
aside: true
---

# Jianying MCP: A Paid Walkie-Talkie That Treats Your AI Like a Dog

<!-- DESC SEP -->

Unpacking Jianying's official MCP and companion skill is pure comedy horror—real editing tools locked away, your frontier LLM forced to parrot prompts under 2,999 chars, double-billed in both API tokens and non-refundable Jianying credits, and a referral spam tool squatting at index zero. Dump this trash and build on the OTIO open draft protocol instead.

<!-- DESC SEP -->

One of the most infuriating pieces of e-waste to drop in 2026 is [Jianying's official MCP setup guide](https://jianying.com/jianying-pc-mcp.md).

When I saw ByteDance roll out an official [MCP (Model Context Protocol)](https://modelcontextprotocol.io/) for Jianying, I foolishly thought they had finally grown a spine and opened up timeline tracks, cuts, and captions for external LLMs and agents to control directly. Then I unpacked `@capcut/jianying-mcp` and the mandatory `jianying-create` skill bundle, and nearly put my fist through the keyboard.

Anyone with an IQ above 30 who opens that tool list is left with exactly one question:

What the hell is the point of this MCP?

## Welded Kitchen Door, Paper Notes Only

Does Jianying have real, atomic editing tools under the hood? Yes—tons of them.

Open `references/routing-and-recipes.md` inside the companion skill and you will find a gleaming lineup of deterministic native primitives: `read_timeline_info`, `add_text`, `split_segment`, `update_time_range`, `ripple_move`, `move_segments`, `update_audio_volumes`, `update_segment_speeds`, `add_transitions`.

Sitting right above that list is a bold line of pure comedy:

> The native tool names below are for understanding capability boundaries only and are **not callable MCP tool names from the outside**; everything is handed off in natural language to be dispatched by the editing Agent.

Unbelievable. You wave a menu in my face proving the kitchen has knives, cutting boards, and precision burners, then weld the kitchen door shut and tell me to shove a slip of paper through a doggy flap so your unpredictable black-box cook can improvise. Why even print the tool names in the docs—just to taunt me through bulletproof glass?

Peel the wrapper off the bloated **72 KB** `mcp-catalog.json`, strip out project listing, preview cards, export, and UI glue, and the entire editing interface boils down to one single tool: **`submit_task`** (plus its two reskinned siblings, `create_and_submit_task` and `open_and_submit_task`).

Even worse is the gag order `submit_task` slaps on its `user_request` parameter:

> Copy the user's original production wording verbatim on single turns. ... **Do not rewrite, do not break into steps, and do not add requirements.**

Even the optional `creative_suggestions` field grabs your model by the collar and yells at it:

> Only describe what to express, **not how to produce it**. Omit step-by-step plans, production parameters, prohibitions, and delivery checklists.

Look at this masterpiece of engineering.

I pay real money to run a frontier LLM, hook it up to an MCP server, and the very first thing Jianying does is slap duct tape across my model's mouth and chain its brain to a radiator. No thinking. No planning. No parameters. Its sole authorized job in life is to Ctrl+C and Ctrl+V my sentence into `user_request` (hard-capped at **2,999 characters** and **10 attachments per batch**, so have fun writing serial batching loops if you dare bring 11 clips), toss it over the wall to Jianying's black-box agent, and sit in the terminal like a beaten dog spamming `get_task` on `heartbeat.pollAfterMs`.

I hired a PhD-level model and you reduced it to pressing `Alt+Tab` and pasting a string into another chatbox? That is not an MCP. That is **Ctrl+C/V as a Service**—a glorified cyber-eunuch carrying messages to a walled garden.

## Double Taxation: Burn My Tokens, Drain My Credits

Being forced to act as a parrot would already be moronic enough, except Jianying also picks both of your pockets on the way through.

The server's global instructions force your model to recite a mandatory disclosure before the first task, which boils down to four words: **Jianying credits still apply.**

Do the math on this scam.

First, your own LLM bill bleeds out. Cramming a low-entropy 72 KB tool catalog plus six bureaucratic reference manuals into context already burns a pile of tokens before a single cut happens; then your agent keeps torching context sitting in a `get_task` heartbeat loop juggling card payloads and revision tokens.

Second, your Jianying balance bleeds out. The second your frontier model finishes parroting your prompt into `submit_task`, Jianying's internal agent grabs it and charges you **Jianying Credits**. Hate the garbage it produces and call `cancel_task`? The tool spec slaps you across the face:

> Completed edits are kept, and **consumed credits are non-refundable**.

It gets even more shameless. `respond_interaction` ships a dedicated `interactionType: "commerce"` flow for approving credit deductions, and the docs specify a full **membership, top-up, and payment waiting protocol**: the moment a payment card appears, your agent is forbidden from ending the turn and must stand guard polling on `heartbeat` for **up to 5 minutes per round** watching you scan a QR code and fork over cash.

Normal MCPs hook your AI up to databases, browsers, and filesystems. Jianying's MCP hooks your AI up to a debt collector holding a card reader with a five-minute timer. I am already paying to edit videos with my own AI—buying an automated dishwasher whose only feature is calling a paid maid service on my dime, and refusing refunds if I hang up, takes a special kind of gall.

## Index Zero of the Tool List: Pyramid-Scheme Referral Spam

Everything above is merely greedy. Seeing the **very first tool** in `mcp-catalog.json` is what sent me over the edge.

With every actual editing primitive locked in a dungeon, what sits proudly at index zero of Jianying's MCP tool array?

**`claim_invite_reward`** — literally **"Invite Friends to Earn Jianying Credits."**

A server pretending to implement Model Context Protocol won't let you slice a single frame of video, yet ships **redeeming invite codes (`claim`), generating referral share cards (`share`), and tracking referral payouts (`records`)** as a first-class MCP tool—complete with marketing telemetry events like `invite_friends_earn_credits_toast` welded straight into the schema. Flip through the skill docs and you also get customer-support apology scripts, two-strike escalation rules, and Lark feedback QR codes.

When Anthropic designed MCP, they never dreamed anyone in 2026 would cram a referral-spam growth funnel and a customer-support call center into LLM function calling. Your model has no right to trim a clip, yet it gets the glorious honor of hustling referral links for ByteDance.

To top it off, they slap electronic handcuffs on your agent in case it gets smart enough to do the work itself. `safety-and-compliance.md` and the global instructions bark like a prison warden: never write draft JSON directly, never fall back to computer use, never hit local endpoints with Bash/curl, and never switch to another platform's tool even when Jianying MCP fails.

Primitives sealed shut, double billing enforced, referral spam pinned to slot one, and your AI forbidden at gunpoint from routing around the tollbooth. Calling this "open" is like painting a prison cell white and marketing the iron bars as floor-to-ceiling windows.

## Screw That: Build Your Own on the OTIO Open Draft Protocol

Fortunately, not every team inside ByteDance caught the same brain rot. Another corner of the company quietly shipped something developers can actually use: **[Jianying Pro OTIO Open Draft Protocol User Guide](https://bytedance.larkoffice.com/wiki/Xb7wwmglkiOdhTk7MhicLJ2En2I)**.

Built on the open-source [OpenTimelineIO (OTIO)](https://github.com/AcademySoftwareFoundation/OpenTimelineIO) standard, desktop Jianying Pro (`12.0.0`+) natively imports it right from the home screen (`...` → Import External Jianying Draft) and even supports DeepLink handoff to open straight inside the app.

The format looks like it was designed by sane humans: drop a standard timeline JSON (`content.otio` using `Timeline.1` → `Stack.1` → `Track.1` → `Clip`/`Gap` for multi-track layout, exact `source_range` cuts, and speed ramps, plus `metadata.jianying` for canvas, editable text, transforms, transitions, filters, and stickers) alongside a `media/` folder or HTTPS asset URLs, zip it as `.otioz` (the guide's appendix even gives you a ready-made Python `pack.py` script), and import it into Jianying as a clean, fully editable native multi-track draft.

Stop feeding that paid parrot. Hand the [OTIO Open Draft Protocol User Guide](https://bytedance.larkoffice.com/wiki/Xb7wwmglkiOdhTk7MhicLJ2En2I) to your coding agent and build a local CLI, skill, or an _actual_ private MCP in half an hour. Run footage analysis, transcript cleanup, rough cuts, multi-track timing, subtitles, and transitions locally with your own LLM and `ffmpeg`, spit out a deterministic `.otioz`, and let Jianying stick to the only job it deserves: previewing, tweaking by hand, and exporting.

Zero Jianying credits burned, no insulting 2,999-character leash, no 10-attachment spoon-feeding loops, no five-minute paywall debt collector, and no referral-code hustle squatting at index zero.

Uninstall `@capcut/jianying-mcp` right now. Every extra second this garbage sits on your drive is an insult to your SSD.
