---
title: 聊聊 Scaling Law
date: 2026-10-22
tags:
  - AI
  - 大语言模型
description: 从大厂为何敢提前砸下重金训练大模型说起，一步步拆解 Scaling Law 的直觉、算力分配、推理成本与当下争议。
outline: deep
aside: true
---

<script setup lang="ts">
import { computed, ref } from 'vue'

interface BudgetPreset {
  id: 'small' | 'chinchilla' | 'frontier'
  label: string
  flopsLabel: string
  flops: number
}

const E_FLOOR = 1.8172
const A_COEF = 482.01
const B_COEF = 2085.43
const ALPHA = 0.3478
const BETA = 0.3658

const budgetPresets: BudgetPreset[] = [
  {
    id: 'small',
    label: '小规模实验',
    flopsLabel: '10²² FLOPs',
    flops: 1e22,
  },
  {
    id: 'chinchilla',
    label: 'Chinchilla 级',
    flopsLabel: '5.88 × 10²³ FLOPs',
    flops: 5.88e23,
  },
  {
    id: 'frontier',
    label: '超大规模',
    flopsLabel: '2 × 10²⁵ FLOPs',
    flops: 2e25,
  },
]

const selectedBudgetId = ref<BudgetPreset['id']>('chinchilla')
// log2(N / N_opt), range [-3, 3] => 1/8x to 8x of compute-optimal N
const ratioLog2 = ref(1.94)

const currentBudget = computed(
  () =>
    budgetPresets.find(item => item.id === selectedBudgetId.value) ??
    budgetPresets[1]
)

function computeOptimalN(flops: number): number {
  const c6 = flops / 6
  const rhs = ((ALPHA * A_COEF) / (BETA * B_COEF)) * Math.pow(c6, BETA)
  return Math.pow(rhs, 1 / (ALPHA + BETA))
}

function predictLoss(n: number, d: number): number {
  return E_FLOOR + A_COEF * Math.pow(n, -ALPHA) + B_COEF * Math.pow(d, -BETA)
}

function formatCount(val: number): string {
  if (val >= 1e12) return `${(val / 1e12).toFixed(2)}T`
  if (val >= 1e9) {
    const b = val / 1e9
    return b >= 100 ? `${Math.round(b)}B` : `${b.toFixed(1)}B`
  }
  if (val >= 1e6) return `${Math.round(val / 1e6)}M`
  return `${Math.round(val)}`
}

const optimalN = computed(() => computeOptimalN(currentBudget.value.flops))
const optimalD = computed(() => currentBudget.value.flops / (6 * optimalN.value))
const optimalLoss = computed(() => predictLoss(optimalN.value, optimalD.value))

const selectedN = computed(() => optimalN.value * Math.pow(2, ratioLog2.value))
const selectedD = computed(() => currentBudget.value.flops / (6 * selectedN.value))
const selectedLoss = computed(() => predictLoss(selectedN.value, selectedD.value))
const lossDelta = computed(() => selectedLoss.value - optimalLoss.value)
const tokensPerParam = computed(() => selectedD.value / selectedN.value)

const strategyPresets = [
  { label: '小模型多读书', log2: -2.2 },
  { label: '训练最优谷底', log2: 0 },
  { label: '大参数欠训练', log2: 1.94 },
]

const regimeLabel = computed(() => {
  if (ratioLog2.value < -0.6) return '偏小模型 · 超量训练'
  if (ratioLog2.value > 0.6) return '偏大模型 · 书没读够'
  return '接近训练最优'
})

// Chart 1: Linear vs Log-Log power law (y = x^-0.15)
const POW_ALPHA = 0.15
const LIN_X0 = 56
const LIN_X1 = 294
const LOG_X0 = 376
const LOG_X1 = 614
const C1_Y0 = 42
const C1_Y1 = 212
const C1_W = LIN_X1 - LIN_X0
const C1_H = C1_Y1 - C1_Y0

function linPx(x: number): number {
  return LIN_X0 + (x / 1000) * C1_W
}

function linPy(y: number): number {
  return C1_Y1 - (y / 1.1) * C1_H
}

function logPx(x: number): number {
  // log10(x) in [0, 4] => x in [1, 10000]
  return LOG_X0 + (Math.log10(x) / 4) * C1_W
}

function logPy(y: number): number {
  // log10(y) in [-0.7, 0.08] => y roughly [0.2, 1.2]
  const minLog = -0.7
  const maxLog = 0.08
  return C1_Y1 - ((Math.log10(y) - minLog) / (maxLog - minLog)) * C1_H
}

function buildLinearPowerPath(): string {
  const pts: string[] = []
  const steps = 160
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    // Sample denser near 1 so the initial steep drop is crisp
    const x = 1 + 999 * Math.pow(t, 3)
    const y = Math.pow(x, -POW_ALPHA)
    pts.push(`${i === 0 ? 'M' : 'L'} ${linPx(x).toFixed(1)} ${linPy(y).toFixed(1)}`)
  }
  return pts.join(' ')
}

const linearPowerPath = buildLinearPowerPath()
const linearPilotXs = [1, 10, 100, 1000]
const linearPilotDots = linearPilotXs.map(x => ({
  x,
  cx: linPx(x),
  cy: linPy(Math.pow(x, -POW_ALPHA)),
}))

const logPilotXs = [1, 3, 10, 30]
const logPilotDots = logPilotXs.map(x => ({
  x,
  cx: logPx(x),
  cy: logPy(Math.pow(x, -POW_ALPHA)),
}))

const logTargetDot = {
  cx: logPx(3000),
  cy: logPy(Math.pow(3000, -POW_ALPHA)),
}

const logSolidPath = `M ${logPx(1).toFixed(1)} ${logPy(1).toFixed(1)} L ${logPx(30).toFixed(1)} ${logPy(Math.pow(30, -POW_ALPHA)).toFixed(1)}`
const logDashedPath = `M ${logPx(30).toFixed(1)} ${logPy(Math.pow(30, -POW_ALPHA)).toFixed(1)} L ${logPx(10000).toFixed(1)} ${logPy(Math.pow(10000, -POW_ALPHA)).toFixed(1)}`

// Chart 2: IsoFLOP U-curve
const X0 = 66
const X1 = 596
const Y0 = 34
const Y1 = 248
const W = X1 - X0
const H = Y1 - Y0
const LOG2_MIN = -3
const LOG2_MAX = 3

const yBounds = computed(() => {
  const leftL = predictLoss(
    optimalN.value * Math.pow(2, LOG2_MIN),
    currentBudget.value.flops / (6 * optimalN.value * Math.pow(2, LOG2_MIN))
  )
  const rightL = predictLoss(
    optimalN.value * Math.pow(2, LOG2_MAX),
    currentBudget.value.flops / (6 * optimalN.value * Math.pow(2, LOG2_MAX))
  )
  const maxL = Math.max(leftL, rightL)
  const span = Math.max(maxL - optimalLoss.value, 0.02)
  return {
    min: optimalLoss.value - span * 0.22,
    max: maxL + span * 0.16,
  }
})

function uPx(log2Offset: number): number {
  return X0 + ((log2Offset - LOG2_MIN) / (LOG2_MAX - LOG2_MIN)) * W
}

function uPy(loss: number): number {
  const { min, max } = yBounds.value
  return Y1 - ((loss - min) / (max - min)) * H
}

const isoCurvePath = computed(() => {
  const pts: string[] = []
  const steps = 120
  for (let i = 0; i <= steps; i++) {
    const offset = LOG2_MIN + ((LOG2_MAX - LOG2_MIN) * i) / steps
    const n = optimalN.value * Math.pow(2, offset)
    const d = currentBudget.value.flops / (6 * n)
    const l = predictLoss(n, d)
    pts.push(`${i === 0 ? 'M' : 'L'} ${uPx(offset).toFixed(1)} ${uPy(l).toFixed(1)}`)
  }
  return pts.join(' ')
})

const optDot = computed(() => ({
  x: uPx(0),
  y: uPy(optimalLoss.value),
}))

const curDot = computed(() => ({
  x: uPx(ratioLog2.value),
  y: uPy(selectedLoss.value),
}))

const gopherRefDot = computed(() => {
  if (selectedBudgetId.value !== 'chinchilla') return null
  const gopherN = 280e9
  const offset = Math.log2(gopherN / optimalN.value)
  const d = currentBudget.value.flops / (6 * gopherN)
  return {
    x: uPx(offset),
    y: uPy(predictLoss(gopherN, d)),
  }
})

const xAxisTicks = computed(() =>
  [-3, -2, -1, 0, 1, 2, 3].map(offset => ({
    offset,
    x: uPx(offset),
    label: formatCount(optimalN.value * Math.pow(2, offset)),
  }))
)

const yAxisTicks = computed(() => {
  const { min, max } = yBounds.value
  return [0, 0.33, 0.66, 1].map(frac => {
    const val = min + (max - min) * frac
    return {
      val,
      y: uPy(val),
      label: val.toFixed(2),
    }
  })
})
</script>

# 聊聊 Scaling Law

<!-- DESC SEP -->

从大厂为何敢提前砸下重金训练大模型说起，一步步拆解 Scaling Law 的直觉、算力分配、推理成本与当下争议。

<!-- DESC SEP -->

新闻里动辄出现这样的数字：某家公司又签下数亿美元的算力合同，拉起上万张显卡，连续几个月昼夜不停地训练下一代模型。

如果你顺着常识往回想一步，其实会觉得这件事挺反直觉的。写一款普通软件，大不了先放个小版本上线，看用户反馈慢慢改；训练一个前沿大语言模型（[LLM](https://en.wikipedia.org/wiki/Large_language_model)），却更像浇筑一座巨型水坝——水泥一旦倒下去，中途几乎没法推翻重来，等上几个月跑完，账单早就已经签收了。

实验室凭什么敢对一个还没造出来的模型提前押下这么重的注？

支撑这场豪赌的，是一套写在坐标纸上的经验规律：**Scaling Law（缩放定律）**。说穿了，它让研究团队能先花极少的钱，训练一批迷你版的小模型，量出它们的成绩，再顺着曲线往右延伸，提前估算出把投入放大一百倍、一万倍之后，那个庞然大物大概会落在什么水平。

要把这件事彻底看明白，得先从大模型平时到底在考什么试说起。

## 大模型考试，打的究竟是什么分

大语言模型在预训练阶段练的本事其实只有一件，简单到甚至有点枯燥：**文字接龙**。

你给它前半截话，它负责猜紧接着出现的下一个词。技术里把这个最小文字单元叫作 [token](https://platform.openai.com/tokenizer)，大致相当于大半个英文单词，或者一两个汉字。

给这场文字接龙打分时，考官不光看猜没猜中，更看重模型对**正确答案给出的把握有多大**。

比如前面写着“床前明月光，疑是地上（　）”。如果模型给“霜”分配了 95% 的概率，说明翻开底牌时它毫不意外，几乎不扣分；如果它把赌注全压在“水”和“砖”上，只给“霜”留了 1%，见到正确答案那一刻它就会大吃一惊，扣分极重。

这把用来衡量“模型有多意外”的扣分尺子，在信息论和机器学习里叫**[交叉熵损失（Cross-Entropy Loss）](https://en.wikipedia.org/wiki/Cross-entropy)**，习惯记作 $L$。分数**越低越好**。为了把海量书籍、代码和网页上的下一个词全都猜得足够稳，模型不得不悄悄学会语法、常识、逻辑乃至编程规律。

这里有一个很关键的细节：分数 $L$ 能降到 0 吗？

**不能。** 哪怕把全人类写过的文字全都背下来，看到“今天晚饭我打算吃（　）”，谁也没法 100% 笃定下一个词是“火锅”还是“拉面”。人类语言本来就带着固有的不确定性，这部分神仙也猜不透的底噪，在信息论里对应自然语言的[熵](<https://en.wikipedia.org/wiki/Entropy_(information_theory)>)，记作 $L_\infty$。所有模型能做的，只是把多出来的那部分无知，一点点往这条底线逼近。

有了尺子，再看桌上的三样原料：

- **参数量 $N$**：模型内部可调节的数字权重总数。你可以粗略把它想象成**脑容量**，或者一本用来记笔记的本子有多少页——页数越多，能装下的规律越细。
- **数据量 $D$**：训练时喂给模型读过的 token 总数，相当于它**一共读过多少页书**。
- **算力 $C$**：整个训练过程花掉的总计算量，通常用浮点运算次数（[FLOPs](https://en.wikipedia.org/wiki/Floating_point_operations_per_second)）衡量，落到现实里就是显卡干活的总工时和电费。

Scaling Law 研究的，就是这三样原料放大时，那把扣分尺子 $L$ 会沿着什么轨迹往下掉。

## 换一张坐标纸，曲线拉成了直线

2020 年，OpenAI 的 Jared Kaplan 等人在[《Scaling Laws for Neural Language Models》](https://arxiv.org/abs/2001.08361)里做了一组系统实验。他们把模型参数、训练数据和总算力一路放大好几个数量级，盯着损失 $L$ 的变化。

结果干净得让人吃惊。只要模型结构别设计得太离谱，无论层数深浅还是宽度胖瘦，只要某一项资源没有卡脖子，损失 $L$ 随规模 $x$ 的变化都贴着一条平滑的**[幂律（Power Law）](https://en.wikipedia.org/wiki/Power_law)** 往下走：

$$
L(x) \approx L_\infty + A x^{-\alpha}
$$

别被符号吓住，它翻译成白话只有一句话：**规模每乘以一个固定倍数，离底线 $L_\infty$ 剩下的那截差距，就按固定比例削掉一块。**

具体削多少，看指数 $\alpha$。Kaplan 等人测出来的指数其实很小（单看参数量时 $\alpha_N \approx 0.076$，单看数据量时 $\alpha_D \approx 0.095$，看总算力时只有约 $0.05$）。拿 $\alpha = 0.076$ 算一笔账：规模每扩大 **10 倍**，剩余差距大约乘以 $10^{-0.076} \approx 0.84$，也就是稳定削掉约 16%。

这就解释了一个经常让人困惑的画面。把同一条幂律曲线画在两种坐标纸上，观感完全相反：

<figure class="chart-frame">
  <svg
    class="chart-svg"
    viewBox="0 0 640 252"
    role="img"
    aria-label="左右对比同一条幂律曲线：左侧普通线性坐标下曲线开头骤降随后几乎贴平，右侧双对数坐标下同一条曲线拉成笔直斜线，小实验点可直接外推到大模型"
  >
    <text x="175" y="20" text-anchor="middle" class="panel-title">
      普通线性坐标（看着像很快见顶）
    </text>
    <line :x1="LIN_X0" :x2="LIN_X1" :y1="C1_Y1" :y2="C1_Y1" class="axis-line" />
    <line :x1="LIN_X0" :x2="LIN_X0" :y1="C1_Y0" :y2="C1_Y1" class="axis-line" />
    <line
      :x1="LIN_X0"
      :x2="LIN_X1"
      :y1="linPy(0.5)"
      :y2="linPy(0.5)"
      class="grid-line"
    />
    <line
      :x1="LIN_X0"
      :x2="LIN_X1"
      :y1="linPy(1.0)"
      :y2="linPy(1.0)"
      class="grid-line"
    />
    <path :d="linearPowerPath" class="curve-accent" />
    <circle
      v-for="pt in linearPilotDots"
      :key="`lin-${pt.x}`"
      :cx="pt.cx"
      :cy="pt.cy"
      r="3.5"
      class="dot-solid"
    />
    <text x="184" y="122" text-anchor="middle" class="annot-sub">
      后九成投入看着几乎没动静
    </text>
    <g class="axis-labels" font-size="10.5">
      <text :x="linPx(0)" :y="C1_Y1 + 17" text-anchor="middle">0</text>
      <text :x="linPx(500)" :y="C1_Y1 + 17" text-anchor="middle">500×</text>
      <text :x="linPx(1000)" :y="C1_Y1 + 17" text-anchor="middle">1000×</text>
      <text :x="LIN_X0 - 8" :y="linPy(0) + 4" text-anchor="end">0</text>
      <text :x="LIN_X0 - 8" :y="linPy(0.5) + 4" text-anchor="end">0.5</text>
      <text :x="LIN_X0 - 8" :y="linPy(1.0) + 4" text-anchor="end">1.0</text>
      <text :x="(LIN_X0 + LIN_X1) / 2" :y="C1_Y1 + 35" text-anchor="middle" class="axis-title">
        规模倍数（每格等距）
      </text>
      <text
        x="16"
        :y="(C1_Y0 + C1_Y1) / 2"
        text-anchor="middle"
        class="axis-title"
        :transform="`rotate(-90 16 ${(C1_Y0 + C1_Y1) / 2})`"
      >
        剩余可降误差
      </text>
    </g>
    <text x="495" y="20" text-anchor="middle" class="panel-title">
      双对数坐标（同一条曲线拉成直线）
    </text>
    <line :x1="LOG_X0" :x2="LOG_X1" :y1="C1_Y1" :y2="C1_Y1" class="axis-line" />
    <line :x1="LOG_X0" :x2="LOG_X0" :y1="C1_Y0" :y2="C1_Y1" class="axis-line" />
    <line
      v-for="tick in [10, 100, 1000, 10000]"
      :key="`lgx-${tick}`"
      :x1="logPx(tick)"
      :x2="logPx(tick)"
      :y1="C1_Y0"
      :y2="C1_Y1"
      class="grid-line"
    />
    <path :d="logDashedPath" class="curve-dashed" />
    <path :d="logSolidPath" class="curve-accent" />
    <circle
      v-for="pt in logPilotDots"
      :key="`log-${pt.x}`"
      :cx="pt.cx"
      :cy="pt.cy"
      r="3.8"
      class="dot-solid"
    />
    <circle :cx="logTargetDot.cx" :cy="logTargetDot.cy" r="5" class="dot-hollow" />
    <text x="444" y="68" text-anchor="start" class="annot-main">
      先训几个小模型
    </text>
    <text
      x="568"
      y="196"
      text-anchor="end"
      class="annot-accent"
    >
      虚线提前预估大模型落点
    </text>
    <g class="axis-labels" font-size="10.5">
      <text :x="logPx(1)" :y="C1_Y1 + 17" text-anchor="middle">1×</text>
      <text :x="logPx(10)" :y="C1_Y1 + 17" text-anchor="middle">10×</text>
      <text :x="logPx(100)" :y="C1_Y1 + 17" text-anchor="middle">100×</text>
      <text :x="logPx(1000)" :y="C1_Y1 + 17" text-anchor="middle">1000×</text>
      <text :x="logPx(10000)" :y="C1_Y1 + 17" text-anchor="middle">10⁴×</text>
      <text :x="LOG_X0 - 8" :y="logPy(0.25) + 4" text-anchor="end">0.25</text>
      <text :x="LOG_X0 - 8" :y="logPy(0.5) + 4" text-anchor="end">0.5</text>
      <text :x="LOG_X0 - 8" :y="logPy(1.0) + 4" text-anchor="end">1.0</text>
      <text :x="(LOG_X0 + LOG_X1) / 2" :y="C1_Y1 + 35" text-anchor="middle" class="axis-title">
        规模倍数（每向右一格 ×10）
      </text>
    </g>
  </svg>
  <figcaption class="chart-caption">
    图 1：以幂律示意曲线 y = x⁻⁰·¹⁵ 为例。普通坐标下曲线很快显得平缓，换到双对数坐标后则呈现跨越多个数量级的直线。
  </figcaption>
</figure>

画在普通坐标纸上，曲线开头掉得飞快，后面很快弯成几乎趴平的缓坡，肉眼看着就像“早就到头了”。一旦把横纵轴都换成[双对数刻度](https://en.wikipedia.org/wiki/Log%E2%80%93log_plot)（每向右挪一格乘以 10），同一条曲线瞬间被拉成了一根笔直向下的斜线。

这条直线同时递过来一个好消息，和一个坏消息。

好消息是**确定性**。实验室不用两眼一抹黑地去赌，只要花几万美元训出左半边那几个小圆点，拿直尺沿着斜率往右画出去，就能在动工之前相当准确地预测：砸进去一千倍算力，那个大模型的误差会掉到哪里。

坏消息就藏在横轴的刻度里。双对数纸上每向右挪动同样一小格，实际付出的算力账单要**乘上十倍**。从 1 百万涨到 1 千万，多花 9 百万；从 10 亿涨到 100 亿，纸上同样只前进了半寸，背后烧掉的却是成片的数据中心和发电站。

## 同一笔预算，该买更大的脑子，还是多读几倍的书

知道了“多投入会变好”，紧接着就会撞上一道非常现实的分钱题：手里的总算力预算 $C$ 是封顶的，这笔钱该拿去把模型参数 $N$ 做大，还是把训练数据 $D$ 喂多？

对于主流的稠密 [Transformer](<https://en.wikipedia.org/wiki/Transformer_(deep_learning_architecture)>)，总训练计算量有一条极其好记的[估算公式](https://arxiv.org/html/2203.15556v1#S3.SS3)：

$$
C \approx 6 N D
$$

这个 `6` 并不是拍脑袋凑出来的。模型每读进 1 个 token，内部的每个参数都要跟着算一遍：往前猜词时做一次乘法、一次加法，算 **2 次**浮点运算；猜完对答案、把误差倒推回去修正参数（反向传播），大约是前向的两倍，占 **4 次**浮点运算。一正一反加起来，正好是每个参数、每个 token 约 **6 次**运算。

于是整个训练的算力开销，就像一块面积固定的长方形：一边是脑容量 $N$，另一边是读书量 $D$。

**面积锁死时，把一边拉长两倍，另一边就必须砍掉一半。** 你造了一个两倍大的脑子，同样这笔电费，就只能喂给它一半的书。

2020 年 Kaplan 等人最早算出的分配方案非常偏爱“大脑子”：他们认为总预算扩大 10 倍时，参数量 $N$ 应该扩大约 5.5 倍（$N \propto C^{0.73}$），数据量 $D$ 只需扩大不到 2 倍（$D \propto C^{0.27}$）。那两年整个行业照单全收，参数一路狂飙——GPT-3 做到 175B，DeepMind 自家的 Gopher 做到 280B，微软和英伟达的 MT-NLG 更是堆到 530B，可它们读过的训练数据却统统停在 300B（三千亿）token 上下。

直到 2022 年，DeepMind 在著名的 [Chinchilla 论文](https://arxiv.org/abs/2203.15556)里一口气训练了 **400 多个**不同配比的模型（参数从 7000 万覆盖到 160 亿，数据从 50 亿覆盖到 5000 亿 token），把这件事从头重测了一遍。

他们发现早期实验踩进了一个隐蔽的坑（见论文[第 2 节的方法对比](https://arxiv.org/html/2203.15556v1#S2)）：Kaplan 当年给不同训练长度套用了固定跨度的学习率衰减计划，很多模型还没跑完完整的退火收尾就被截停打分，相当于拿百米冲刺的配速给长跑选手掐表，低估了“多读书”带来的后劲。给每组预算单独配齐完整的余弦学习率衰减之后，结果大变样。

Chinchilla 的结论很干脆：**算力预算放大时，模型参数量 $N$ 和训练 token 数 $D$ 应当按接近 1:1 的比例同步放大**——换算下来，大约**每 1 个参数要配上 20 个训练 token**。

为了验证这张新账本，他们拿出和自家 280B 大模型 Gopher 几乎相同的总算力，把参数狠狠砍到四分之一，把训练数据放大到四倍多，造出了 70B 的 Chinchilla（数据引自[论文第 1 节](https://arxiv.org/html/2203.15556v1#S1)）：

| 模型       | 参数量 $N$ | 训练 token 数 $D$ | 每参数配比 $D/N$ | MMLU 综合得分 |
| ---------- | ---------: | ----------------: | ---------------: | ------------: |
| Gopher     |       280B |              300B |           约 1.1 |         60.0% |
| Chinchilla |        70B |              1.4T |             20.0 |         67.5% |

结果 70B 的 Chinchilla 在 MMLU 上比体积大四倍的 Gopher 高出 7.5 个百分点，在绝大多数下游评测里全面反超。那批早期巨无霸全员严重**欠训练**——花大价钱盖了一座能装十万本书的图书馆，买完砖瓦之后，口袋里只剩两千本书的钱。

你可以拖动下面的滑块，亲自把一笔固定的算力预算在“大参数”和“多数据”之间来回拨动，看看预测损失会怎样沿着一只 U 型碗滑动：

<figure class="sim-frame">
  <svg
    class="chart-svg"
    viewBox="0 0 640 292"
    role="img"
    aria-label="固定算力预算下的等算力损失曲线，呈 U 型分布：左侧模型过小容量不足，右侧模型过大书没读够，谷底为训练最优配比"
  >
    <g class="grid-lines">
      <line
        v-for="tick in yAxisTicks"
        :key="`uy-${tick.label}`"
        :x1="X0"
        :x2="X1"
        :y1="tick.y"
        :y2="tick.y"
        class="grid-line"
      />
    </g>
    <line :x1="X0" :x2="X1" :y1="Y1" :y2="Y1" class="axis-line" />
    <line :x1="X0" :x2="X0" :y1="Y0" :y2="Y1" class="axis-line" />
    <line :x1="optDot.x" :x2="optDot.x" :y1="Y0" :y2="Y1" class="opt-line" />
    <path :d="isoCurvePath" class="curve-u" />
    <g v-if="gopherRefDot">
      <circle :cx="gopherRefDot.x" :cy="gopherRefDot.y" r="4.5" class="dot-ref" />
      <text
        :x="gopherRefDot.x"
        :y="gopherRefDot.y - 12"
        text-anchor="middle"
        class="ref-label"
      >
        Gopher 档位 (280B)
      </text>
    </g>
    <circle :cx="optDot.x" :cy="optDot.y" r="4.5" class="dot-opt" />
    <text :x="optDot.x" :y="Y0 - 10" text-anchor="middle" class="opt-label">
      训练最优谷底（{{ formatCount(optimalN) }}）
    </text>
    <text :x="X0 + 16" :y="Y1 - 14" text-anchor="start" class="zone-label">
      ← 模型太小（装不下）
    </text>
    <text :x="X1 - 16" :y="Y1 - 14" text-anchor="end" class="zone-label">
      模型太大（没训满） →
    </text>
    <line
      :x1="curDot.x"
      :x2="curDot.x"
      :y1="curDot.y"
      :y2="Y1"
      class="drop-line-accent"
    />
    <circle :cx="curDot.x" :cy="curDot.y" r="6" class="dot-active" />
    <g class="axis-labels" font-size="11">
      <text
        v-for="tick in xAxisTicks"
        :key="`ux-${tick.offset}`"
        :x="tick.x"
        :y="Y1 + 20"
        text-anchor="middle"
      >
        {{ tick.label }}
      </text>
      <text
        v-for="tick in yAxisTicks"
        :key="`uyl-${tick.label}`"
        :x="X0 - 10"
        :y="tick.y + 4"
        text-anchor="end"
      >
        {{ tick.label }}
      </text>
      <text :x="(X0 + X1) / 2" :y="Y1 + 38" text-anchor="middle" class="axis-title">
        模型参数量 N（对数刻度，总预算 C = 6ND 保持不变）
      </text>
      <text
        x="18"
        :y="(Y0 + Y1) / 2"
        text-anchor="middle"
        class="axis-title"
        :transform="`rotate(-90 18 ${(Y0 + Y1) / 2})`"
      >
        预测损失 L（越低越好）
      </text>
    </g>
  </svg>
  <div class="sim-controls">
    <div class="control-row">
      <span class="control-label">总算力预算：</span>
      <div class="sim-presets" role="group" aria-label="选择总算力预算">
        <button
          v-for="preset in budgetPresets"
          :key="preset.id"
          type="button"
          class="preset-btn"
          :class="{ active: selectedBudgetId === preset.id }"
          @click="selectedBudgetId = preset.id"
        >
          {{ preset.label }}（{{ preset.flopsLabel }}）
        </button>
      </div>
    </div>
    <div class="control-row">
      <span class="control-label">典型分配思路：</span>
      <div class="sim-presets" role="group" aria-label="选择分配思路">
        <button
          v-for="item in strategyPresets"
          :key="item.label"
          type="button"
          class="preset-btn"
          :class="{ active: Math.abs(ratioLog2 - item.log2) < 0.12 }"
          @click="ratioLog2 = item.log2"
        >
          {{ item.label }}
        </button>
      </div>
    </div>
    <label class="slider-item">
      <span class="slider-head">
        <span>预算倾向：更小模型多读数据 ⟷ 更大模型少读数据</span>
        <span class="slider-val">{{ regimeLabel }}</span>
      </span>
      <input
        v-model.number="ratioLog2"
        type="range"
        min="-3"
        max="3"
        step="0.02"
        aria-label="在固定算力预算下调整模型参数量与训练数据量的配比"
      />
    </label>
    <div class="sim-metrics">
      <div class="metric-cell">
        <div class="metric-label">模型参数量 N</div>
        <div class="metric-value">{{ formatCount(selectedN) }}</div>
      </div>
      <div class="metric-cell">
        <div class="metric-label">训练数据量 D</div>
        <div class="metric-value">{{ formatCount(selectedD) }}</div>
      </div>
      <div class="metric-cell">
        <div class="metric-label">每参数配比 D / N</div>
        <div class="metric-value">
          {{ tokensPerParam >= 100 ? Math.round(tokensPerParam) : tokensPerParam.toFixed(1) }}
          token
        </div>
      </div>
      <div class="metric-cell">
        <div class="metric-label">预测损失 L</div>
        <div class="metric-value metric-accent">
          {{ selectedLoss.toFixed(3) }}
          <span class="metric-sub">
            {{ lossDelta < 0.0005 ? '（谷底）' : `（+${lossDelta.toFixed(3)}）` }}
          </span>
        </div>
      </div>
    </div>
  </div>
  <figcaption class="chart-caption">
    图 2：基于 Chinchilla 参数化损失曲线与 <a href="https://arxiv.org/abs/2404.10102" target="_blank" rel="noreferrer">Epoch AI（2024）的复现拟合参数</a>绘制。预算一分未增，仅把重心从右侧欠训练区拨回谷底，损失就会明显下降。
  </figcaption>
</figure>

## 为什么后来的开源小模型，全都“打破”了黄金比例

按 Chinchilla 给出的 1:20 黄金比例算，一个 80 亿参数（8B）的模型，喂够 1600 亿（160B）token 就该停手了。再往里灌数据，按“单次训练最省钱”的算法已经很不划算。

可翻开 2024 年 Meta 发布的 [Llama 3 技术报告](https://arxiv.org/abs/2407.21783)，你会看到一个夸张得多的数字：8B 模型一口气吃下了 **15 万亿（15T）** token——超过 Chinchilla 建议比例将近 **100 倍**，平均每个参数反复嚼了近 1900 个 token。报告还专门写明，一直训到 15T，8B 模型的表现依然在按对数线性稳步往上涨。

是 DeepMind 算错了吗？没有。是大家算的**不再是同一本账**。

训练一个模型像拍一部电影，不管投入多贵，这笔钱只花**一次**。可模型上线之后，每天要替成千上万用户回答问题——这个对外服务的阶段叫**推理（Inference）**。每吐出一个字，显卡都要把整个模型的全部权重完整搬进计算单元跑一遍（只需前向计算，不用反向改权重，每个 token 约消耗 $2N$ 次运算）。

把训练和上线服务写进同一本全生命周期账本，真实总开销其实是两笔钱之和：

$$
C_{\text{total}} \approx 6 N D_{\text{train}} + 2 N D_{\text{inf}}
$$

盯着这个式子看两秒，答案就自己浮出来了。

如果模型只拿来发论文、跑完榜单就锁进硬盘，后面几乎没人调用（$D_{\text{inf}} \approx 0$），你当然只用盯着前一项，乖乖按 1:20 的 Chinchilla 比例训出最低训练成本。

可一旦模型开源给全世界，或者放到日活千万的线上产品里，它往后吐出来的总 token 数 $D_{\text{inf}}$ 动辄几十万亿甚至上百万亿，第二项的电费和显卡租金会把训练费甩出几条街。这时候，模型体积 $N$ 哪怕小一倍，往后每一天、每一次问答的显存占用、响应速度和推理账单都会直接减半。

2024 年 Sardana 等人在[《Beyond Chinchilla-Optimal》](https://arxiv.org/abs/2401.00448)里把这笔预期推理量正式放进了缩放公式。结论非常务实：只要预期调用量足够大，前期宁可多烧几倍训练电费，把一个更小的模型**超量训练（Over-training）**到原本大模型才能达到的水平，上线没几个月，省下来的显卡推理账单就能连本带利把训练费赚回来。

换句话说，上一节图 2 的 U 型碗里，开源团队是**故意把圆点往左边多推了一大截**——训练时稍微多花点钱，换上线后长年累月的轻快与便宜。

所谓的“最优配比”，从来不是刻在石头上的宇宙常数。它取决于你是在为一次实验省钱，还是在为未来三年的服务器账单省钱。

## 考前背书之外，另一条路叫考场上打草稿

前面兜了一大圈，说的全都是模型**出厂前**的事：书读多少、脑子做多大、训练和推理怎么权衡。

可到了 2024 年下半年，行业忽然又多出了一条全新的缩放轴——把算力花在模型**回答问题的那一刻**，也就是**推理时计算（Test-Time Compute）**。

这件事其实特别符合人类日常的解题直觉。

去考数学竞赛，成绩并不只取决于你考前背了多少书。碰到“番茄炒蛋先放蛋还是先放番茄”，靠直觉一秒脱口而出就行；碰上一道拐三个弯的数论证明题，谁张口就蒙大概率都得算错。这时候最管用的办法，是扯过一张草稿纸，多列两行方程、试走一条路发现不对赶紧擦掉重来、算出答案再代回去验算一遍。

早期的聊天模型没有草稿纸。不管问题简单还是难，它每吐出一个字消耗的计算量几乎完全一样，全凭预训练攒下的直觉一路往前冲。

自从 [OpenAI o1](https://openai.com/index/learning-to-reason-with-llms/) 与 [DeepSeek-R1](https://arxiv.org/abs/2501.12948) 这类推理模型普及之后，画风变了。遇上复杂问题，模型不再急着吐出最终答案，而是先在内部拉出一段长长的思考过程（思维链），自己拆解步骤、反复检验、发现走入死胡同就主动掉头。

2024 年 8 月，Charlie Snell 等人在[推理时扩展研究](https://arxiv.org/abs/2408.03314)中在 MATH 数学题库上做过一组很说明问题的对比：与其让模型一口气盲猜，不如让它把算力拿去做多步搜索、靠验证器筛选中间步骤，或者顺着上一轮的草稿做自我修正。结果在同等总计算量下，配上合适推理策略的小模型，在一大批中低至中等难度的数学题上，甚至反超了参数量大 **14 倍**的常规模型（不过作者也在[论文第 3.2 节与附录 C](https://arxiv.org/html/2408.03314v1#S3.SS2) 诚实注明，这取决于题目难度——极简单的题多想纯属浪费，彻底超出能力圈的难题想再久也解不开，而且提前判断题目难度的路由本身也有开销）。

到这里，Scaling Law 从最初的一条单行道，长成了三本互相接力的账：

<figure class="chart-frame">
  <svg
    class="chart-svg"
    viewBox="0 0 640 218"
    role="img"
    aria-label="Scaling Law 的三本账全景图：预训练账按 1:20 同步放大参数与数据，长期服务账通过超量训练压缩推理体积，考场思考账按题目难易动态分配推理时算力"
  >
    <defs>
      <marker
        id="sl-arrow-zh"
        viewBox="0 0 10 10"
        refX="8.5"
        refY="5"
        markerWidth="6"
        markerHeight="6"
        orient="auto"
      >
        <path
          d="M 1 1.5 L 8.5 5 L 1 8.5"
          fill="none"
          stroke="var(--vp-c-border)"
          stroke-width="1.6"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </marker>
    </defs>
    <g class="stage-card">
      <rect x="12" y="18" width="186" height="182" rx="4" />
      <text x="28" y="44" class="stage-tag">01 · 出厂前</text>
      <text x="28" y="68" class="stage-title">预训练账</text>
      <text x="28" y="92" class="stage-line">固定预算下求最低损失</text>
      <text x="28" y="114" class="stage-line">参数 N 与数据 D 同步放大</text>
      <text x="28" y="136" class="stage-line">约每 1 参数配 20 token</text>
      <text x="28" y="176" class="stage-foot">代表：Kaplan · Chinchilla</text>
    </g>
    <line x1="202" y1="109" x2="222" y2="109" class="stage-connector" marker-end="url(#sl-arrow-zh)" />
    <g class="stage-card">
      <rect x="227" y="18" width="186" height="182" rx="4" />
      <text x="243" y="44" class="stage-tag">02 · 上线后</text>
      <text x="243" y="68" class="stage-title">长期服务账</text>
      <text x="243" y="92" class="stage-line">调用量巨大，推理占大头</text>
      <text x="243" y="114" class="stage-line">故意超量喂数据压小 N</text>
      <text x="243" y="136" class="stage-line">用一次训练费换长期便宜</text>
      <text x="243" y="176" class="stage-foot">代表：Llama 3 8B (15T)</text>
    </g>
    <line x1="417" y1="109" x2="437" y2="109" class="stage-connector" marker-end="url(#sl-arrow-zh)" />
    <g class="stage-card stage-card-accent">
      <rect x="442" y="18" width="186" height="182" rx="4" />
      <text x="458" y="44" class="stage-tag stage-tag-accent">03 · 答题时</text>
      <text x="458" y="68" class="stage-title">考场思考账</text>
      <text x="458" y="92" class="stage-line">权重固定，按难题临时加码</text>
      <text x="458" y="114" class="stage-line">展开思维链、验算与纠错</text>
      <text x="458" y="136" class="stage-line">简单题快答，难题多想</text>
      <text x="458" y="176" class="stage-foot">代表：o1 · DeepSeek-R1</text>
    </g>
  </svg>
  <figcaption class="chart-caption">
    图 3：三笔算力账的成本结构各不相同——预训练是一次性固定资产，超量训练摊薄长期服务成本，推理时计算则是按题目难易现付的浮动开支。
  </figcaption>
</figure>

把三张卡摆在一起，很多看似打架的新闻就都对上号了。预训练把常识和直觉一次性沉淀进权重，摊平到往后每一次请求；推理时计算按题目难易临时加码，不必为了百分之五的硬骨头，把每天应付百分之九十五简单闲聊的基础模型撑成巨无霸。

## 大家争论“Scaling Law 撞墙了”，到底撞的是哪堵墙

说到这里，就可以回过头拆解这两年最常见的一场口水仗：Scaling Law 到底撞墙没有？

先厘清一个经常让人产生错觉的现象：**为什么底层的损失曲线那么顺滑，我们实际用起模型来却常常觉得它“要么突然开窍，要么动不动翻车”？**

答案藏在“平均分”和“连环题”的差别里。

预训练损失 $L$ 衡量的是亿万个 token 上的平均猜词准度。可现实里写一段能跑通的代码、做一道五位数乘法，或者让 Coding Agent 连续调用十几次工具排查线上故障，考官给的是极其严苛的“全对才给分”——**只要中间任何一步掉链子，整件事就宣告失败**。

按一下计算器就知道这有多残酷。假设模型每一步不犯错的概率从 80% 慢慢涨到 95%，再涨到 99%，底下明明只是平缓的爬坡；可放到一个要求连续 10 步全对的任务里，最终成功率是指数级连乘的：

- 单步 80% 准确：连续 10 步全对的概率是 $0.8^{10} \approx \mathbf{10.7\%}$（几乎没法用）；
- 单步 95% 准确：连续 10 步全对的概率是 $0.95^{10} \approx \mathbf{59.9\%}$（刚刚跨过及格线）；
- 单步 99% 准确：连续 10 步全对的概率跳到 $0.99^{10} \approx \mathbf{90.4\%}$（突然变得顺手）。

斯坦福学者 Rylan Schaeffer 等人在[《Are Emergent Abilities of Large Language Models a Mirage?》](https://arxiv.org/abs/2304.15004)里也验证过类似机制：许多看上去像凭空跃迁出来的“涌现台阶”，很大程度上是把连续进步放进严苛的非线性及格线之后折出来的视觉陡崖。反过来，这同样能解释为什么今天模型的预训练损失已经压得很低，放到几十轮工具调用的真实编程里，多出那两三个百分点的单步失误率依然足以让整个任务频频翻车。

拆完这个错觉，再看“撞墙”之争。人们嘴里的“撞墙”，其实把三件完全不同的事搅在了一起：

- **第一堵墙：数学规律本身失效了吗？**
  经验拟合终究有外推边界，[Kaplan 等人在论文附录 A.3](https://arxiv.org/html/2001.08361v1#A3) 里早就提醒过这一点。一旦换了网络结构、训练配方，或者换了数据分布，旧曲线的斜率就得重新量。不过只要还在稳定供给干净的新数据，损失随算力按幂律下降的趋势本身，并没有哪一天突然断掉。
- **第二堵墙：干净的“书”还够不够读？（数据墙）**
  幂律胃口极大，每前进一步就要把训练数据翻上几倍。可全人类在公开互联网上写出来的高质量文本总数是有限的。研究机构 Epoch AI 在[《Will we run out of data?》](https://arxiv.org/abs/2211.04325)里估算，公开网络上经质量与去重调整后的有效人类文本存量大概在三百万亿（300T）token 量级，按当时的扩张趋势，前沿预训练很可能在 2026 至 2032 年之间摸到天花板。把旧书反反复复重读十遍，边际收益很快会掉下来。这也是为什么各家实验室都在往合成数据、视频与音频等多模态素材，以及靠强化学习在可验证环境里自己试错产数据上找新燃料。
- **第三堵墙：账单还付不付得起？（算力与收益墙）**
  回头再看图 1 右边那张双对数坐标纸。曲线哪怕依旧笔直向下，横轴每向右挪动同样一小格，耗掉的芯片、电力与现金都得乘上 10 倍。当单次训练的筹码从数百万美元一路滚到数亿乃至数十亿美元，电力供应、数据中心建设周期和商业回报，往往会比数学公式更早亮起红灯。

所以以后再听见有人斩钉截铁地说“Scaling Law 撞墙了”，或者反过来宣称“只要继续堆卡就能通往终点”，不妨顺手把这句话拆成三个具体问题：

是预训练损失不再顺着幂律往下降了？是损失降了，却在多步真实任务和有限语料里卡住了？还是曲线明明还在降，只是再往右迈一格的账单，已经贵得没人愿意买单了？

Scaling Law 从来没有许诺过免费的奇迹。它只是提前替人算清了每一分进步的标价——至于下一次十倍投入还划不划算，得由掏钱的人自己决定。

<style scoped>
.chart-frame,
.sim-frame {
  margin: 2rem 0 2.25rem;
  padding: clamp(1rem, 3vw, 1.5rem);
  background-color: var(--vp-c-bg-alt);
  border: 1px solid var(--vp-c-divider);
  border-radius: var(--boundless-radius);
}

.chart-svg {
  display: block;
  width: 100%;
  height: auto;
  color: var(--vp-c-text-1);
  font-family: var(--vp-font-family-base);
}

.panel-title {
  fill: var(--vp-c-text-1);
  font-size: 13px;
  font-weight: 600;
}

.grid-line {
  stroke: var(--vp-c-divider);
  stroke-width: 1;
}

.axis-line {
  stroke: var(--vp-c-border);
  stroke-width: 1.2;
}

.curve-accent {
  fill: none;
  stroke: var(--vp-c-brand-1);
  stroke-width: 2.5;
  stroke-linecap: round;
}

.curve-dashed {
  fill: none;
  stroke: var(--vp-c-brand-1);
  stroke-width: 2;
  stroke-dasharray: 5 4;
  opacity: 0.72;
}

.curve-u {
  fill: none;
  stroke: var(--vp-c-text-2);
  stroke-width: 2.4;
  stroke-linecap: round;
}

.opt-line {
  stroke: var(--vp-c-border);
  stroke-width: 1.1;
  stroke-dasharray: 4 4;
}

.drop-line-accent {
  stroke: var(--vp-c-brand-1);
  stroke-width: 1.2;
  stroke-dasharray: 3 3;
  opacity: 0.7;
}

.dot-solid {
  fill: var(--vp-c-brand-1);
  stroke: var(--vp-c-bg-alt);
  stroke-width: 1.5;
}

.dot-hollow {
  fill: var(--vp-c-bg-elv);
  stroke: var(--vp-c-brand-1);
  stroke-width: 2.2;
}

.dot-opt {
  fill: var(--vp-c-bg-elv);
  stroke: var(--vp-c-text-1);
  stroke-width: 2;
}

.dot-ref {
  fill: var(--vp-c-bg-elv);
  stroke: var(--vp-c-text-3);
  stroke-width: 1.8;
}

.dot-active {
  fill: var(--vp-c-brand-1);
  stroke: var(--vp-c-bg-alt);
  stroke-width: 2.2;
}

.annot-main {
  fill: var(--vp-c-text-2);
  font-size: 11px;
  font-weight: 500;
}

.annot-sub {
  fill: var(--vp-c-text-3);
  font-size: 11px;
}

.annot-accent {
  fill: var(--vp-c-brand-1);
  font-size: 11px;
  font-weight: 600;
}

.opt-label {
  fill: var(--vp-c-text-1);
  font-size: 11.5px;
  font-weight: 600;
}

.ref-label {
  fill: var(--vp-c-text-3);
  font-size: 11px;
}

.zone-label {
  fill: var(--vp-c-text-3);
  font-size: 11px;
}

.axis-labels text {
  fill: var(--vp-c-text-3);
  font-family: var(--vp-font-family-mono);
}

.axis-labels .axis-title {
  fill: var(--vp-c-text-2);
  font-family: var(--vp-font-family-base);
  font-size: 11.5px;
}

.sim-controls {
  margin-top: 1.1rem;
  padding-top: 1rem;
  border-top: 1px solid var(--vp-c-divider);
}

.control-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem 0.65rem;
  margin-bottom: 0.75rem;
}

.control-label {
  color: var(--vp-c-text-3);
  font-size: 0.8rem;
}

.sim-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.preset-btn {
  padding: 0.26rem 0.68rem;
  border: 1px solid var(--vp-c-border);
  border-radius: var(--boundless-radius);
  background: var(--vp-c-bg-elv);
  color: var(--vp-c-text-2);
  font-size: 0.8rem;
  line-height: 1.4;
  cursor: pointer;
  transition:
    border-color 160ms ease,
    color 160ms ease,
    background-color 160ms ease;
}

.preset-btn:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.preset-btn.active {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
  font-weight: 600;
}

.slider-item {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  margin-top: 0.35rem;
}

.slider-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: baseline;
  gap: 0.3rem 0.75rem;
  color: var(--vp-c-text-2);
  font-size: 0.84rem;
}

.slider-val {
  color: var(--vp-c-brand-1);
  font-size: 0.84rem;
  font-weight: 600;
}

.slider-item input[type='range'] {
  width: 100%;
  accent-color: var(--vp-c-brand-1);
  cursor: pointer;
}

.sim-metrics {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(135px, 1fr));
  gap: 0.85rem 1.15rem;
  margin-top: 1.05rem;
  padding-top: 0.95rem;
  border-top: 1px solid var(--vp-c-divider);
}

.metric-label {
  color: var(--vp-c-text-3);
  font-size: 0.76rem;
  line-height: 1.4;
}

.metric-value {
  margin-top: 0.2rem;
  color: var(--vp-c-text-1);
  font-family: var(--vp-font-family-mono);
  font-size: 0.96rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.metric-accent {
  color: var(--vp-c-brand-1);
}

.metric-sub {
  font-family: var(--vp-font-family-base);
  font-size: 0.78rem;
  font-weight: 500;
}

.stage-card rect {
  fill: var(--vp-c-bg-elv);
  stroke: var(--vp-c-border);
  stroke-width: 1.1;
}

.stage-card-accent rect {
  stroke: var(--vp-c-brand-1);
  stroke-width: 1.4;
}

.stage-tag {
  fill: var(--vp-c-text-3);
  font-family: var(--vp-font-family-mono);
  font-size: 11px;
  font-weight: 600;
}

.stage-tag-accent {
  fill: var(--vp-c-brand-1);
}

.stage-title {
  fill: var(--vp-c-text-1);
  font-family: var(--boundless-serif);
  font-size: 16px;
  font-weight: 700;
}

.stage-line {
  fill: var(--vp-c-text-2);
  font-size: 12px;
}

.stage-foot {
  fill: var(--vp-c-text-3);
  font-family: var(--vp-font-family-mono);
  font-size: 10.5px;
}

.stage-connector {
  stroke: var(--vp-c-border);
  stroke-width: 1.5;
}

.chart-caption {
  margin-top: 1rem;
  padding-top: 0.75rem;
  border-top: 1px solid var(--vp-c-divider);
  color: var(--vp-c-text-3);
  font-size: 0.82rem;
  line-height: 1.6;
  text-align: center;
}

@media (prefers-reduced-motion: reduce) {
  .preset-btn {
    transition: none;
  }
}
</style>
