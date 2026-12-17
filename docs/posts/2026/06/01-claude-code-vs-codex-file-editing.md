---
title: Codex 与 Claude Code 的文件编辑
date: 2026-06-01
tags:
  - 随笔
  - AI
  - 编程
  - 工具
description: Codex 用补丁描述修改，Claude Code 用精确文本替换，两种文件编辑模型在定位上下文与失败方式上各有取舍。
outline: deep
aside: true
---

# Codex 与 Claude Code 的文件编辑

<!-- DESC SEP -->

Codex 用补丁描述修改，Claude Code 用精确文本替换，两种文件编辑模型在定位上下文与失败方式上各有取舍。

<!-- DESC SEP -->

表面上看，Claude Code 和 Codex 做的事情差不多：读代码、改代码、跑命令。但细看它们落盘修改的那一步，两边走了不同的路：Codex 用补丁描述变更，Claude Code 则用精确文本替换或整文件写入。

## Codex：补丁思维

Codex 的核心编辑工具是 `apply_patch`，接收一段类似 unified diff 的补丁文本，用来新增、删除、更新或移动文件。OpenAI 的 [Codex Prompting Guide](https://developers.openai.com/cookbook/examples/gpt-5/codex_prompting_guide) 里给出了它的典型格式：

```text
*** Begin Patch
*** Update File: path/to/file.ext
@@
-旧内容
+新内容
*** End Patch
```

这种写法离 Git diff 很近。删了哪几行、加了哪几行，在工具调用里一眼就能看清；一次顺手改动多个文件，或者在改代码的同时重命名文件，也都能装进同一份补丁里。

代价是补丁对上下文很敏感。如果提供的上下文太短，在相似代码扎堆的文件里就会找不准位置；要是遇到中文字符、Tab 混排或换行符差异，补丁也容易因为对不上原文件而报错。这时候 Codex 往往得先退回去跑一轮 `rg` 或读取命令，看清原貌后再重新打补丁。

## Claude Code：编辑器思维

Claude Code 把“局部修改”和“完整写入”拆成了两个工具：`Edit` 和 `Write`。

`Edit` 做的是精确字符串替换——传入文件路径、`old_string` 和 `new_string`。只要 `old_string` 在文件里唯一，并且连缩进、空格和换行都分毫不差，替换就会干脆地完成。[官方工具参考](https://code.claude.com/docs/en/tools-reference#edit-tool-behavior)里也围绕这种匹配与唯一性设计了先读后改的约束。

这种模型很像人在编辑器里按下查找替换。它逼着模型在动手前先把文件读准，不能凭印象瞎猜。

但它的脾气也很直：只要多一个空格、少一个换行，或者同一段代码在文件里出现了两次而没有显式开启 `replace_all`，调用就会直接被打回。至于新建文件或推倒重写，则交给 `Write` 整篇落盘。

## 两种取舍

把这两种模型并排看，真正的分岔在于它们替模型设下的第一道摩擦不同。

`apply_patch` 天生像代码审查时读的 diff，跨几个文件做零星增删、顺手重命名都能装进一次调用，代价是对上下文行数和编码细节敏感；`Edit` 则按文件、按位置逐处精确替换，逼着模型把旧片段读准再落笔，而把整篇覆写单独划给 `Write`——方便新建文件，也最容易在改大文件时无意抹掉旁人的改动。

工具形态拦不住选错函数或改歪逻辑，但它决定了模型在什么时候被及时打回重读上下文。
