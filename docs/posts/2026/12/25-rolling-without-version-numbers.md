---
title: 当应用不再需要版本号
date: 2026-12-25
tags:
  - AI
  - 软件工程
  - 开源
  - 随笔
description: 从 Nokogiri 放弃语义化版本说起，聊聊为什么我用 Agent 做的两个自托管应用连版本号都省掉了。
outline: deep
aside: true
---

# 当应用不再需要版本号

<!-- DESC SEP -->

从 Nokogiri 放弃语义化版本说起，聊聊为什么我用 Agent 做的两个自托管应用连版本号都省掉了。

<!-- DESC SEP -->

2026 年 12 月 18 日，[Nokogiri](https://nokogiri.org/) 的维护者 Mike Dalessio 发了一篇短文，叫 [_Semantic Versioning is Dead_](https://mike.daless.io/posts/2026/12/semantic-versioning-is-dead.html)。他打算在下一个安全版本之后，让 Nokogiri 连同他参与维护的 `sqlite3`、`loofah` 和 `mechanize` 停用[语义化版本（SemVer）](https://semver.org/)，改用按日期递增的 [DateVer](https://date-ver.com/)（比如 `v2026.12.31`）。以后不再维护旧分支，也不再回溯补丁，代码合进 `main` 就发布。

我最近用 Coding Agent 做了两个跑在 Cloudflare 上的自托管应用：临时文件中转工具 [PaqWing](https://github.com/Sanjeever/paqwing) 和单作者双语博客 [InkHeron](https://github.com/Sanjeever/inkheron)。做法比 DateVer 更干脆一些。这两个项目直接去掉了应用版本号，`package.json` 里不写 `version`，GitHub 上没有 tag，也没有 Release，直接按 `main` 的最新提交滚动更新。

## SemVer 为什么卡壳

SemVer 原本是写给人看的。维护者把改动分进主版本、次版本和补丁三个数字里，下游不用细读代码，也能凭版本号猜个大概：小版本可以直接升，大版本先放一放。代价是维护者要替慢升级的用户背着旧分支、废弃周期和发布排期。

按照[海勒姆定律（Hyrum's Law）](https://www.hyrumslaw.com/)，只要用户足够多，任何可观察到的行为都会有人依赖，修一个 Bug 本身就能弄坏下游程序。Mike Dalessio 举了两个具体的例子。两年前他重写了 Nokogiri 的 CSS 查询解析器，更快也更合规范，可修掉旧 Bug 在存量用户眼里算破坏性变更，一直压到现在没发出去。另一边，Nokogiri v1.19 至今还绑着落后两个次版本的 `libxml2` v2.13，不敢升级带了不少安全修复的 v2.15，只因 v2.14 和 v2.15 的解析行为变化会弄坏一部分 HTML4 用法。

AI 让上游和下游的处境同时变了。一边是漏洞和安全报告密集涌来，拖着不升成了麻烦，维护者也没精力继续管一堆旧分支和补丁；另一边，下游可以把变更说明和 diff 交给 Agent 去改代码、跑测试，升级没以前那么贵了。Mike Dalessio 修 Rails 的 CVE-2026-66066 时，就在发版的同时配套了一套给 Agent 用的排查 skill（[`rails-forensics-CVE-2026-66066`](https://github.com/rails/rails-forensics-CVE-2026-66066)），帮开发者检查自己的应用有没有受影响、有没有被利用的痕迹。

既然旧分支养不起，下游也有办法更快跟进，继续靠三个数字把改动攒到大版本再发，就开始显得多余。

## 连版本号都省掉

Nokogiri 最后还是留了个日期版本号，PaqWing 和 InkHeron 干脆什么号都没留。

先是分发方式不同。Nokogiri 是装进无数项目 `Gemfile` 里的库，Bundler、npm、Cargo 这类包管理器需要一个能排序、能写进锁文件的版本号来解析依赖，哪怕去掉语义，数字本身也得留着。PaqWing 和 InkHeron 是直接部署在用户自己 Cloudflare 账号里的独立应用，使用方式是 Fork 仓库的 `main` 分支，连上 Cloudflare Workers Builds。整个流程里没有任何工具会去读 `package.json` 的 `version`。

Git 提交号本身就能唯一指向线上跑的那一版代码。Cloudflare 构建时会把 `WORKERS_CI_COMMIT_SHA` 注入环境，PaqWing 把它显示在页脚，InkHeron 把它和构建时间一起放在后台的「设置 → 高级」里。排查线上问题时，拿这串提交号直接就能对上精确的源码。再手动改 `0.3.1`、切 tag、发 GitHub Release，只是多一道没人消费的步骤。

另一个原因是 Agent 写代码的节奏。InkHeron 在 12 月 14 日建仓，15 日定下滚动基线，16 日一天里做完了 Tailwind 样式重构和归档索引优化，还直接移除了评论、阅读密码和自定义链接模板，18 日改版了首页。PaqWing 12 月 24 日建仓，当天就写完了接口、分片上传页面、双语文档和端到端测试。当改动按小时推进，一天里可能混着界面调整、性能改动和功能增删，停下来讨论这波算 `0.2.0` 还是 `0.3.0`、要不要给昨天的代码留个维护分支，只会平白拖慢节奏。

省掉版本号之后，用户升级的路径反而很直接。代码在用户自己的 Fork 里，上游不会强行推送更新。想升级时，打开按日期整理的 `CHANGELOG.md`（[PaqWing](https://github.com/Sanjeever/paqwing/blob/main/CHANGELOG.zh-CN.md)、[InkHeron](https://github.com/Sanjeever/inkheron/blob/main/CHANGELOG.zh-CN.md)，InkHeron 每个日期还会直接链到对应的 GitHub 提交范围），确认有没有迁移或备份提醒，然后点一下 **Sync fork → Update branch**。Cloudflare Workers Builds 会自动编译、执行远程 D1 迁移并部署新 Worker，同时保留原有的数据库、R2 存储桶和密钥；PaqWing 还在 `wrangler.jsonc` 里开了 `keep_vars: true`，连控制台里设过的变量也一并保留。

## 靠什么保证主分支随时能用

以前有发版周期挡着，平时主分支偶尔挂几个测试、没发出去的数据库迁移反复改写，等到准备打 `v1.4.0` 标签之前再集中收拾就行。直接拿 `main` 做滚动更新，就没了这段修补期，原来的发版检查得挪到每一次提交里。

两个项目的 `AGENTS.md`（[PaqWing](https://github.com/Sanjeever/paqwing/blob/main/AGENTS.md#rolling-updates)、[InkHeron](https://github.com/Sanjeever/inkheron/blob/main/AGENTS.md#rolling-updates)）里都专门写了一节滚动更新规则，让每次新开会话的 Agent 遵守同一套约束。

首先是测试。代码合进 `main` 之前必须跑通 `pnpm verify`（类型检查、lint、格式检查、单元测试和构建）以及 Playwright 端到端测试，保证每一笔推上去的提交都能直接部署。

更棘手的是数据库。两个项目的部署命令都是先跑 `wrangler d1 migrations apply DB --remote`，再跑 `wrangler deploy`。这里有个很容易踩的坑：如果远程迁移已经执行完，后面的 Worker 部署却失败了，或者上线后不得不把 Worker 回滚到上一版，库里留下的依然是新表结构。所以已经用过的 SQL 迁移文件和快照不能事后修改，新增的迁移也必须保证上一版 Worker 对着新表还能正常运行。另外，用户可能隔了很久才同步一次 Fork，一口气跨过几十个提交；InkHeron 的数据库测试因此同时跑两条路，一条从空库冷启动，另一条从最初的基线提交 [`775c6ce`](https://github.com/Sanjeever/inkheron/commit/775c6ce) 一路迁移到当前代码。

碰到破坏性变更，也得靠具体处理兜住，不能指望升个大版本号就算交代过了。InkHeron 12 月 16 日砍掉评论、阅读密码和自定义链接模板时，在当天更新日志里标出了破坏性变更并提醒先导出加密备份；旧的密码保护文章继续对读者保持隐藏，不会随着功能移除而意外公开；原有评论仍留在数据库和备份里方便回滚；旧文章链接继续保留重定向。PaqWing 则面向 CLI 和其他 Agent，直接在运行实例上提供 `/openapi.json` 和 `/llms.txt`，规定改动接口或配置时要在同一笔提交里同步更新。调用方不必猜这个实例装的是哪一版，直接读线上文档就行。

## 适用边界

这套做法挑项目。作为依赖装进别人工程里的库，离不开包管理器的版本解析，最多像 Nokogiri 那样换成日期版本。需要分发离线安装包、桌面客户端、容器镜像，或者面向企业合规审计和长周期支持（LTS）的软件，也依然需要稳定的人类可读版本号。

就算在 PaqWing 和 InkHeron 里，版本号依然留在机器需要对齐的地方：PaqWing 的接口路径还是 `/api/v1/`；D1 数据库靠按序号递增的 SQL 迁移往前走（InkHeron 已经走到 `0004`）；`wrangler.jsonc` 用 `compatibility_date` 钉住 Cloudflare Workers 的运行时行为；InkHeron 的加密全站备份也有明确的结构校验，遇到不认识的新格式会直接拒绝导入。

把发布节奏、破坏性警告、依赖锁定和运行标识全都挤进 `X.Y.Z` 三个数字里，早就不够顺手了。拆开之后，提交号管运行代码，迁移序号管表结构，接口路径管协议，按日期写的更新日志给人和 Agent 看，各自管好自己的事。
