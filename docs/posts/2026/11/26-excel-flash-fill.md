---
title: 只填一格，Excel 怎么猜出整列？
date: 2026-11-26
tags:
  - Excel
  - 程序合成
description: 从一列拼音姓名讲起，看 Excel 快速填充怎样把示例变成程序，又怎样在一堆都算得对的程序里挑出一条。
outline: deep
aside: true
---

# 只填一格，Excel 怎么猜出整列？

<!-- DESC SEP -->

从一列拼音姓名讲起，看 Excel 快速填充怎样把示例变成程序，又怎样在一堆都算得对的程序里挑出一条。

<!-- DESC SEP -->

一列拼音姓名要改成名在前、姓在后，中间加一个点。`Zhang San` 写成 `San.Zhang`，`Li Si` 写成 `Si.Li`，`Wang Wu` 写成 `Wu.Wang`。

再往下一行是 `Chen Xiao Ming`。

填表的人一眼就知道这是陈小明，心里想的是 `Xiao Ming.Chen`。但如果你在 Excel 里输入前几格并按下 `Ctrl+E`，它吐出来的实际结果大概率是 `Ming.Chen Xiao`。前面每个名字都只有两个词，提取「第二个词」还是「最后一个词」，点号后面保留「第一个词」还是「除末尾词外的全部前缀」，落在前三行结果完全一样。

Excel 的[快速填充](https://support.microsoft.com/zh-cn/excel/using-flash-fill-in-excel)（Flash Fill）每次都要面对这种局面。在姓名旁边填一个改写后的结果，开始输入下一格时，Excel 会给出整列的预览，也可以直接按 `Ctrl+E`。它不知道什么叫「姓」或「名」，手里只有两串字符，原文和你写的答案。这个功能从 Excel 2013 开始提供，背后是微软研究院 Sumit Gulwani 等人的[程序合成](https://www.microsoft.com/en-us/research/wp-content/uploads/2017/10/program_synthesis_now.pdf)研究。

## 每个示例都在划掉程序

先只看第一格。从 `Zhang San` 到 `San.Zhang`，至少能找出三种说法：

- 照抄 `San.Zhang` 这串字；
- 从第七个字符取到末尾，接一个点，再接开头五个字符；
- 取最后一个词，接一个点，再接第一个词。

放在 `Zhang San` 上，三种说法写出的结果一模一样。

换成 `Li Si`，照抄的那条还是写出 `San.Zhang`。按位置截取的那条找不到第七个字符，`Li Si` 算上空格总共五个字符。只有按词来取的那条还站得住。

这种由输入输出示例反推程序的做法，叫[示例编程](https://en.wikipedia.org/wiki/Programming_by_example)（Programming by Example，PBE）。每个示例都是一条约束。能算对某个示例的程序构成一个集合，几个集合的交集，就是对所有示例都成立的程序。`Si.Li` 划掉了所有依赖「空格在第六位」的程序。`Wu.Wang` 和 `Si.Li` 形状相同，它能划掉的程序，`Si.Li` 基本都已经划掉了。

## 从答案倒推

候选程序从哪里来？Gulwani 在 [2011 年的论文](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/12/popl11-synthesis.pdf)里先限定程序只能用几种积木搭。`ConstStr` 插入一段固定文字，`SubStr` 从原文截一段。截取的位置可以按字符数来数（`CPos`），也可以按「左边是某种字符、右边是另一种」去找（`Pos`）。`Concatenate` 再把几段拼起来。

这些积木合起来，是一门只管文本转换的[领域特定语言](https://zh.wikipedia.org/wiki/领域特定语言)（Domain-Specific Language，DSL）。语言收得这么窄有它的道理。能表达的东西越多，符合示例的程序也越多，从里面找出对的那条就越难，论文[第 3 节](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/12/popl11-synthesis.pdf#page=2)开头谈的就是这个取舍。

用这套语言写，「取最后一个词，接点号，再接第一个词」大致是这样：

```text
Concatenate(
  SubStr2(v1, AlphTok, -1),
  ConstStr("."),
  SubStr2(v1, AlphTok, 1)
)
```

`v1` 是原文所在的格子，`AlphTok` 匹配一串连续的字母，`SubStr2(v1, AlphTok, -1)` 取从右数第一串字母，也就是最后一个词。把 `-1` 换成 `2`，就成了「取第二个词」。

算法从答案出发往回找。`San.Zhang` 中间那个点，原文里没有，只能来自 `ConstStr(".")`。点左边的 `San` 来路就多了，可以截最后一个词、第二个词、第七个字符到末尾、第一个空格之后的全部，也可以直接写成固定文字。`Zhang` 同样有好几种截法。还可以换一种切分，从 `S` 和 `an` 开始切，或者干脆把整串当成一段固定文字。

几种写法一相乘，数量涨得很快。Rishabh Singh 和 Gulwani 在 [2015 年的论文](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/06/cav15-1.pdf#page=3)里举过一个例子，只凭 `Roger` 写成 `Mr. Roger` 这一个示例，Flash Fill 学到的程序就超过一千万个。

一个个存下来不现实。2011 年的论文把答案里的字符边界当成节点。`San.Zhang` 有九个字符，连同开头和末尾一共十个节点。每两个节点之间连一条边，边上存着生成这一段文字的所有写法。从开头走到末尾的每条路径，沿途每条边各挑一种写法拼起来，就是一个候选程序。`San` 的各种截法只存在一条边上，后面无论接什么，都共用这一份（[第 4.1 节](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/12/popl11-synthesis.pdf#page=4)）。

第二个示例到来时，算法对两张图求交集。做法和两个有限自动机求交很像，节点两两配对，边上的写法集合也两两求交。依赖「空格在第六位」的写法，就在这一步从边上消失。

这种保留所有与示例相符的假设、每来一个新示例就收窄一次的思路，来自机器学习里的[版本空间](https://en.wikipedia.org/wiki/Version_space_learning)（version space）。Tom Mitchell 最早用它学习布尔函数，Tessa Lau 等人把它扩展成版本空间代数（Version Space Algebra），用来从用户的操作演示里学程序。Gulwani 在论文的[相关工作](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/12/popl11-synthesis.pdf#page=12)里说，他把这套概念搬到了只给输入输出示例的场景。

## 交集里还剩谁

三个示例过后，交集并没有缩成一条。在 `Chen Xiao Ming` 这一行，不同的程序会给出完全不同的答案：

| 原始姓名         | 规则 A（取第二个词 + 第一个词） | 规则 B（取最后一个词 + 第一个词） | 规则 C（取空格后全部 + 第一个词） | 规则 D（取最后一个词 + 剩余前缀） |
| ---------------- | ------------------------------- | --------------------------------- | --------------------------------- | --------------------------------- |
| `Zhang San`      | `San.Zhang`                     | `San.Zhang`                       | `San.Zhang`                       | `San.Zhang`                       |
| `Li Si`          | `Si.Li`                         | `Si.Li`                           | `Si.Li`                           | `Si.Li`                           |
| `Wang Wu`        | `Wu.Wang`                       | `Wu.Wang`                         | `Wu.Wang`                         | `Wu.Wang`                         |
| `Chen Xiao Ming` | `Xiao.Chen`                     | `Ming.Chen`                       | `Xiao Ming.Chen`                  | `Ming.Chen Xiao`                  |

Gulwani 在微软研究院的[一篇介绍](https://www.microsoft.com/en-us/research/blog/flash-fill-gives-excel-smart-charge/)里说，最大的难点在于示例并不能精确描述用户的意图。他举的例子是把 `Rick Rashid` 写成 `Rashid, R.`，这个 `R` 来自 Rick 还是 Rashid？

Excel 每格只能填一个结果，只好从剩下的程序里挑一条。2011 年的论文按[奥卡姆剃刀](https://zh.wikipedia.org/wiki/奥卡姆剃刀)手写了一套偏好。拼接的段数越少越好；能从原文截取，就不当成固定文字；按模式找位置，胜过按固定字符数找位置（[第 5.3 节](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/12/popl11-synthesis.pdf#page=9)）。论文也承认，其中一些选择带有主观成分。

手写规则会碰上同一种形状要求相反处理的情况。2015 年的论文摆了两个例子。

第一个是给名字加称呼，`Roger` 写成 `Mr. Roger`。`M` 在原文里找不到，只能是固定文字。`r` 却可以从 `Roger` 末尾截出来，真这样截，下一行 `Simon` 会变成 `Mn. Simon`。这里一个字母长的片段，应该当成固定文字。

第二个是名字缩写，`Mark Sipser` 写成 `M.Sipser`。`M` 同样可以当固定文字，那样 `Louis Johnson` 会变成 `M.Johnson`，而想要的是 `L.Johnson`。这里一个字母长的片段，应该从原文里取。

论文直接写明，这两种要求互相冲突。

能区分它们的线索藏在细节里。`M.Sipser` 里的 `M` 是大写字母，大小写和原文一致，「取第一个大写字母」又是实际任务里常见的截法。`Mr.` 里的 `r` 只有一个字符，占整个答案的九分之一，左右紧挨着的都是固定文字。2015 年的论文把这类线索整理成三十多个特征，给每个候选程序算一个线性加权的分数，权重从数据里学（[第 2 节](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/06/cav15-1.pdf#page=3)、[第 5.1 节](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/06/cav15-1.pdf#page=12)）。

训练用的 175 项任务来自 Excel 产品团队和帮助论坛，每项给 5 个示例。只对其中一个示例成立、放到同一任务其他示例上出错的程序记为错误，对所有示例都成立的记为正确。学习目标定得很宽松，它不要求把所有正确程序都排在前面，只要求有一个正确程序排在所有错误程序之前，反正任何一个正确程序都能算出对的结果（[第 4 节](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/06/cav15-1.pdf#page=9)）。

在一次三七开的划分里，123 项测试任务中，学出来的排序有 91 项只看一个示例就学对了，占 74%，手写排序一项都没有。要把 5 个示例全部给上的，手写排序有 72 项，新排序只有 4 项（[第 5.2 节](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/06/cav15-1.pdf#page=13)）。论文摘要给出的平均值是从 4.17 个示例降到 1.48 个。微软研究院的那篇介绍也提到，Excel 里的 Flash Fill 用基于机器学习的排序来挑程序。

在 Excel 软件里实际试一下就会看到，前三行照着填，按下 `Ctrl+E`，`Chen Xiao Ming` 那一行弹出的往往正是 `Ming.Chen Xiao`（即规则 D）。在它的特征排序模型里，把最后一个词提前、并把剩余前缀原样挪到点号后的那条程序拔得了头筹。它没有常识，只能依据特征权重押注统计上最可能的模式。

## 分歧出在哪一行

排序是在示例不够时押一个答案。版本空间还有另一种用法。把剩下的程序放到每一行上跑一遍，就能知道这一行会算出几种结果，而且不必把程序逐个枚举出来。前三行，所有候选的答案都一样。到了 `Chen Xiao Ming`，答案至少分成四种。

2011 年论文里的原型叫 QuickCode，是一个 Excel 2010 插件，后来改名 Flash Fill。它正是这样填表的。一格只有一种可能，直接填上。有好几种，先填排第一的，再把格子高亮，提醒用户看一眼。一种都没有，就填 `??`（[第 5.1 节](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/12/popl11-synthesis.pdf#page=9)、[第 6.1 节](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/12/popl11-synthesis.pdf#page=10)）。微软的快速填充帮助页没有提到 Excel 里有类似的标记。

所以给快速填充补示例，补在 `Wang Wu` 这样的行上，几乎划不掉什么。该补的是 `Chen Xiao Ming`。这一格的示例一旦写成 `Xiao Ming.Chen`，规则 A、B、D 就一起出局。

Excel 还是不知道什么叫名。它只是知道了，点号前面那段要从第二个词一直取到末尾，点号后面只要第一个词。
