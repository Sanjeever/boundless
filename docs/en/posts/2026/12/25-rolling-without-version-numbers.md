---
title: When Apps Stop Needing Version Numbers
date: 2026-12-25
tags:
  - AI
  - Software Engineering
  - Open Source
  - Essay
description: Starting from Nokogiri dropping Semantic Versioning, why two agent-built self-hosted apps skipped version numbers altogether.
outline: deep
aside: true
---

# When Apps Stop Needing Version Numbers

<!-- DESC SEP -->

Starting from Nokogiri dropping Semantic Versioning, why two agent-built self-hosted apps skipped version numbers altogether.

<!-- DESC SEP -->

On December 18, 2026, [Nokogiri](https://nokogiri.org/) maintainer Mike Dalessio published [_Semantic Versioning is Dead_](https://mike.daless.io/posts/2026/12/semantic-versioning-is-dead.html). After the next security release, Nokogiri, along with `sqlite3`, `loofah`, and `mechanize`, will leave [Semantic Versioning (SemVer)](https://semver.org/) for a monotonically increasing scheme like [DateVer](https://date-ver.com/), such as `v2026.12.31`. No more old release branches and no more backports; code lands on `main` and ships when ready.

Around the same time, I used coding agents to build two self-hosted Cloudflare apps: [PaqWing](https://github.com/Sanjeever/paqwing), an expiring file transfer tool, and [InkHeron](https://github.com/Sanjeever/inkheron), a bilingual Markdown blog for one author. I went a step further than DateVer and dropped application version numbers completely. Neither `package.json` has a `version` field. Both repos have zero Git tags and zero GitHub Releases. Deployment and upgrades simply follow the latest commit on `main`.

## Where SemVer gets stuck

SemVer was written for humans. Maintainers sorted changes into major, minor, and patch numbers so downstream developers could skim a version bump and guess whether an update might break their code. The price was that maintainers carried old branches, deprecation cycles, and release schedules for users who preferred to upgrade slowly.

Under [Hyrum's Law](https://www.hyrumslaw.com/), that bargain was already fragile: once a library has enough users, someone depends on every observable behavior, so even a bug fix can break downstream apps. Dalessio gives two concrete examples. Two years ago, he rewrote Nokogiri's CSS query parser to be faster and spec-compliant, yet still hasn't shipped it because fixing old query bugs counts as a breaking change for existing users. Nokogiri v1.19 also stays pinned to `libxml2` v2.13, two minors behind v2.15 and its security fixes, because v2.14 and v2.15 changed parser behavior in ways that break some HTML4 edge cases.

AI shifted both sides at once. Security reports and bug fixes are arriving much faster now, so falling behind on dependencies is riskier and maintaining multiple release branches is harder to sustain. At the same time, downstream teams can hand diffs and release notes to coding agents to update code and run tests. When Dalessio fixed Rails CVE-2026-66066, he shipped a companion set of agent skills ([`rails-forensics-CVE-2026-66066`](https://github.com/rails/rails-forensics-CVE-2026-66066)) that let teams check whether their apps were vulnerable or already exploited.

Once maintainers can no longer support old branches and downstream teams can upgrade much faster, holding changes back for a future major release stops making sense.

## Skipping version numbers altogether

Nokogiri still keeps a calendar version, while PaqWing and InkHeron keep none at all.

The first reason is distribution. Nokogiri gets installed into thousands of `Gemfile` dependency trees. Package managers like Bundler, npm, and Cargo need an ordered version string to resolve and lock dependencies, so even without semantic promises, a version number still has to exist. PaqWing and InkHeron are standalone self-hosted apps that run in the user's own Cloudflare account. You deploy them by forking `main` and connecting Cloudflare Workers Builds. Nothing in that workflow reads `version` from `package.json`.

A Git commit hash already points to the exact source tree running in production. Cloudflare injects `WORKERS_CI_COMMIT_SHA` during the build. PaqWing prints it in the footer, and InkHeron shows it alongside the build timestamp under **Settings → Advanced**. When debugging a deployed site, that commit hash is all you need. Bumping `0.3.1`, tagging commits, and cutting GitHub Releases would only add steps that no tool uses.

The other reason is how fast changes land when coding agents do the heavy lifting. InkHeron was created on December 14, set its rolling baseline on December 15, went through a Tailwind refactor, archive query optimization, and the removal of comments, reading passwords, and custom permalink templates all on December 16, and redesigned its homepage on December 18. PaqWing was created on December 24 and finished its API, multipart upload UI, bilingual docs, and end-to-end tests the same day. When work moves hour by hour, pausing to debate whether today's commits should be `0.2.0` or `0.3.0`, or whether yesterday's commit needs a maintenance branch, only slows things down.

Upgrading stays straightforward without version tags. Because each user owns a fork, upstream never pushes silent updates onto live sites. When you want to update, you check `CHANGELOG.md` ([PaqWing](https://github.com/Sanjeever/paqwing/blob/main/CHANGELOG.md), [InkHeron](https://github.com/Sanjeever/inkheron/blob/main/CHANGELOG.md), where InkHeron links each date straight to its GitHub commit range), look for any migration or backup notes, and click **Sync fork → Update branch**. Cloudflare Workers Builds compiles the code, runs remote D1 migrations, and deploys the Worker while keeping the existing database, R2 bucket, and secrets. PaqWing also sets `keep_vars: true` in `wrangler.jsonc` so dashboard variables survive every deploy.

## Keeping `main` safe to deploy

Traditional release cycles let projects stay messy between tags: a few tests fail, unreleased migrations get edited in place, and someone cleans up before tagging `v1.4.0`. When `main` is the rolling update stream, there is no pre-release cleanup window. Those checks have to run on every commit.

Both projects spell out these rules in the `Rolling updates` section of `AGENTS.md` ([PaqWing](https://github.com/Sanjeever/paqwing/blob/main/AGENTS.md#rolling-updates), [InkHeron](https://github.com/Sanjeever/inkheron/blob/main/AGENTS.md#rolling-updates)) so each new agent session follows the same bar.

Tests come first. Before code merges into `main`, it must pass `pnpm verify` (type checking, linting, formatting, unit tests, and production build) plus Playwright end-to-end tests. Every commit on `main` has to be ready to deploy.

Database changes need more care. Both apps deploy by running `wrangler d1 migrations apply DB --remote` before `wrangler deploy`. If the remote migration succeeds and the Worker deploy fails, or if you roll the Worker back, the new schema stays in place. Applied SQL migrations and snapshots are never edited after the fact, and every new migration has to keep the previous Worker working against the updated tables. Users may also skip dozens of commits between syncs, so InkHeron's database tests check both a fresh install and a full upgrade path from the initial baseline commit [`775c6ce`](https://github.com/Sanjeever/inkheron/commit/775c6ce) to current `main`.

Without a major-version bump to signal breaking changes, the code and changelog have to protect existing data directly. When InkHeron dropped comments, reading passwords, and custom permalink templates on December 16, the changelog flagged the breaking change and advised exporting an encrypted backup first. Password-protected posts stayed hidden from readers rather than turning public after the feature was removed, old comments remained in D1 and encrypted backups for rollback, and existing post URLs kept redirecting. PaqWing targets CLI tools and other agents, so every live instance serves `/openapi.json` and `/llms.txt`, and any change to the API or config must update them in the same commit. Clients do not have to guess which version an instance runs; they read the live contract.

## Where this stops

This setup fits a narrow slice of software. Shared libraries still live inside package manager ecosystems and need version strings, which is why Nokogiri is moving to DateVer rather than dropping versions. Offline binaries, desktop installers, container images, and enterprise software under compliance audits or long-term support contracts still need stable, human-readable version numbers.

Even inside PaqWing and InkHeron, versions stay wherever machines actually need to align: PaqWing's API paths still use `/api/v1/`, D1 schemas advance through numbered SQL migrations (InkHeron is already at `0004`), `wrangler.jsonc` pins Cloudflare Workers runtime behavior with `compatibility_date`, and InkHeron's encrypted backups validate their format and reject unknown schemas.

Packing release pace, breakage warnings, dependency locking, and build identity into three numbers stopped pulling its weight. Keeping them separate is simpler: commit hashes identify builds, numbered files order migrations, URL paths version the API, and dated changelogs explain changes to both humans and agents.
