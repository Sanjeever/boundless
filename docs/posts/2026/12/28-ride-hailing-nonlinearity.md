---
title: 只少了一成车，为什么感觉打不到车
date: 2026-12-28
tags:
  - 随笔
  - 数学
  - 概率
  - 系统思考
description: 从上海网约车新规后的运力争议说起，拆解空闲冗余、泊松分布、排队论与穷忙陷阱怎样把一成运力降幅放大成打车难。
outline: deep
aside: true
---

<script setup lang="ts">
import { computed, ref } from 'vue'

const rhoPct = ref(70)
const cutPct = ref(11.1)

const presets = [
  { label: '平峰 50%', rho: 50 },
  { label: '日常 70%', rho: 70 },
  { label: '高峰 85%', rho: 85 },
]

const rho = computed(() => rhoPct.value / 100)
const cut = computed(() => cutPct.value / 100)
const idleBefore = computed(() => 1 - rho.value)
const idleDrop = computed(() =>
  Math.min(1, cut.value / Math.max(idleBefore.value, 0.0001))
)
const rhoAfter = computed(() => rho.value / Math.max(1 - cut.value, 0.0001))
const isSaturated = computed(() => rhoAfter.value >= 1)

const emptyProbBefore = Math.exp(-1)
const emptyProbAfter = computed(() =>
  isSaturated.value ? 1 : Math.exp(-(1 - idleDrop.value))
)
const pickupMultiplier = computed(() =>
  isSaturated.value ? null : 1 / Math.sqrt(Math.max(1 - idleDrop.value, 0.0001))
)

const wqBefore = computed(() => rho.value / (1 - rho.value))
const wqAfter = computed(() =>
  isSaturated.value ? null : rhoAfter.value / (1 - rhoAfter.value)
)
const queueMultiplier = computed(() =>
  wqAfter.value === null ? null : wqAfter.value / wqBefore.value
)

const X0 = 64
const X1 = 596
const Y0 = 28
const Y1 = 256
const W = X1 - X0
const H = Y1 - Y0
const MAX_Y = 24
const MAX_PLOT_RHO = 0.96

function px(r: number): number {
  return X0 + Math.min(Math.max(r, 0), 1) * W
}

function py(v: number): number {
  return Y1 - (Math.min(Math.max(v, 0), MAX_Y) / MAX_Y) * H
}

function buildCurve(start: number, end: number): string {
  const clampedEnd = Math.min(end, MAX_PLOT_RHO)
  if (clampedEnd <= start) return ''
  const points: string[] = []
  const steps = 120
  for (let i = 0; i <= steps; i++) {
    const r = start + ((clampedEnd - start) * i) / steps
    const y = r / (1 - r)
    points.push(`${i === 0 ? 'M' : 'L'} ${px(r).toFixed(1)} ${py(y).toFixed(1)}`)
  }
  return points.join(' ')
}

const fullCurvePath = buildCurve(0, MAX_PLOT_RHO)
const activeSegmentPath = computed(() =>
  buildCurve(rho.value, isSaturated.value ? MAX_PLOT_RHO : rhoAfter.value)
)

const beforeDot = computed(() => ({
  x: px(rho.value),
  y: py(wqBefore.value),
}))

const afterDot = computed(() => {
  const r = isSaturated.value ? MAX_PLOT_RHO : Math.min(rhoAfter.value, MAX_PLOT_RHO)
  const y = r / (1 - r)
  return { x: px(r), y: py(y) }
})

const xTicks = [0, 0.25, 0.5, 0.75, 1]
const yTicks = [0, 6, 12, 18, 24]
</script>

# 只少了一成车，为什么感觉打不到车

<!-- DESC SEP -->

从上海网约车新规后的运力争议说起，拆解空闲冗余、泊松分布、排队论与穷忙陷阱怎样把一成运力降幅放大成打车难。

<!-- DESC SEP -->

2026 年 12 月 20 日，新修订的《上海市出租汽车条例》正式施行，清退了一批不合规网约车和驾驶员。三天后的通气会上，上海市交通委公布了一组监测数字：12 月 20 日至 22 日，全市网约车在线车辆依次为 10.2 万、11.09 万和 11.49 万辆，比上周同期下降了 11.1%、14.4% 和 11.6%；日均打车单量维持在 200 万单以上，订单应答率在 97% 以上。按宏观大盘看，结论是“运力供应基本充足”。

可同一份通报里还有另一行数字：平台抽样显示，网约车平均接驾时长拉长到了约 15 分钟，比之前涨了 28%。落到具体乘客身上，早晚高峰、雨天和交通枢纽更常出现排长队、半天叫不到车的情况。网上不少人纳闷：一边说基本充足，一边打车明显变难，到底哪边的数据出了问题？

最近在知乎上刷到[剁椒鹿的一个回答](https://www.zhihu.com/question/2118300180588131292/answer/2120230413092374176)，换了个角度看这件事。顺着这条思路把几笔账拆开算一遍，会发现大盘的“只少一成”和乘客的“体感骤变”甚至可以**同时成立**。真正制造落差的，往往是我们习惯用线性直觉去估算一个高度非线性的系统。

## 少掉的一成，全砍在空闲缓冲上

线性直觉很好懂。假设一个区域本来有 100 辆网约车，平时有 70 辆在载客，30 辆空着等单。现在清退 11.1%，还剩 88.9 辆。88.9 大于 70，明明还多出近 19 辆富余，怎么会不够用？

问题出在分母选错了。

短期内大家的出行需求并没有跟着新规一起消失，已经坐进车里的那 70 单不可能凭空蒸发。总运力减少时，被拿掉的全部是**空闲车辆**——而能够响应下一位乘客的，偏偏只有这批空闲车辆。

所以 30 辆空车一下子少了 11.1 辆，只剩 18.9 辆。如果把初始利用率记作 $\rho$，总运力降幅记作 $\delta$，那么空闲运力的实际缩水比例是：

$$
\frac{\Delta I}{I} = \frac{\delta}{1 - \rho}
$$

分母上的 $1 - \rho$ 像一根杠杆。平时路面宽裕，利用率 $\rho = 50\%$，总车数少 11.1%，空车只少 22.2%，大家几乎没感觉。利用率到了 70%，同样少 11.1% 的总车数，空车直接蒸发掉 37%。到了早晚高峰，利用率原本就绷在 85%，再砍去 11.1% 的总车数，空车池会一口气缩水 74%。

<figure class="chart-frame">
  <svg
    class="chart-svg"
    viewBox="0 0 640 246"
    role="img"
    aria-label="同样减少 11.1% 总运力，在平峰 50%、日常 70%、高峰 85% 三种利用率下，空闲运力分别缩水 22.2%、37.0% 和 74.0%"
  >
    <g class="chart-legend" font-size="12">
      <rect x="128" y="10" width="12" height="12" rx="2" class="bar-busy" />
      <text x="146" y="20">正在载客（刚性占用）</text>
      <rect x="292" y="10" width="12" height="12" rx="2" class="bar-idle" />
      <text x="310" y="20">剩余空闲运力</text>
      <rect x="412" y="10" width="12" height="12" rx="2" class="bar-cut" />
      <text x="430" y="20">清退的 11.1%</text>
    </g>
    <line x1="483.6" y1="40" x2="483.6" y2="212" class="ref-line" />
    <g class="bar-row">
      <text x="116" y="64" text-anchor="end" class="row-title">平峰 50%</text>
      <text x="116" y="80" text-anchor="end" class="row-sub">原空车 50 辆</text>
      <rect x="128" y="50" width="200" height="32" rx="3" class="bar-busy" />
      <rect x="328" y="50" width="155.6" height="32" class="bar-idle" />
      <rect x="483.6" y="50" width="44.4" height="32" rx="3" class="bar-cut" />
      <text x="542" y="64" class="impact-num">−22.2%</text>
      <text x="542" y="80" class="row-sub">剩 38.9 辆空车</text>
    </g>
    <g class="bar-row">
      <text x="116" y="122" text-anchor="end" class="row-title">日常 70%</text>
      <text x="116" y="138" text-anchor="end" class="row-sub">原空车 30 辆</text>
      <rect x="128" y="108" width="280" height="32" rx="3" class="bar-busy" />
      <rect x="408" y="108" width="75.6" height="32" class="bar-idle" />
      <rect x="483.6" y="108" width="44.4" height="32" rx="3" class="bar-cut" />
      <text x="542" y="122" class="impact-num">−37.0%</text>
      <text x="542" y="138" class="row-sub">剩 18.9 辆空车</text>
    </g>
    <g class="bar-row">
      <text x="116" y="180" text-anchor="end" class="row-title">高峰 85%</text>
      <text x="116" y="196" text-anchor="end" class="row-sub">原空车 15 辆</text>
      <rect x="128" y="166" width="340" height="32" rx="3" class="bar-busy" />
      <rect x="468" y="166" width="15.6" height="32" class="bar-idle" />
      <rect x="483.6" y="166" width="44.4" height="32" rx="3" class="bar-cut" />
      <text x="542" y="180" class="impact-num">−74.0%</text>
      <text x="542" y="196" class="row-sub">剩 3.9 辆空车</text>
    </g>
    <g class="axis-labels" font-size="11">
      <text x="128" y="230" text-anchor="middle">0%</text>
      <text x="328" y="230" text-anchor="middle">50%</text>
      <text x="483.6" y="230" text-anchor="middle" class="accent-label">88.9%</text>
      <text x="528" y="230" text-anchor="middle">100%</text>
    </g>
  </svg>
  <figcaption class="chart-caption">
    图 1：三行都切掉右侧相同宽度的一块（总运力 −11.1%），但利用率越高，白色空闲缓冲被吞噬的比例越大。
  </figcaption>
</figure>

监控看板按 24 小时和全城范围取均值，凌晨和午后平峰会把整体利用率拉得很温和。乘客不会在凌晨两点集中出门，大家真正打开打车软件，恰好都在利用率已经绷紧的那几个钟头里。

## “附近平均有一辆空车”，为什么超过三分之一的人依然扑空

退一步说，即便日常 70% 利用率下，空车池缩水 37% 后也还有将近 19 辆空车，并没有归零。为什么打开软件还是常常刷不到车？

因为空车不会像棋盘格一样均匀摆在每个路口。

假设整片区域面积为 $A$，里面随机散落着 $N$ 辆空车，乘客软件的就近派单半径覆盖的面积是 $a$。单辆空车恰好落在你搜索范围内的概率是 $p = a / A$，落在你附近的平均空车数就是 $\lambda = Np$。

如果每辆车的位置彼此独立，搜索范围内**一辆空车都没有**的概率服从[泊松分布](https://zh.wikipedia.org/wiki/%E6%B3%8A%E6%9D%BE%E5%88%86%E5%B8%83)的零项极限：

$$
P(X = 0) = \left(1 - \frac{\lambda}{N}\right)^N \xrightarrow{N \to \infty} e^{-\lambda}
$$

这是一个经常违背直觉的结果。哪怕系统刚好给每个乘客的搜索圈都配齐了“平均 1 辆空车”（$\lambda = 1$），你打开软件扑空的概率依然有 $e^{-1} \approx 36.8\%$。

生活中的随机分配到处都是这个数字。把 100 块蛋糕随机发给 100 个人，允许有人拿多块，最后平均会有将近 37 个人一口都吃不上；抽卡概率 1% 的池子连续抽 100 次，没有保底的话，一次都不中的概率同样是 36.6%。宏观上的“人均一份”，落到微观上从来不是人人有份。

现在把刚才的 37% 空车缩水代进去。原本 $\lambda = 1$，附近没车的概率是 36.8%，属于倒霉的小概率事件。空车减少 37% 后，$\lambda$ 掉到 0.63，附近没车的概率立刻跳到：

$$
P(X = 0) = e^{-0.63} \approx 53.3\%
$$

只要空车减少超过 $1 - \ln 2 \approx 30.7\%$（在 70% 利用率下，只对应总运力减少 9.2%），“周围没空车”就会越过 50% 这条线，从偶尔碰上的坏运气变成大多数人的日常。

空车变稀还会同步拉长接驾距离。在二维平面上，如果空车密度是 $d$，包含一辆空车所需的面积与 $1 / d$ 成正比，而面积又正比于半径的平方，所以最近那辆空车到你的平均距离按平方根反比缩放（二维泊松点过程的最近邻期望距离为 $1 / (2\sqrt{d})$）：

$$
\frac{T_1}{T_0} = \frac{1}{\sqrt{1 - s}}
$$

把空车缩水比例 $s = 37\%$ 代进去，最近空车的距离大约会拉长到原来的 $1 / \sqrt{0.63} \approx 1.26$ 倍，也就是多出 26%。

这个数字跟上海通报的平均接驾时长增长 28% 很接近。不过这里得把话说准：真实城市的接驾时长混杂了派单等待、路况拥堵和单行道绕行，不能拿一个均匀平面的简化模型倒推出上海的真实满载率就是某个精确数字。它说明的是量级——即便还没开始排队，光凭空间变稀，接驾时长就足以跳出一截。

## 越过拐点之后，排队曲线开始竖起来

听到这里，很容易产生一个合理的追问：打开软件那一刻附近没空车，多等几分钟，总会有附近载客的车送完上一单空出来吧？

没错，但只要从“随叫随有”退进“等着前面的车释放”，你就跨进了[排队论](https://zh.wikipedia.org/wiki/%E6%8E%92%E9%98%9F%E8%AE%BA)的地盘。

在排队系统里，哪怕是最基础的 [$M/M/1$ 模型](https://en.wikipedia.org/wiki/M/M/1_queue)（或者放宽到任意到达与服务波动的 [Kingman 公式](https://en.wikipedia.org/wiki/Kingman%27s_formula)），平均排队等待时间 $W_q$ 都和利用率 $\rho$ 挂钩，核心因子是：

$$
W_q \propto \frac{\rho}{1 - \rho}
$$

这条曲线前半段平缓得让人掉以轻心，后半段却像一堵突然立起来的墙。因为分母是 $1 - \rho$，只要利用率往 100% 靠近一点，等待时间就会被急剧拉爆。

你可以直接拖动下面两组滑块，看看同样减少 11.1% 的总运力，把系统从不同的初始利用率推过去会发生什么：

<figure class="sim-frame">
  <svg
    class="chart-svg"
    viewBox="0 0 640 300"
    role="img"
    aria-label="排队等待因子随系统利用率变化的非线性曲线，展示总运力缩减前后等待时间的跃升"
  >
    <g class="grid-lines">
      <line
        v-for="tick in yTicks"
        :key="`y-${tick}`"
        :x1="X0"
        :x2="X1"
        :y1="py(tick)"
        :y2="py(tick)"
        class="grid-line"
      />
    </g>
    <line :x1="X0" :x2="X1" :y1="Y1" :y2="Y1" class="axis-line" />
    <line :x1="X0" :x2="X0" :y1="Y0" :y2="Y1" class="axis-line" />
    <line :x1="X1" :x2="X1" :y1="Y0" :y2="Y1" class="asymptote-line" />
    <text :x="X1" :y="Y0 - 8" text-anchor="end" class="asymptote-label">
      100% 饱和墙
    </text>
    <path :d="fullCurvePath" class="curve-base" />
    <path v-if="activeSegmentPath" :d="activeSegmentPath" class="curve-active" />
    <line
      :x1="beforeDot.x"
      :x2="beforeDot.x"
      :y1="beforeDot.y"
      :y2="Y1"
      class="drop-line"
    />
    <line
      :x1="afterDot.x"
      :x2="afterDot.x"
      :y1="afterDot.y"
      :y2="Y1"
      class="drop-line drop-line-accent"
    />
    <circle :cx="beforeDot.x" :cy="beforeDot.y" r="5" class="dot-before" />
    <circle :cx="afterDot.x" :cy="afterDot.y" r="5.5" class="dot-after" />
    <text
      :x="beforeDot.x - 10"
      :y="Math.min(beforeDot.y - 10, Y1 - 14)"
      text-anchor="end"
      class="dot-label"
    >
      前 {{ rhoPct }}%
    </text>
    <text
      :x="afterDot.x > 460 ? afterDot.x - 12 : afterDot.x + 10"
      :y="afterDot.y < 140 ? afterDot.y + 4 : afterDot.y - 12"
      :text-anchor="afterDot.x > 460 ? 'end' : 'start'"
      class="dot-label dot-label-accent"
    >
      {{ isSaturated ? '后 ≥100%（饱和）' : `后 ${(rhoAfter * 100).toFixed(1)}%` }}
    </text>
    <g class="axis-labels" font-size="11">
      <text
        v-for="tick in xTicks"
        :key="`xl-${tick}`"
        :x="px(tick)"
        :y="Y1 + 20"
        text-anchor="middle"
      >
        {{ Math.round(tick * 100) }}%
      </text>
      <text
        v-for="tick in yTicks"
        :key="`yl-${tick}`"
        :x="X0 - 10"
        :y="py(tick) + 4"
        text-anchor="end"
      >
        {{ tick }}
      </text>
      <text :x="(X0 + X1) / 2" :y="Y1 + 38" text-anchor="middle" class="axis-title">
        系统利用率 ρ
      </text>
      <text
        x="18"
        :y="(Y0 + Y1) / 2"
        text-anchor="middle"
        class="axis-title"
        :transform="`rotate(-90 18 ${(Y0 + Y1) / 2})`"
      >
        相对排队等待 ρ / (1 − ρ)
      </text>
    </g>
  </svg>
  <div class="sim-controls">
    <div class="sim-presets" role="group" aria-label="典型时段预设">
      <button
        v-for="preset in presets"
        :key="preset.rho"
        type="button"
        class="preset-btn"
        :class="{ active: rhoPct === preset.rho }"
        @click="rhoPct = preset.rho"
      >
        {{ preset.label }}
      </button>
    </div>
    <div class="slider-grid">
      <label class="slider-item">
        <span class="slider-head">
          <span>初始利用率 ρ</span>
          <span class="slider-val">{{ rhoPct }}%</span>
        </span>
        <input
          v-model.number="rhoPct"
          type="range"
          min="30"
          max="88"
          step="1"
          aria-label="初始利用率"
        />
      </label>
      <label class="slider-item">
        <span class="slider-head">
          <span>总运力降幅 δ</span>
          <span class="slider-val">−{{ cutPct.toFixed(1) }}%</span>
        </span>
        <input
          v-model.number="cutPct"
          type="range"
          min="0"
          max="25"
          step="0.1"
          aria-label="总运力降幅"
        />
      </label>
    </div>
    <div class="sim-metrics">
      <div class="metric-cell">
        <div class="metric-label">空闲运力缩水</div>
        <div class="metric-value">
          {{ isSaturated ? '已耗尽' : `−${(idleDrop * 100).toFixed(1)}%` }}
        </div>
      </div>
      <div class="metric-cell">
        <div class="metric-label">附近无车概率（原 λ=1）</div>
        <div class="metric-value">
          {{ (emptyProbBefore * 100).toFixed(1) }}% →
          {{ (emptyProbAfter * 100).toFixed(1) }}%
        </div>
      </div>
      <div class="metric-cell">
        <div class="metric-label">最近空车距离</div>
        <div class="metric-value">
          {{ pickupMultiplier === null ? '无空车' : `×${pickupMultiplier.toFixed(2)}` }}
        </div>
      </div>
      <div class="metric-cell">
        <div class="metric-label">排队等待倍数</div>
        <div class="metric-value metric-accent">
          {{ queueMultiplier === null ? '发散 (∞)' : `×${queueMultiplier.toFixed(2)}` }}
        </div>
      </div>
    </div>
  </div>
  <figcaption class="chart-caption">
    图 2：排队等待因子 ρ / (1 − ρ) 在高利用率区间急剧拉升。点选“高峰 85%”可以看到，同样 −11.1% 的运力变化，等待倍数会从平峰的 1.29 倍跳到 3.85 倍。
  </figcaption>
</figure>

把滑块切到“高峰 85%”，数字的变化非常刺眼。总车数减少 11.1%，利用率从 85% 推到 95.6%，离满负荷只差最后四个多百分点。等待因子从 5.67 直接跳到 21.8，涨了将近四倍。要是某个雨天商圈或交通枢纽的原始利用率原本就超过 89%，少掉一成车之后，新订单涌入速度会直接超过车辆释放速度，队伍只会越排越长，直到有人等不下去转身去坐地铁。

这也是为什么全城均值看上去只是慢了几分钟，局部高峰的乘客却会觉得车突然消失了。

## 穷忙陷阱：当车把时间都耗在了接你的路上

普通排队模型还有个隐含前提：队伍变长时，服务员干活的速度不会变慢。咖啡店门前排二十个人，咖啡师做一杯拿铁还是两分钟。

网约车不一样。它是空间里的匹配系统，队伍一长，**每辆车自身的有效服务能力反而会跟着下降**。

2017 年，Juan Camilo Castillo、Dan Knoepfle 和 E. Glen Weyl 写了一篇很有名的工作论文《_Surge Pricing Solves the Wild Goose Chase_》（后来修订并正式发表在 _Management Science_，题为 [_Matching and Pricing in Ride Hailing: Wild Goose Chases and How to Solve Them_](https://doi.org/10.1287/mnsc.2022.00096)）。他们把网约车市场里的这种自毁循环叫作 **Wild Goose Chase**——中文里常译成“穷忙陷阱”。

它的触发过程很直接。当附近空车耗尽，平台为了把单子派出去，只能从两三公里外调车过来。原本接驾只要三分钟，现在要空跑十分钟。在这空驶的十分钟里，这辆车既没有在载客创收，也不再属于能接下一单的空闲运力池。

于是系统出现了一个反直觉的后果：大盘上在线的车辆总数一辆没少，实际能用来载客的有效运力却继续萎缩；有效运力越少，下一位乘客被派到的车就越远，更多车被锁死在漫长的接驾路上。司机空跑变多、单位时间收入下降，甚至干脆离开拥堵片区；乘客看到十来分钟的接驾时间中途取消订单，又白白浪费掉司机刚跑出的半程路。

<figure class="chart-frame">
  <svg
    class="chart-svg"
    viewBox="0 0 640 300"
    role="img"
    aria-label="穷忙陷阱正反馈循环：空闲车辆减少导致远距派单，更多车被锁在空驶接驾途中，有效周转率进一步下降，进而让空闲车辆更少"
  >
    <defs>
      <marker
        id="wgc-arrow-zh"
        viewBox="0 0 10 10"
        refX="8.5"
        refY="5"
        markerWidth="6.5"
        markerHeight="6.5"
        orient="auto"
      >
        <path
          d="M 1 1.5 L 8.5 5 L 1 8.5"
          fill="none"
          stroke="var(--vp-c-brand-1)"
          stroke-width="1.6"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </marker>
    </defs>
    <g fill="none" stroke="var(--vp-c-brand-1)" stroke-width="1.75" stroke-linecap="round">
      <path d="M 430 48 Q 520 52 520 114" marker-end="url(#wgc-arrow-zh)" />
      <path d="M 520 186 Q 520 248 436 254" marker-end="url(#wgc-arrow-zh)" />
      <path d="M 204 254 Q 120 248 120 186" marker-end="url(#wgc-arrow-zh)" />
      <path d="M 120 114 Q 120 52 208 48" marker-end="url(#wgc-arrow-zh)" />
    </g>
    <g class="wgc-node">
      <rect x="215" y="20" width="210" height="54" rx="4" />
      <text x="320" y="43" text-anchor="middle" class="node-title">空闲车辆变稀</text>
      <text x="320" y="61" text-anchor="middle" class="node-sub">就近缓冲被压缩</text>
    </g>
    <g class="wgc-node">
      <rect x="418" y="122" width="204" height="56" rx="4" />
      <text x="520" y="146" text-anchor="middle" class="node-title">平台远距离派单</text>
      <text x="520" y="164" text-anchor="middle" class="node-sub">接驾距离按 1/√d 拉长</text>
    </g>
    <g class="wgc-node">
      <rect x="211" y="226" width="218" height="54" rx="4" />
      <text x="320" y="249" text-anchor="middle" class="node-title">更多车耗在空驶途中</text>
      <text x="320" y="267" text-anchor="middle" class="node-sub">既没载客，也不算空车</text>
    </g>
    <g class="wgc-node">
      <rect x="18" y="122" width="204" height="56" rx="4" />
      <text x="120" y="146" text-anchor="middle" class="node-title">有效周转继续下降</text>
      <text x="120" y="164" text-anchor="middle" class="node-sub">空驶降薪、乘客中途取消</text>
    </g>
    <g text-anchor="middle">
      <text x="320" y="145" class="center-title">穷忙陷阱</text>
      <text x="320" y="165" class="center-sub">在线总车数不变，有效运力塌缩</text>
    </g>
  </svg>
  <figcaption class="chart-caption">
    图 3：空间匹配里的正反馈退化——在总车数没有继续减少的情况下，被拉长的接驾过程本身就在吞噬可用运力。
  </figcaption>
</figure>

开过高峰期高架的人对这类相变不会陌生。交通工程里的[交通流基本图](https://en.wikipedia.org/wiki/Fundamental_diagram_of_traffic_flow)画过类似的现象：车流密度超过临界点后，整条路的通行速度骤降，单位时间真正通过的车次反而比通畅时更少。前方两辆车轻微擦碰只占掉一根车道，事故车撤离后，后方绵延几公里的拥堵依然要花半个多小时才能消化完。高负荷系统的脆弱之处，在于局部扰动会自己吃掉原本用来恢复的余量。

## 为什么监控大盘和个人体感总在对不上账

把这四层机制叠在一起回头看，就很容易理解为什么大盘和乘客经常像在说两件完全不同的事。

先是**看的变量不同**。监管与平台报表习惯盯存量与成交结果：在线车数只少了一成出头，日均还能跑完两百多万单，订单应答率超过 97%。可乘客打车那一刻，真正决定体验的是手边有没有空闲余量，而不是全城还剩多少辆车在跑。

其次是**平均数抹平了尾部，也抹平了放弃者**。日均数据和全城应答率把午后平峰和早晚高峰搅在一起算；一个人晚上十点在虹桥枢纽打开软件，看到前面排着几十个人，等了五分钟关掉页面去挤地铁或换黑车，这笔被吓退的需求甚至不会留在“应答率”的分母里。至于 97% 的应答率本身，也不区分司机是三分钟到还是十八分钟到。

做后端和运维的人，其实天天都在面对同一张曲线。服务器的平均 CPU 利用率从 70% 爬到 85%，监控大盘上看起来只是平缓抬高了一截，仍有 15% 富余；但落到请求延迟上，P99 响应时间可能已经垂直起飞。一旦超时开始触发客户端重试，工作线程被大量无效请求占满，系统就会从高负载直接滑进雪崩——本质上就是分布式系统里的穷忙陷阱。

清退不合规运力本身有安全底线、市场秩序和合规司机生计的考量，过渡期的阵痛也许本来就在政策的成本账里。只是以后再看到“总量只降了一成，整体基本充足”这样的判断时，不妨顺手多问一句：系统原本还剩多少余量，这一成究竟砍在总量上，还是砍在缓冲里。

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

.chart-legend text {
  fill: var(--vp-c-text-2);
}

.bar-busy {
  fill: var(--boundless-surface-strong);
}

.bar-idle {
  fill: var(--vp-c-bg-elv);
  stroke: var(--vp-c-border);
  stroke-width: 1;
}

.bar-cut {
  fill: var(--vp-c-brand-1);
}

.ref-line {
  stroke: var(--vp-c-brand-1);
  stroke-width: 1;
  stroke-dasharray: 4 3;
  opacity: 0.7;
}

.row-title {
  fill: var(--vp-c-text-1);
  font-size: 13px;
  font-weight: 600;
}

.row-sub {
  fill: var(--vp-c-text-3);
  font-size: 11px;
}

.impact-num {
  fill: var(--vp-c-brand-1);
  font-family: var(--vp-font-family-mono);
  font-size: 14px;
  font-weight: 600;
}

.axis-labels text {
  fill: var(--vp-c-text-3);
  font-family: var(--vp-font-family-mono);
}

.axis-labels .accent-label {
  fill: var(--vp-c-brand-1);
  font-weight: 600;
}

.axis-labels .axis-title {
  fill: var(--vp-c-text-2);
  font-family: var(--vp-font-family-base);
  font-size: 12px;
}

.grid-line {
  stroke: var(--vp-c-divider);
  stroke-width: 1;
}

.axis-line {
  stroke: var(--vp-c-border);
  stroke-width: 1.2;
}

.asymptote-line {
  stroke: var(--vp-c-brand-1);
  stroke-width: 1.1;
  stroke-dasharray: 4 4;
  opacity: 0.65;
}

.asymptote-label {
  fill: var(--vp-c-brand-1);
  font-size: 11px;
  font-weight: 500;
}

.curve-base {
  fill: none;
  stroke: var(--vp-c-text-3);
  stroke-width: 1.75;
  opacity: 0.55;
}

.curve-active {
  fill: none;
  stroke: var(--vp-c-brand-1);
  stroke-width: 3;
  stroke-linecap: round;
}

.drop-line {
  stroke: var(--vp-c-border);
  stroke-width: 1;
  stroke-dasharray: 3 3;
}

.drop-line-accent {
  stroke: var(--vp-c-brand-1);
  opacity: 0.65;
}

.dot-before {
  fill: var(--vp-c-bg-elv);
  stroke: var(--vp-c-text-1);
  stroke-width: 2;
}

.dot-after {
  fill: var(--vp-c-brand-1);
  stroke: var(--vp-c-bg-alt);
  stroke-width: 2;
}

.dot-label {
  fill: var(--vp-c-text-2);
  font-family: var(--vp-font-family-mono);
  font-size: 11.5px;
  font-weight: 500;
}

.dot-label-accent {
  fill: var(--vp-c-brand-1);
  font-weight: 600;
}

.sim-controls {
  margin-top: 1.15rem;
  padding-top: 1rem;
  border-top: 1px solid var(--vp-c-divider);
}

.sim-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-bottom: 1rem;
}

.preset-btn {
  padding: 0.28rem 0.72rem;
  border: 1px solid var(--vp-c-border);
  border-radius: var(--boundless-radius);
  background: var(--vp-c-bg-elv);
  color: var(--vp-c-text-2);
  font-size: 0.82rem;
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

.slider-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 0.9rem 1.5rem;
}

.slider-item {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.slider-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  color: var(--vp-c-text-2);
  font-size: 0.84rem;
}

.slider-val {
  color: var(--vp-c-text-1);
  font-family: var(--vp-font-family-mono);
  font-size: 0.85rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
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
  margin-top: 1.1rem;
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

.wgc-node rect {
  fill: var(--vp-c-bg-elv);
  stroke: var(--vp-c-border);
  stroke-width: 1.2;
}

.node-title {
  fill: var(--vp-c-text-1);
  font-size: 13.5px;
  font-weight: 600;
}

.node-sub {
  fill: var(--vp-c-text-3);
  font-size: 11.5px;
}

.center-title {
  fill: var(--vp-c-brand-1);
  font-family: var(--boundless-serif);
  font-size: 16px;
  font-weight: 700;
}

.center-sub {
  fill: var(--vp-c-text-3);
  font-size: 11px;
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
