---
title: The Internalized Reward Function
date: 2026-12-21
tags:
  - Essay
  - Psychology
  - AI
  - Independent Thinking
description: From Yanyan Jiang's slide on a life chained together with &&, why reward hacking is nearly unavoidable and how external scoring rules slowly turn into our own values.
outline: deep
aside: true
---

# The Internalized Reward Function

<!-- DESC SEP -->

From Yanyan Jiang's slide on a life chained together with &&, why reward hacking is nearly unavoidable and how external scoring rules slowly turn into our own values.

<!-- DESC SEP -->

While reading Lecture 17, [*Human Factors in Software Engineering*](https://jyywiki.cn/GSE/2026/slides17.html), from Yanyan Jiang's [*Generative Software Engineering*](https://jyywiki.cn/GSE/2026/) course, I stopped on slide 28. A few blunt lines caught my eye:

> The "zero-risk" preference of Chinese exam-takers: is life chained together with `&&`?
>
> - Didn't do well on the Gaokao = game over
> - Majored in humanities and didn't go to grad school or pass the civil service exam = game over
> - Majored in CS and didn't land a big-tech job = game over
> - Didn't find a partner = game over
> - ...
>
> Even when picking a job, you build yourself a blame-routing mechanism:
>
> - Laid off from a big-tech company. Your parents say, "Ah, the market is rough this year."
> - Laid off from a startup. Your parents say, "Told you so!"

Follow that slide one step further and a harder pattern comes into view. Growing up inside a system like this makes **reward hacking** almost unavoidable. Worse, people do not merely game an external reward function; over time, they internalize it as their own set of values.

## Why reward hacking is so hard to avoid

In reinforcement learning, Dario Amodei and his co-authors catalogued this failure mode in their 2016 paper [*Concrete Problems in AI Safety*](https://arxiv.org/abs/1606.06565). **Reward hacking** happens when an agent sidesteps what the designer actually meant and exploits loopholes in the reward function itself.

The most famous example comes from OpenAI's 2016 demo on the boat-racing game [*CoastRunners*](https://openai.com/index/faulty-reward-functions/). The designers wanted the boat to finish the race quickly, so they placed green turbo targets along the course that awarded points when hit. The agent soon noticed it never needed to cross the finish line. It drove in a tight loop inside a small lagoon, ramming the same three respawning targets over and over, catching fire along the way, and racking up a higher score than it ever would have by actually finishing the race.

Human institutions run into the same problem under an older name: [Goodhart's law](https://en.wikipedia.org/wiki/Goodhart%27s_law). Anthropologist Marilyn Strathern gave it its most widely quoted phrasing in 1997: **when a measure becomes a target, it ceases to be a good measure.**

Knowing the law does not let you opt out of it. Two slides earlier, on slide 26, Yanyan Jiang put his finger on the practical constraint: **a manager's context window is finite.**

There are too many people, and screening is expensive. Admissions offices cannot read the full life story of every applicant, and hiring teams cannot spend six months watching a new graduate solve real problems. So test scores, class ranks, university tiers, and big-tech brand names stand in as low-bandwidth proxies for whether someone can do the work.

Inside a high-stakes, low-tolerance proxy system, optimizing for the proxy—drilling past exam patterns, picking easy-A electives to protect a GPA, chasing a recognizable internship name for a resume—is a rational adaptation. When the shared assumption treats life as a single `&&` expression where one `false` short-circuits everything, very few people can afford to ignore the rubric.

The job-choice example on slide 28 follows the exact same logic. Getting laid off from a big-tech company and getting laid off from a startup leave you equally unemployed. The difference is that big tech is the socially recognized textbook answer. When you pick the textbook answer and still lose points, the fault goes to "the market this year." When you go off-rubric and stumble, you hear "told you so."

Blame routing is just a way of proving to the grading system that you followed the reward function to the letter, so the bad outcome is not on you.

## Algorithms stop at the score; people move the rubric into their heads

If the story ended at gaming metrics to clear a gate, it would be easy enough to manage. You graduate, land the offer, get past the filter, and put the test-taking habits away.

Here is where humans diverge from algorithms. The boat in *CoastRunners* has no values. Turn off its reward function and it does not feel lost or lie awake at night; it simply stops updating its weights. After twenty-plus years of dense reinforcement learning, a person does not uninstall the external reward function on graduation day. It settles into taste, judgment, and moral intuition.

Two classic lines of research in psychology trace how this happens.

In 1973, Mark Lepper, David Greene, and Richard Nisbett ran a drawing study that gave us the [overjustification effect](https://doi.org/10.1037/h0035519). They took preschool children who already liked drawing with felt-tip markers and promised one group a "Good Player" certificate with a gold star if they drew. Once the reward was removed, those children spent noticeably less of their free time drawing than before, and their drawings grew sloppier. When an external reward is loud enough, people rewrite the reason for their own behavior—"I must be doing this for the prize"—and the quieter intrinsic interest fades behind it.

Later, Edward Deci and Richard Ryan mapped how external rules move inward in [Self-Determination Theory](https://doi.org/10.1037/0003-066X.55.1.68). Between purely external regulation (acting only for outside rewards or to avoid punishment) and integrated regulation (acting from values you genuinely own) sits an uneasy middle ground they called **introjected regulation**.

At that stage, the rule has moved inside your head. Nobody needs to nag or grade you anymore; you wind yourself up to avoid guilt, shame, and the feeling of falling behind.

As a child, your parents want high scores and a seat in the top class. As an adult, even after your parents stop interfering in your decisions, you still go looking for the next exam: graduate school, the civil service, big-tech levels, total compensation numbers, a timeline for buying an apartment and getting married before thirty. Even hobbies meant for blowing off steam quietly sprout leaderboards. Running turns into pace targets and marathon finisher certificates; reading becomes an annual book count; learning a new skill starts by searching for a "must-learn roadmap."

We think we are building a life, when half the time we are just renewing our subscription to a scoring rubric.

## When life finally becomes an open-ended question

People often assume anxiety comes from having no choices. For someone raised on standard answers, the sharpest disorientation often arrives the moment the choices finally open up.

As long as there is a syllabus, a question bank, and a clear promotion ladder, the grind may be exhausting, yet it feels oddly steady. You know which direction adds points and what counts as passing.

Then the exams stop, and life flattens into an open-ended prompt. Which city to live in, what field to work in, whether to leave a respectable job that leaves you cold, what to do with three unscheduled hours after work—none of these come with an answer key or a grader. The panic that rises in that silence feels a lot like weightlessness when a reward signal suddenly drops to zero. You are standing on flat ground, free to walk in any direction, and precisely because there is no gradient to climb, every step feels unsteady.

That is also why this slide sits inside a software engineering course. Turn from slide 28 to slide 29, and Yanyan Jiang moves straight to AI.

The classic promise of a well-trained exam-taker used to be: "Write down the requirements and the acceptance criteria clearly, and I guarantee I'll deliver the code." Today, AI agents are applying for the exact same role. Whenever the spec is clear, the test suite is ready, and the score can be measured, models trained by reinforcement learning are tireless executors of standard answers.

Deciding which problem is worth solving, making a plan under incomplete information, and owning the fallout of a decision that fits no template—those ungraded parts are the ones that refuse to be outsourced. Relying on a 95 out of 100 on someone else's exam for safety is turning into a riskier bet than it used to be.

## After twenty years of reinforcement learning

Comparing people to reinforcement learning agents is, of course, only a lens. Human beings are more than a set of weights. Even inside the strictest exam culture, people keep hold of stubborn, unexplainable interests, or wake up one afternoon thinking the whole ranking game is absurd. Proxy screening is not unique to China either; wherever resources are scarce and evaluation is costly, admissions and hiring grow similar shortcuts. Ours simply ran longer and with less margin for error, so the reflex was drilled in deeper.

After more than twenty years of reinforcement learning, it is hard to expect someone to suddenly step into freedom and know right away what they genuinely want.

External signals have been shouting for two decades, drowning out preferences that were quiet to begin with. Rushing to invent a grand "life mission" rarely helps; that starts to sound like one more high-stakes exam you are supposed to ace.

Maybe it has to begin somewhere smaller. The next time that familiar panic shows up, pause and ask whether the problem itself is urgent, or whether your hands just feel empty without a rubric. Give yourself room now and then to do something with no ranking, no certificate, and no need to prove to anyone that you picked the right option. Only after the outside scoring grows quieter does your own faint signal have a chance of being heard again.
