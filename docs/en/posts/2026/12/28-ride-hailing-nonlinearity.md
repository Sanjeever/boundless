---
title: Why Ten Percent Fewer Cars Feels Like None
date: 2026-12-28
tags:
  - Essay
  - Mathematics
  - Probability
  - Systems Thinking
description: Starting from the dispute over Shanghai's ride-hailing rule change, how idle buffers, Poisson randomness, queueing curves, and the wild goose chase turn a 10% fleet cut into long waits.
outline: deep
aside: true
---

<script setup lang="ts">
import { computed, ref } from 'vue'

const rhoPct = ref(70)
const cutPct = ref(11.1)

const presets = [
  { label: 'Off-peak 50%', rho: 50 },
  { label: 'Busy 70%', rho: 70 },
  { label: 'Rush hour 85%', rho: 85 },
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

# Why Ten Percent Fewer Cars Feels Like None

<!-- DESC SEP -->

Starting from the dispute over Shanghai's ride-hailing rule change, how idle buffers, Poisson randomness, queueing curves, and the wild goose chase turn a 10% fleet cut into long waits.

<!-- DESC SEP -->

On December 20, 2026, Shanghai's newly revised _Taxi Regulation_ took effect, clearing out a wave of unlicensed ride-hailing vehicles and drivers. Three days later, the Shanghai Municipal Transportation Commission shared the early figures at a press briefing: from December 20 to 22, active online ride-hailing vehicles stood at 102,000, 110,900, and 114,900—down 11.1%, 14.4%, and 11.6% from the week before. Daily trip volume stayed above two million, and the order acceptance rate remained above 97%. On the macro dashboard, supply looked "basically sufficient."

Yet the same briefing carried another number. Sampled platform data showed average pickup time had stretched to roughly 15 minutes, up 28% week over week. On the street, riders trying to hail a car during rush hour, rain, or late nights at transit hubs ran into long queues and empty screens. People wondered which side was out of touch.

I recently came across a [Zhihu answer by Duojiaolu](https://www.zhihu.com/question/2118300180588131292/answer/2120230413092374176) that breaks this gap down through simple math. Follow the mechanics layer by layer, and a surprising thing becomes clear: the dashboard saying "only down about ten percent" and the rider feeling "I can't get a car at all" can **both be true at the same time**. The clash comes from applying linear intuition to a strongly nonlinear system.

## That 11% cut comes entirely out of the idle buffer

Linear intuition makes the complaint look overblown. Suppose a district has 100 active cars: 70 are carrying passengers, and 30 are idle waiting for the next request. Cut the fleet by 11.1%, and 88.9 cars remain. Since 88.9 is still comfortably above 70, there ought to be nearly 19 spare cars left. How could anyone be stranded?

The mistake is choosing the wrong denominator.

Short-term travel demand does not vanish overnight with a new regulation, and you cannot pull cars out from under the 70 passengers already riding in them. When total fleet shrinks, the entire reduction comes straight out of the **idle pool**—the only cars actually available to answer the next request.

So 30 idle cars lose 11.1 cars and drop to 18.9. If baseline utilization is $\rho$ and total fleet drops by a fraction $\delta$, the idle pool shrinks by:

$$
\frac{\Delta I}{I} = \frac{\delta}{1 - \rho}
$$

The factor $1 - \rho$ in the denominator acts like a lever. During off-peak hours ($\rho = 50\%$), cutting 11.1% of the fleet removes 22.2% of idle cars—barely noticeable. At 70% utilization, that same 11.1% cut wipes out 37% of the idle buffer. During rush hour, when utilization already sits at 85%, removing 11.1% of total cars erases 74% of available idle cars.

<figure class="chart-frame">
  <svg
    class="chart-svg"
    viewBox="0 0 640 246"
    role="img"
    aria-label="An 11.1% total fleet reduction removes 22.2% of idle cars at 50% utilization, 37.0% at 70% utilization, and 74.0% at 85% utilization"
  >
    <g class="chart-legend" font-size="12">
      <rect x="128" y="10" width="12" height="12" rx="2" class="bar-busy" />
      <text x="146" y="20">Busy (in-trip)</text>
      <rect x="256" y="10" width="12" height="12" rx="2" class="bar-idle" />
      <text x="274" y="20">Remaining idle</text>
      <rect x="394" y="10" width="12" height="12" rx="2" class="bar-cut" />
      <text x="412" y="20">Removed 11.1%</text>
    </g>
    <line x1="483.6" y1="40" x2="483.6" y2="212" class="ref-line" />
    <g class="bar-row">
      <text x="116" y="64" text-anchor="end" class="row-title">Off-peak 50%</text>
      <text x="116" y="80" text-anchor="end" class="row-sub">50 idle before</text>
      <rect x="128" y="50" width="200" height="32" rx="3" class="bar-busy" />
      <rect x="328" y="50" width="155.6" height="32" class="bar-idle" />
      <rect x="483.6" y="50" width="44.4" height="32" rx="3" class="bar-cut" />
      <text x="542" y="64" class="impact-num">−22.2%</text>
      <text x="542" y="80" class="row-sub">38.9 idle left</text>
    </g>
    <g class="bar-row">
      <text x="116" y="122" text-anchor="end" class="row-title">Busy 70%</text>
      <text x="116" y="138" text-anchor="end" class="row-sub">30 idle before</text>
      <rect x="128" y="108" width="280" height="32" rx="3" class="bar-busy" />
      <rect x="408" y="108" width="75.6" height="32" class="bar-idle" />
      <rect x="483.6" y="108" width="44.4" height="32" rx="3" class="bar-cut" />
      <text x="542" y="122" class="impact-num">−37.0%</text>
      <text x="542" y="138" class="row-sub">18.9 idle left</text>
    </g>
    <g class="bar-row">
      <text x="116" y="180" text-anchor="end" class="row-title">Rush hour 85%</text>
      <text x="116" y="196" text-anchor="end" class="row-sub">15 idle before</text>
      <rect x="128" y="166" width="340" height="32" rx="3" class="bar-busy" />
      <rect x="468" y="166" width="15.6" height="32" class="bar-idle" />
      <rect x="483.6" y="166" width="44.4" height="32" rx="3" class="bar-cut" />
      <text x="542" y="180" class="impact-num">−74.0%</text>
      <text x="542" y="196" class="row-sub">3.9 idle left</text>
    </g>
    <g class="axis-labels" font-size="11">
      <text x="128" y="230" text-anchor="middle">0%</text>
      <text x="328" y="230" text-anchor="middle">50%</text>
      <text x="483.6" y="230" text-anchor="middle" class="accent-label">88.9%</text>
      <text x="528" y="230" text-anchor="middle">100%</text>
    </g>
  </svg>
  <figcaption class="chart-caption">
    Figure 1: Each bar loses the exact same right-hand slice (−11.1% of total fleet), yet higher utilization leaves almost nothing of the white idle buffer.
  </figcaption>
</figure>

A city-wide daily dashboard averages across 24 hours, so quiet afternoons and 2 a.m. lulls pull the headline utilization down. Riders do not distribute their trips evenly around the clock; they open the app precisely during the hours when the buffer is already thin.

## Why "one idle car nearby on average" still leaves a third empty-handed

Even at 70% utilization, losing 37% of idle cars still leaves nearly 19 idle vehicles out of 100. Why would riders start seeing empty maps before idle supply hits zero?

Because idle cars are not spaced neatly on a grid.

Suppose $N$ idle cars roam independently across a region of area $A$, and a rider's nearby dispatch radius covers an area $a$. Any given car lands inside that zone with probability $p = a / A$, so the expected number of nearby idle cars is $\lambda = Np$.

The probability that **zero** idle cars happen to be inside your pickup zone approaches the zero term of a [Poisson distribution](https://en.wikipedia.org/wiki/Poisson_distribution):

$$
P(X = 0) = \left(1 - \frac{\lambda}{N}\right)^N \xrightarrow{N \to \infty} e^{-\lambda}
$$

That result catches people off guard every time. Even when the fleet is sized so that every rider's search circle contains **one idle car on average** ($\lambda = 1$), the chance of opening the app and finding nobody nearby is still $e^{-1} \approx 36.8\%$.

The same $1/e$ shows up anywhere random draws fall into buckets. Hand 100 slices of cake randomly to 100 people (allowing someone to get more than one), and around 37 people walk away empty-handed. Pull 100 times on a 1% gacha banner with no pity system, and 36.6% of players still come up completely dry. Macro-level "one per person" never translates into micro-level certainty.

Now apply the 37% drop in idle cars. Start from $\lambda = 1$, where finding no nearby car is a 36.8% bit of bad luck. Shrink $\lambda$ to $0.63$, and the empty-zone probability jumps to:

$$
P(X = 0) = e^{-0.63} \approx 53.3\%
$$

Once idle supply drops by more than $1 - \ln 2 \approx 30.7\%$—which at 70% utilization takes only a 9.2% cut in total fleet—seeing no car nearby crosses the 50% mark. It flips from an unlucky minority outcome into the default experience.

Thinner density also stretches pickup distance. On a two-dimensional map with idle-car density $d$, the area you must search to contain one car scales as $1/d$, and area grows with the square of radius. So the expected distance to the nearest idle car scales as $1 / \sqrt{d}$ (specifically $1 / (2\sqrt{d})$ for a 2D spatial Poisson point process):

$$
\frac{T_1}{T_0} = \frac{1}{\sqrt{1 - s}}
$$

Plug in an idle drop of $s = 37\%$, and the nearest available car sits $1 / \sqrt{0.63} \approx 1.26$ times farther away—a 26% jump in pickup travel before queueing even enters the picture.

That sits close to Shanghai's reported 28% rise in average pickup time. Still, it is worth keeping the model honest: real pickup times blend dispatch delay, traffic speed, and one-way street routing across varying hours, so a uniform-plane estimate landing near 26% is an order-of-magnitude sanity check, not proof that the city's utilization was one exact number. The point is scale: spatial sparsity alone already pushes wait times up noticeably.

## Past the knee, the queueing curve goes vertical

A fair follow-up question is: if no idle car is nearby right now, can't you just wait a few minutes until a nearby trip finishes and frees up a driver?

You can—and the moment you do, you leave spatial matching and enter [queueing theory](https://en.wikipedia.org/wiki/Queueing_theory).

In the classic [$M/M/1$ queue](https://en.wikipedia.org/wiki/M/M/1_queue)—and more generally in [Kingman's formula](https://en.wikipedia.org/wiki/Kingman%27s_formula), which accounts for arbitrary variability in arrivals and trip durations—mean queueing delay $W_q$ scales with utilization $\rho$ through a deceptively simple term:

$$
W_q \propto \frac{\rho}{1 - \rho}
$$

The curve stays deceptively flat for a long stretch, then turns almost vertical. Because $(1 - \rho)$ sits in the denominator, every extra few percentage points near full capacity multiply wait times dramatically.

You can drag the sliders below to watch what the exact same 11.1% total fleet reduction does from different starting utilizations:

<figure class="sim-frame">
  <svg
    class="chart-svg"
    viewBox="0 0 640 300"
    role="img"
    aria-label="Nonlinear queueing wait factor versus system utilization, showing how a fixed fleet cut creates a modest rise off-peak and a steep spike during rush hour"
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
      100% saturation wall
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
      Before {{ rhoPct }}%
    </text>
    <text
      :x="afterDot.x > 460 ? afterDot.x - 12 : afterDot.x + 10"
      :y="afterDot.y < 140 ? afterDot.y + 4 : afterDot.y - 12"
      :text-anchor="afterDot.x > 460 ? 'end' : 'start'"
      class="dot-label dot-label-accent"
    >
      {{
        isSaturated
          ? 'After ≥100% (saturated)'
          : `After ${(rhoAfter * 100).toFixed(1)}%`
      }}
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
        System utilization ρ
      </text>
      <text
        x="18"
        :y="(Y0 + Y1) / 2"
        text-anchor="middle"
        class="axis-title"
        :transform="`rotate(-90 18 ${(Y0 + Y1) / 2})`"
      >
        Relative queue wait ρ / (1 − ρ)
      </text>
    </g>
  </svg>
  <div class="sim-controls">
    <div class="sim-presets" role="group" aria-label="Typical demand regimes">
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
          <span>Baseline utilization ρ</span>
          <span class="slider-val">{{ rhoPct }}%</span>
        </span>
        <input
          v-model.number="rhoPct"
          type="range"
          min="30"
          max="88"
          step="1"
          aria-label="Baseline utilization"
        />
      </label>
      <label class="slider-item">
        <span class="slider-head">
          <span>Total fleet cut δ</span>
          <span class="slider-val">−{{ cutPct.toFixed(1) }}%</span>
        </span>
        <input
          v-model.number="cutPct"
          type="range"
          min="0"
          max="25"
          step="0.1"
          aria-label="Total fleet cut"
        />
      </label>
    </div>
    <div class="sim-metrics">
      <div class="metric-cell">
        <div class="metric-label">Idle buffer drop</div>
        <div class="metric-value">
          {{ isSaturated ? 'Depleted' : `−${(idleDrop * 100).toFixed(1)}%` }}
        </div>
      </div>
      <div class="metric-cell">
        <div class="metric-label">Empty-zone prob (λ₀=1)</div>
        <div class="metric-value">
          {{ (emptyProbBefore * 100).toFixed(1) }}% →
          {{ (emptyProbAfter * 100).toFixed(1) }}%
        </div>
      </div>
      <div class="metric-cell">
        <div class="metric-label">Nearest pickup distance</div>
        <div class="metric-value">
          {{ pickupMultiplier === null ? 'No idle' : `×${pickupMultiplier.toFixed(2)}` }}
        </div>
      </div>
      <div class="metric-cell">
        <div class="metric-label">Queue wait multiplier</div>
        <div class="metric-value metric-accent">
          {{ queueMultiplier === null ? 'Diverges (∞)' : `×${queueMultiplier.toFixed(2)}` }}
        </div>
      </div>
    </div>
  </div>
  <figcaption class="chart-caption">
    Figure 2: The queue wait factor ρ / (1 − ρ) turns sharply upward near saturation. Click "Rush hour 85%" to see the same −11.1% cut jump from a 1.29× off-peak bump to a 3.85× spike.
  </figcaption>
</figure>

Switch to "Rush hour 85%" and the cliff is hard to miss. Removing 11.1% of cars pushes utilization from 85% to 95.6%, just four points shy of full saturation. The wait factor leaps from 5.67 to 21.8—almost four times longer. In a rainy business district or rail hub already running above 89%, cutting a tenth of supply pushes arrival rate past service capacity altogether; the queue grows without bound until riders give up and head for the subway.

That is how a city-wide average can look only a few minutes slower while peak-hour riders feel like every car disappeared overnight.

## The wild goose chase: burning supply just to reach the rider

Standard queueing models carry one quiet assumption: a longer line does not make the server work slower. Twenty people queued outside a coffee shop do not turn a two-minute latte into a ten-minute latte.

Ride-hailing breaks that assumption. Because matching happens across physical space, congestion directly degrades each car's productive throughput.

In 2017, Juan Camilo Castillo, Dan Knoepfle, and E. Glen Weyl circulated a widely cited paper titled _Surge Pricing Solves the Wild Goose Chase_ (later published in _Management Science_ as [_Matching and Pricing in Ride Hailing: Wild Goose Chases and How to Solve Them_](https://doi.org/10.1287/mnsc.2022.00096)). They named this self-reinforcing failure mode the **wild goose chase**.

The loop is brutally simple. Once nearby idle cars run dry, the platform reaches two or three kilometers away to match a rider. A pickup that used to take three minutes now takes ten minutes of empty driving. During those ten minutes, that vehicle is neither carrying a fare-paying passenger nor sitting in the idle pool available for someone right next to it.

As a result, **effective capacity falls further even though the total online fleet on the dashboard has not dropped by a single car**. Fewer idle cars remain, so the next rider gets matched with an even farther driver, locking still more vehicles into unpaid en-route driving. Drivers earn less per hour and drift away from congested zones; riders balk at 15-minute ETAs and cancel mid-pickup, wasting miles already driven.

<figure class="chart-frame">
  <svg
    class="chart-svg"
    viewBox="0 0 640 300"
    role="img"
    aria-label="Wild goose chase feedback loop: fewer idle cars force distant dispatches, locking more cars in empty en-route pickups, which cuts effective throughput and leaves even fewer idle cars"
  >
    <defs>
      <marker
        id="wgc-arrow-en"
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
      <path d="M 430 48 Q 520 52 520 114" marker-end="url(#wgc-arrow-en)" />
      <path d="M 520 186 Q 520 248 436 254" marker-end="url(#wgc-arrow-en)" />
      <path d="M 204 254 Q 120 248 120 186" marker-end="url(#wgc-arrow-en)" />
      <path d="M 120 114 Q 120 52 208 48" marker-end="url(#wgc-arrow-en)" />
    </g>
    <g class="wgc-node">
      <rect x="215" y="20" width="210" height="54" rx="4" />
      <text x="320" y="43" text-anchor="middle" class="node-title">Idle cars thin out</text>
      <text x="320" y="61" text-anchor="middle" class="node-sub">Local buffer depleted</text>
    </g>
    <g class="wgc-node">
      <rect x="418" y="122" width="204" height="56" rx="4" />
      <text x="520" y="146" text-anchor="middle" class="node-title">Distant dispatch</text>
      <text x="520" y="164" text-anchor="middle" class="node-sub">Pickup scales as 1/√d</text>
    </g>
    <g class="wgc-node">
      <rect x="211" y="226" width="218" height="54" rx="4" />
      <text x="320" y="249" text-anchor="middle" class="node-title">Cars locked en route</text>
      <text x="320" y="267" text-anchor="middle" class="node-sub">Neither carrying nor idle</text>
    </g>
    <g class="wgc-node">
      <rect x="18" y="122" width="204" height="56" rx="4" />
      <text x="120" y="146" text-anchor="middle" class="node-title">Throughput drops</text>
      <text x="120" y="164" text-anchor="middle" class="node-sub">Lower pay, more cancels</text>
    </g>
    <g text-anchor="middle">
      <text x="320" y="145" class="center-title">Wild Goose Chase</text>
      <text x="320" y="165" class="center-sub">Fleet count flat; real supply falls</text>
    </g>
  </svg>
  <figcaption class="chart-caption">
    Figure 3: Self-reinforcing degradation in spatial matching—longer empty pickups consume the very capacity needed to clear demand.
  </figcaption>
</figure>

Anyone who has sat on a congested urban expressway has lived through the same phase transition. Traffic engineers map it in the [fundamental diagram of traffic flow](https://en.wikipedia.org/wiki/Fundamental_diagram_of_traffic_flow): once road density passes a critical point, speeds fall so steeply that actual vehicles per hour drop below the road's rated capacity. A minor fender-bender blocking one lane during rush hour can leave miles of gridlock lingering half an hour after the wreck is towed away. Near saturation, a small shock burns through the slack the system needs in order to recover.

## Why dashboards and lived experience talk past each other

Stack those four layers together, and it is easy to see why monitoring reports and street-level experience so often sound like two parallel worlds.

First, **they watch different variables**. Policy and platform dashboards track total stock and completed volume: fleet down just over ten percent, two million trips a day, 97% acceptance. A rider standing on a curb never interacts with total fleet; they only ever experience the idle slack within a few kilometers of their phone.

Second, **averages hide both the tail and the people who walked away**. Daily city-wide numbers blend quiet mid-afternoon hours with rainy Friday rush hours. A traveler arriving at Hongqiao Hub at 10 p.m., seeing dozens ahead in the queue, and closing the app to take the subway never shows up in the denominator of an "order acceptance rate." Nor does 97% acceptance distinguish between a three-minute pickup and an eighteen-minute wait.

Backend and operations engineers recognize this exact curve immediately. When average CPU utilization climbs from 70% to 85%, the dashboard still shows a calm line with 15% headroom left—yet P99 latency may already be shooting straight up. Once timeouts trigger client retries and worker threads fill up with half-abandoned requests, the service cascades into overload: a distributed-systems version of the wild goose chase.

Clearing out non-compliant vehicles comes with its own arguments around safety, market order, and licensed drivers' livelihoods, and short-term friction may well be an accepted cost of that transition. Still, the next time a headline says "total supply only dropped ten percent, so capacity is basically sufficient," it is worth asking one simple question first: how much slack did the system have to begin with, and did that ten percent come out of the total—or out of the buffer?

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
