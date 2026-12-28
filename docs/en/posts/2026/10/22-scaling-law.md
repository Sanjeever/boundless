---
title: On Scaling Laws
date: 2026-10-22
tags:
  - AI
  - Large Language Models
description: Starting from why AI labs bet hundreds of millions on an untrained model, a plain-language guide to scaling laws, compute budgets, inference economics, and the wall debate.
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
    label: 'Small Pilot',
    flopsLabel: '10²² FLOPs',
    flops: 1e22,
  },
  {
    id: 'chinchilla',
    label: 'Chinchilla-Scale',
    flopsLabel: '5.88 × 10²³ FLOPs',
    flops: 5.88e23,
  },
  {
    id: 'frontier',
    label: 'Frontier-Scale',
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
  { label: 'Smaller & Over-trained', log2: -2.2 },
  { label: 'Training Optimum', log2: 0 },
  { label: 'Oversized & Starved', log2: 1.94 },
]

const regimeLabel = computed(() => {
  if (ratioLog2.value < -0.6) return 'Smaller model · Over-trained'
  if (ratioLog2.value > 0.6) return 'Larger model · Under-trained'
  return 'Near compute-optimal'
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
  return LOG_X0 + (Math.log10(x) / 4) * C1_W
}

function logPy(y: number): number {
  const minLog = -0.7
  const maxLog = 0.08
  return C1_Y1 - ((Math.log10(y) - minLog) / (maxLog - minLog)) * C1_H
}

function buildLinearPowerPath(): string {
  const pts: string[] = []
  const steps = 160
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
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

# On Scaling Laws

<!-- DESC SEP -->

Starting from why AI labs bet hundreds of millions on an untrained model, a plain-language guide to scaling laws, compute budgets, inference economics, and the wall debate.

<!-- DESC SEP -->

Every few months, another headline drops: an AI lab has signed a hundred-million-dollar compute contract, wired up tens of thousands of GPUs, and kicked off a training run that will burn power nonstop for months.

Step back for a second and that sounds crazy. With normal software, you ship a small version, see what breaks, and adjust. Training a frontier [large language model](https://en.wikipedia.org/wiki/Large_language_model) is closer to pouring concrete for a massive dam. Once the pour starts, you rarely get to redesign the blueprint halfway through, and the bill arrives whether the dam holds water or not.

Why are labs willing to stake that much money on a model that does not exist yet?

The answer is a remarkably clean empirical pattern called **scaling laws**. In plain terms, scaling laws let a team spend a tiny fraction of its budget training a handful of miniature models, plot how well they score, and draw a straight line out to the right to forecast where a run a hundred or ten thousand times larger will land.

To make sense of that line, it helps to first look at the test these models are actually graded on.

## What the model is actually being graded on

During pretraining, a language model practices one deceptively simple game: **predict the next word**.

More precisely, text is sliced into small pieces called [tokens](https://platform.openai.com/tokenizer)—roughly three-quarters of an English word, or a character or two in Chinese. The model reads everything so far and guesses what token comes next.

The grader does not merely mark each guess right or wrong. It checks **how confident the model was in the actual answer**.

Take the phrase `"To be, or not to ___"`. If the model assigns 95% probability to `"be"`, it is barely surprised when the answer appears and pays almost no penalty. If it spreads its bets over `"eat"` and `"run"` and leaves only 1% for `"be"`, it gets blindsided and pays a steep penalty.

That measure of surprise is called [cross-entropy loss](https://en.wikipedia.org/wiki/Cross-entropy), written as $L$. **Lower is better.** To keep its surprise low across trillions of tokens of books, essays, and source code, the model ends up having to absorb grammar, facts, reasoning patterns, and programming conventions along the way.

One detail matters right away: can loss $L$ ever reach zero?

**No.** Even a superhuman reader who has memorized every book ever written cannot know with 100% certainty what finishes `"For dinner tonight, I feel like having ___"`—it could be pasta, ramen, or tacos. Natural language carries built-in unpredictability (its [entropy](<https://en.wikipedia.org/wiki/Entropy_(information_theory)>)), which sets an irreducible floor $L_\infty$. Training can only chip away at the gap above that floor.

With the ruler clear, there are three ingredients on the table:

- **Parameters $N$**: the tunable numbers inside the neural network. Roughly speaking, think of this as the model's **brain capacity**, or the number of pages in a notebook available to store patterns.
- **Data $D$**: the total number of tokens the model reads during training—how many pages of text it studies.
- **Compute $C$**: total arithmetic performed during training, measured in floating-point operations ([FLOPs](https://en.wikipedia.org/wiki/Floating_point_operations_per_second)). In real life, this translates directly into GPU hours and electricity bills.

Scaling laws ask a direct question: as you turn up $N$, $D$, and $C$, what curve does the loss $L$ trace?

## Change the graph paper, and the curve turns into a line

In 2020, Jared Kaplan and colleagues at OpenAI published [_Scaling Laws for Neural Language Models_](https://arxiv.org/abs/2001.08361). They varied model size, dataset size, and compute across several orders of magnitude and watched $L$.

The result looked far cleaner than anyone expected from messy deep-learning experiments. As long as the architecture was sensible and none of the three ingredients starved the others, loss fell along a smooth [power law](https://en.wikipedia.org/wiki/Power_law):

$$
L(x) \approx L_\infty + A x^{-\alpha}
$$

Stripped of symbols, the rule says one thing: **every time you multiply scale by a fixed factor, the remaining gap above the floor $L_\infty$ shrinks by a fixed percentage.**

How large a percentage depends on the exponent $\alpha$, and the exponents Kaplan et al. measured were small ($\alpha_N \approx 0.076$ for parameters alone, $\alpha_D \approx 0.095$ for data alone, and roughly $0.05$ for total compute). Plug in $\alpha = 0.076$: multiplying scale by **10×** multiplies the remaining gap by $10^{-0.076} \approx 0.84$, trimming off about 16%.

Plot that exact same curve on two kinds of graph paper, and you get two completely different impressions:

<figure class="chart-frame">
  <svg
    class="chart-svg"
    viewBox="0 0 640 252"
    role="img"
    aria-label="Side-by-side view of the same power-law curve: on linear axes it drops sharply then looks nearly flat; on log-log axes it becomes a straight diagonal line that extrapolates from small pilot runs to large models"
  >
    <text x="175" y="20" text-anchor="middle" class="panel-title">
      Linear Axes (Looks Flat Fast)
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
      Last 90% of spend looks flat
    </text>
    <g class="axis-labels" font-size="10.5">
      <text :x="linPx(0)" :y="C1_Y1 + 17" text-anchor="middle">0</text>
      <text :x="linPx(500)" :y="C1_Y1 + 17" text-anchor="middle">500×</text>
      <text :x="linPx(1000)" :y="C1_Y1 + 17" text-anchor="middle">1000×</text>
      <text :x="LIN_X0 - 8" :y="linPy(0) + 4" text-anchor="end">0</text>
      <text :x="LIN_X0 - 8" :y="linPy(0.5) + 4" text-anchor="end">0.5</text>
      <text :x="LIN_X0 - 8" :y="linPy(1.0) + 4" text-anchor="end">1.0</text>
      <text :x="(LIN_X0 + LIN_X1) / 2" :y="C1_Y1 + 35" text-anchor="middle" class="axis-title">
        Scale multiplier (linear steps)
      </text>
      <text
        x="16"
        :y="(C1_Y0 + C1_Y1) / 2"
        text-anchor="middle"
        class="axis-title"
        :transform="`rotate(-90 16 ${(C1_Y0 + C1_Y1) / 2})`"
      >
        Reducible error
      </text>
    </g>
    <text x="495" y="20" text-anchor="middle" class="panel-title">
      Log-Log Axes (Same Curve Is a Line)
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
    <text x="442" y="68" text-anchor="start" class="annot-main">
      Cheap pilot runs
    </text>
    <text x="568" y="196" text-anchor="end" class="annot-accent">
      Extrapolated large-model target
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
        Scale multiplier (×10 per tick)
      </text>
    </g>
  </svg>
  <figcaption class="chart-caption">
    Figure 1: An illustrative power law y = x⁻⁰·¹⁵. On ordinary axes it looks nearly exhausted early on; on log-log paper the exact same curve turns into a straight line spanning orders of magnitude.
  </figcaption>
</figure>

On ordinary linear axes, the curve plunges at the start and quickly flattens into what looks like a dead end. Switch both axes to a [log-log scale](https://en.wikipedia.org/wiki/Log%E2%80%93log_plot) (where each tick multiplies by 10), and that bend snaps straight.

That straight line hands you good news and bad news in the same breath.

The good news is **predictability**. Before buying a giant cluster, a team can spend tens of thousands of dollars fitting the solid dots on the left, lay a ruler along them, and get a surprisingly tight forecast for a run a thousand times bigger.

The bad news sits quietly on the horizontal axis. Each equal step to the right multiplies the bill by **ten**. Moving from 1 million to 10 million costs 9 million more; moving from 1 billion to 10 billion advances the exact same half-inch on paper while requiring whole data centers and power substations.

## Splitting a fixed budget: bigger brain or more books?

Knowing that more scale helps immediately raises a practical budgeting question. Your total compute $C$ is capped. Should you spend it on a larger model ($N$) or on feeding it more training tokens ($D$)?

For a standard dense [Transformer](<https://en.wikipedia.org/wiki/Transformer_(deep_learning_architecture)>), total training compute follows a crisp [rule of thumb](https://arxiv.org/html/2203.15556v1#S3.SS3):

$$
C \approx 6 N D
$$

That factor of `6` has a straightforward origin. For every single token a model reads, each parameter participates in roughly **2** floating-point operations on the forward pass (one multiply, one add to predict the next token) and about **4** operations on the backward pass (computing gradients to update the weights). Two plus four gives **6** operations per parameter per token.

So a fixed compute budget behaves like a rectangle with a locked area: one side is brain size $N$, the other is reading volume $D$.

**Double one side, and you must cut the other in half.** Build a model twice as large on the same budget, and you can only afford to show it half as many books.

Kaplan et al.'s 2020 formulas tilted heavily toward bigger brains: increase compute by 10×, they advised, and you should grow parameters by roughly 5.5× ($N \propto C^{0.73}$) while growing tokens by less than 2× ($D \propto C^{0.27}$). For two years the industry followed that compass. Parameter counts shot up—GPT-3 at 175B, DeepMind's Gopher at 280B, Microsoft and NVIDIA's MT-NLG at 530B—while all of them stayed clustered around roughly 300 billion training tokens.

Then in 2022, DeepMind's [Chinchilla study](https://arxiv.org/abs/2203.15556) trained more than **400 models** spanning 70 million to 16 billion parameters and 5 billion to 500 billion tokens, and checked the math again.

They found a subtle experimental snag in the earlier work ([Section 2](https://arxiv.org/html/2203.15556v1#S2)). Kaplan's runs had evaluated models along a fixed-length learning-rate schedule, taking intermediate snapshots before the learning rate had properly decayed. It was a bit like judging a marathoner's pace using a 100-meter sprint schedule, which understated how much smaller models kept improving when fed more data. Once every training budget got its own properly matched cosine learning-rate schedule, the balance shifted completely.

Chinchilla's verdict was clean: **as compute grows, parameters $N$ and training tokens $D$ should scale in roughly equal 1:1 proportion**—working out to around **20 training tokens per parameter**.

To put the new recipe to the test, DeepMind took roughly the same compute budget spent on its 280B Gopher model, shrank the model to one-quarter the size, and gave it more than four times as many tokens ([Section 1](https://arxiv.org/html/2203.15556v1#S1)):

| Model      | Parameters $N$ | Training Tokens $D$ | Tokens / Param ($D/N$) | MMLU Accuracy |
| ---------- | -------------: | ------------------: | ---------------------: | ------------: |
| Gopher     |           280B |                300B |                   ~1.1 |         60.0% |
| Chinchilla |            70B |                1.4T |                   20.0 |         67.5% |

At a quarter of the size, Chinchilla beat Gopher by 7.5 percentage points on MMLU and pulled ahead across most benchmarks. Those early giants were severely **under-trained**—like spending the whole construction budget on a library big enough for a hundred thousand books and only having enough cash left to buy two thousand.

Drag the slider below to slide a fixed compute budget between "smaller model with more data" and "larger model with less data," and watch the predicted loss roll along a U-shaped bowl:

<figure class="sim-frame">
  <svg
    class="chart-svg"
    viewBox="0 0 640 292"
    role="img"
    aria-label="IsoFLOP U-shaped loss curve under a fixed compute budget: too few parameters hit a capacity limit on the left, too many parameters starve for data on the right, and the valley marks compute-optimal training"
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
        Gopher-like (280B)
      </text>
    </g>
    <circle :cx="optDot.x" :cy="optDot.y" r="4.5" class="dot-opt" />
    <text :x="optDot.x" :y="Y0 - 10" text-anchor="middle" class="opt-label">
      Training Optimum ({{ formatCount(optimalN) }})
    </text>
    <text :x="X0 + 16" :y="Y1 - 14" text-anchor="start" class="zone-label">
      ← Too small (capacity limit)
    </text>
    <text :x="X1 - 16" :y="Y1 - 14" text-anchor="end" class="zone-label">
      Too large (under-trained) →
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
        Model parameters N (log scale, fixed budget C = 6ND)
      </text>
      <text
        x="18"
        :y="(Y0 + Y1) / 2"
        text-anchor="middle"
        class="axis-title"
        :transform="`rotate(-90 18 ${(Y0 + Y1) / 2})`"
      >
        Predicted loss L (lower is better)
      </text>
    </g>
  </svg>
  <div class="sim-controls">
    <div class="control-row">
      <span class="control-label">Compute budget:</span>
      <div class="sim-presets" role="group" aria-label="Select compute budget">
        <button
          v-for="preset in budgetPresets"
          :key="preset.id"
          type="button"
          class="preset-btn"
          :class="{ active: selectedBudgetId === preset.id }"
          @click="selectedBudgetId = preset.id"
        >
          {{ preset.label }} ({{ preset.flopsLabel }})
        </button>
      </div>
    </div>
    <div class="control-row">
      <span class="control-label">Allocation style:</span>
      <div class="sim-presets" role="group" aria-label="Select allocation style">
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
        <span>Split: smaller model, more data ⟷ larger model, less data</span>
        <span class="slider-val">{{ regimeLabel }}</span>
      </span>
      <input
        v-model.number="ratioLog2"
        type="range"
        min="-3"
        max="3"
        step="0.02"
        aria-label="Adjust parameter versus token allocation under a fixed compute budget"
      />
    </label>
    <div class="sim-metrics">
      <div class="metric-cell">
        <div class="metric-label">Parameters N</div>
        <div class="metric-value">{{ formatCount(selectedN) }}</div>
      </div>
      <div class="metric-cell">
        <div class="metric-label">Training tokens D</div>
        <div class="metric-value">{{ formatCount(selectedD) }}</div>
      </div>
      <div class="metric-cell">
        <div class="metric-label">Tokens / param (D / N)</div>
        <div class="metric-value">
          {{ tokensPerParam >= 100 ? Math.round(tokensPerParam) : tokensPerParam.toFixed(1) }}
        </div>
      </div>
      <div class="metric-cell">
        <div class="metric-label">Predicted loss L</div>
        <div class="metric-value metric-accent">
          {{ selectedLoss.toFixed(3) }}
          <span class="metric-sub">
            {{ lossDelta < 0.0005 ? '(min)' : `(+${lossDelta.toFixed(3)})` }}
          </span>
        </div>
      </div>
    </div>
  </div>
  <figcaption class="chart-caption">
    Figure 2: Plotted from the Chinchilla parametric loss curve using the <a href="https://arxiv.org/abs/2404.10102" target="_blank" rel="noreferrer">Epoch AI (2024) replication fit</a>. Without spending a single extra FLOP, sliding from the under-trained right slope back into the valley noticeably lowers loss.
  </figcaption>
</figure>

## Why modern small models gladly break the 1:20 rule

By Chinchilla's 20-tokens-per-parameter rule, an 8-billion-parameter (8B) model should stop after roughly 160 billion tokens. Keeping it training much longer is wasteful if all you care about is minimizing the training bill.

Yet when Meta released [Llama 3](https://arxiv.org/abs/2407.21783) in 2024, its 8B model had been trained on **15 trillion (15T)** tokens—nearly **100×** past Chinchilla's recipe, or close to 1,900 tokens per parameter. The report even noted that at 15T tokens, the 8B model was still improving log-linearly.

Did DeepMind get the math wrong? No. The industry switched to a different ledger.

Training a model is like shooting a movie: expensive, yes, but you only pay for it **once**. Serving that model to users day after day is **inference**. Every single token generated requires sweeping the model's weights through the GPU once (forward pass only, roughly $2N$ FLOPs per token).

Put both bills on the same lifetime balance sheet:

$$
C_{\text{total}} \approx 6 N D_{\text{train}} + 2 N D_{\text{inf}}
$$

Stare at that sum for two seconds and the trade-off becomes obvious.

If a model only exists to publish a paper and sit on a shelf ($D_{\text{inf}} \approx 0$), only the first term matters, and Chinchilla's 1:20 split wins.

Once a model is released as open weights or deployed behind a product with millions of users, lifetime generated tokens $D_{\text{inf}}$ can easily climb into the tens or hundreds of trillions, dwarfing the upfront training cost. At that point, cutting parameter count $N$ in half cuts memory footprint, latency, and daily GPU rental roughly in half for every single future request.

In 2024, Sardana et al. formalized this lifetime trade-off in [_Beyond Chinchilla-Optimal_](https://arxiv.org/abs/2401.00448). Once expected serving demand is high enough, it pays to **over-train** a smaller model—burning extra FLOPs up front to push it to the quality of a larger model—because cheaper serving soon pays back the extra training bill many times over.

In Figure 2's U-shaped bowl, open-weight teams deliberately shove the dot far up the left wall. They accept a slightly pricier training run in exchange for years of fast, affordable inference.

"Optimal" is never a universal constant carved in stone. It depends on whether you are minimizing the receipt for one training job or the lifetime bill of a live service.

## Beyond studying before the exam: scratch paper during it

Everything up to this point happens **before a model ships**—sizing the brain, piling up books, and balancing training against serving.

Starting in late 2024, a fresh scaling axis moved to center stage: spending more compute **at the moment of answering**, known as **test-time compute**.

The intuition is familiar to anyone who has ever taken a math exam.

Your score does not depend solely on how many textbooks you read the night before. Ask for the capital of France, and a one-second gut answer works fine. Hand someone a tricky three-step number-theory proof, and blurting out the first thing that comes to mind almost guarantees a mistake. What actually helps is pulling out scratch paper: writing down intermediate equations, noticing a dead end, crossing it out, trying another path, and checking the result at the end.

Earlier chat models had no scratch paper. They spent roughly the same compute per output token whether you asked for a pancake recipe or a formal proof, riding straight on pretraining intuition.

Reasoning models such as [OpenAI o1](https://openai.com/index/learning-to-reason-with-llms/) and [DeepSeek-R1](https://arxiv.org/abs/2501.12948) changed that pattern. Faced with a hard prompt, they generate an extended chain of thought before giving a final answer—breaking the task down, verifying intermediate claims, and backtracking when a step breaks.

In August 2024, Charlie Snell and colleagues studied this trade-off on the MATH benchmark in [_Scaling LLM Test-Time Compute Optimally_](https://arxiv.org/abs/2408.03314). Rather than blindly sampling once, they allocated inference compute to verifier-guided search and iterative self-revision. On a wide swath of easy-to-medium problems, a smaller model given smart test-time compute matched or outperformed a standard model **14×** its size at the same total FLOP budget. (As the authors note in [Section 3.2 and Appendix C](https://arxiv.org/html/2408.03314v1#S3.SS2), this depends heavily on prompt difficulty: easy questions waste extra thinking, truly out-of-reach problems stay unsolved no matter how long the model thinks, and estimating difficulty itself has a cost.)

Put all three pieces side by side, and scaling laws stop looking like one single formula—they become three linked budgets:

<figure class="chart-frame">
  <svg
    class="chart-svg"
    viewBox="0 0 640 218"
    role="img"
    aria-label="Three scaling budgets side by side: pretraining balances N and D around 1:20, serving economics over-trains smaller models to shrink N, and test-time compute dynamically allocates thinking to harder questions"
  >
    <defs>
      <marker
        id="sl-arrow-en"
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
      <text x="26" y="44" class="stage-tag">01 · BEFORE LAUNCH</text>
      <text x="26" y="68" class="stage-title">Pretraining</text>
      <text x="26" y="92" class="stage-line">Lowest loss per train FLOP</text>
      <text x="26" y="114" class="stage-line">Scale N and D together</text>
      <text x="26" y="136" class="stage-line">Roughly 20 tokens / param</text>
      <text x="26" y="176" class="stage-foot">Kaplan · Chinchilla</text>
    </g>
    <line x1="202" y1="109" x2="222" y2="109" class="stage-connector" marker-end="url(#sl-arrow-en)" />
    <g class="stage-card">
      <rect x="227" y="18" width="186" height="182" rx="4" />
      <text x="241" y="44" class="stage-tag">02 · IN PRODUCTION</text>
      <text x="241" y="68" class="stage-title">Serving Economics</text>
      <text x="241" y="92" class="stage-line">Inference dominates cost</text>
      <text x="241" y="114" class="stage-line">Over-train a smaller N</text>
      <text x="241" y="136" class="stage-line">Pay once, serve cheaply</text>
      <text x="241" y="176" class="stage-foot">Llama 3 8B (15T)</text>
    </g>
    <line x1="417" y1="109" x2="437" y2="109" class="stage-connector" marker-end="url(#sl-arrow-en)" />
    <g class="stage-card stage-card-accent">
      <rect x="442" y="18" width="186" height="182" rx="4" />
      <text x="456" y="44" class="stage-tag stage-tag-accent">03 · AT QUERY TIME</text>
      <text x="456" y="68" class="stage-title">Test-Time Compute</text>
      <text x="456" y="92" class="stage-line">Weights fixed, think on call</text>
      <text x="456" y="114" class="stage-line">Search, verify, backtrack</text>
      <text x="456" y="136" class="stage-line">Fast on easy, deep on hard</text>
      <text x="456" y="176" class="stage-foot">o1 · DeepSeek-R1</text>
    </g>
  </svg>
  <figcaption class="chart-caption">
    Figure 3: Three distinct cost structures—pretraining is a fixed upfront asset, over-training lowers recurring serving bills, and test-time compute is pay-as-you-go thinking for harder prompts.
  </figcaption>
</figure>

The economics fit together cleanly. Pretraining bakes world knowledge and intuition into weights once, amortized over every future query. Test-time compute adds effort on demand, so you do not have to inflate the base model for 95% routine queries just to survive the hardest 5%.

## When people argue "scaling has hit a wall," which wall?

With the machinery clear, we can untangle the loudest argument in AI: have scaling laws hit a wall?

First, clear up a common source of confusion: **if the underlying loss curve drops so smoothly, why do real models feel like they either suddenly wake up or abruptly fall apart?**

The gap lies between an **average score** and a **linked chain**.

Pretraining loss $L$ measures average next-token accuracy across billions of tokens. Real coding, five-digit arithmetic, or a twenty-step debugging session with a coding agent grades on an unforgiving pass/fail rule: **one slip anywhere in the chain breaks the whole result.**

Basic multiplication shows how steep that cliff is. Suppose per-step reliability creeps up steadily from 80% to 95% to 99%. Put that into a task requiring 10 consecutive correct steps, and the full-chain success rate compounds dramatically:

- 80% per step: $0.8^{10} \approx \mathbf{10.7\%}$ full-task success (barely usable)
- 95% per step: $0.95^{10} \approx \mathbf{59.9\%}$ (just crossing into useful)
- 99% per step: $0.99^{10} \approx \mathbf{90.4\%}$ (suddenly feels reliable)

In [_Are Emergent Abilities of Large Language Models a Mirage?_](https://arxiv.org/abs/2304.15004), Rylan Schaeffer et al. showed that many sudden-looking "emergent" jumps come largely from measuring smooth underlying progress through harsh, all-or-nothing metrics. Flip that coin over, and it also explains why a model with impressively low pretraining loss can still stumble routinely across a long multi-step engineering task when its per-step error rate sits a few points too high.

Now look at the "wall" debate again. People routinely lump three separate limits under one slogan:

- **Wall 1: Did the mathematical relationship break?**
  Empirical fits always have extrapolation limits—[Kaplan et al. noted this in Appendix A.3](https://arxiv.org/html/2001.08361v1#A3). Swap architectures, change training recipes, or shift the data distribution, and the old slope has to be re-measured. Even so, as long as clean new data keeps flowing, loss still tends to fall smoothly along power laws rather than slamming into an abrupt mathematical stop.
- **Wall 2: Are we running out of clean text to read? (The data wall)**
  Power laws demand order-of-magnitude jumps in tokens, yet the pool of quality public human writing on the internet is finite. In [_Will we run out of data?_](https://arxiv.org/abs/2211.04325), Epoch AI estimated the quality- and repetition-adjusted stock of public human text at roughly 300 trillion tokens, projecting that frontier pretraining runs could brush up against that ceiling between 2026 and 2032. Re-reading the same books ten times brings rapidly fading returns—which is why labs have poured energy into synthetic data, audio and video, and reinforcement learning in verifiable environments where models generate fresh experience through trial and error.
- **Wall 3: Can anyone afford the next tick on the axis? (The economic wall)**
  Glance back at the log-log plot in Figure 1. Even if the line stays dead straight, every equal notch to the right multiplies chips, electricity, and capital by **10×**. As single runs move from millions to hundreds of millions and toward billions of dollars, power grids, chip supply, and commercial return tend to flash red long before the equation does.

So the next time someone announces that scaling laws are dead—or insists that piling on more GPUs will solve everything on its own—it helps to break the claim into three concrete questions:

Has pretraining loss stopped following a power law? Has lower loss run into multi-step reliability gaps and finite human text? Or is the curve still sloping down just fine, except the next step to the right has simply grown too expensive to justify?

Scaling laws never promised free miracles. They put a transparent price tag on every notch of progress—and leave it to the people signing the checks to decide whether the next tenfold jump is still worth buying.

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
  font-size: 10.5px;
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
  font-size: 11.5px;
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
