+++
title = "A test that can fail"
description = "State what must hold for every input, let the machine look for a counterexample, and prove that your test is able to fail before you trust it."
template = "lesson.html"
weight = 2

[extra]
og_title = "Lesson: a test that can fail, and one that never could"
og_image = "og/academy-property-that-bites.png"
schema = "lesson"
demo = "property"
minutes = 20
terms = ["javascript", "nodejs", "github-actions"]
keywords = ["Academy", "Tutorial", "Property-based testing", "Shrinking", "async await", "Test quality"]

[[extra.tasks]]
id = "silent"
ask = "Run the demonstration with the defect switched on and the await switched off. What does the test say, and what did the check find?"
answer = "The test passes, and the check found a counterexample. Both are true at once: the test ended before the check answered. This is the worst state a test can be in, because it reports safety."

[[extra.tasks]]
id = "seed"
ask = "Switch the await on and try several seeds. What changes and what stays the same?"
answer = "The first failing text changes. The smallest one always has one character more than the limit. Shrinking removes the accident of one run and leaves the boundary where the defect lives."

[[extra.tasks]]
id = "weak"
ask = "Someone corrects the function by returning an empty string. Does the property notice?"
answer = "No. An empty text is never too long. A property says what must hold, not everything you want, so add a second one: without its ellipsis, the answer is a beginning of the original text, and a text within the limit comes back unchanged."
+++
An example test asks: does this input give that output? You choose the input, so you test what you already thought of. A property asks something wider: **what holds for every input?** The machine then looks for one that breaks it.

This lesson has a second subject, and it is the more important one. The site you are reading had such tests, all of them green, and for a while none of them could fail. [The post about it](@/blog/the-property-nobody-waited-for.md) tells the story. Here you will reproduce it.

## What you will learn

- to state a property of a function in one sentence;
- to read a counterexample, and to know why it is so short;
- to prove that a test is able to fail.

## Step one: one sentence

Take a function that shortens a text for a preview. What must hold, whatever the text? *The result is never longer than the limit.* That sentence is the test. It contains no example, so it cannot hide behind a lucky one.

The defect in the demonstration is a real one that many people have written: cut the text at the limit, then add the ellipsis. The result is one character too long. An example with a short text would never show it.

## Step two: random inputs, small answers

A run makes many random texts and stops at the first that breaks the sentence. The raw failure is noise, a long line of random letters. So the runner *shrinks* it: it removes a character while the text still fails.

<!-- code: scripts/lib/demos.mjs :: export function property -->
```javascript
export function property(cut, { seed, runs, max = 20 }) {
  const next = random(seed);
  const fails = (text) => cut(text, max).length > max;
  for (let run = 1; run <= runs; run += 1) {
    let text = textOf(next);
    if (!fails(text)) continue;
    const first = text;
    while (fails(text.slice(0, -1))) text = text.slice(0, -1);
    return { ok: false, run, first, smallest: text, got: cut(text, max), max };
  }
  return { ok: true, run: runs, max };
}
```

[`scripts/lib/demos.mjs`](https://github.com/korczis/korczis.github.io/blob/master/scripts/lib/demos.mjs): `export function property`
<!-- /code -->

What remains sits exactly on the boundary, and usually names the defect by itself. The random numbers come from a seed. Write the seed into the report and anyone can repeat the failure.

This runner is small, so that you can read all of it. For real work take a library. The tests of this repository use [fast-check](https://fast-check.dev/), and the idea comes from [QuickCheck](https://hackage.haskell.org/package/QuickCheck), written for Haskell. Its [original paper](https://dl.acm.org/doi/10.1145/351240.351266) is still a good read.

## Step three: the test that waited for nothing

A check that works with files or a network answers later. In [JavaScript](@/glossary/javascript.md) it returns a promise, and a test has to wait for it with one word: `await`. Without that word nothing fails. The test ends, the runner prints a tick, and the check goes on alone.

<!-- code: scripts/lib/demos.mjs :: export async function report -->
```javascript
export async function report(cut, { awaited, ...options }) {
  const check = Promise.resolve().then(() => property(cut, options));
  if (!awaited) return { passed: true, found: await check };
  const found = await check;
  return { passed: found.ok, found };
}
```

[`scripts/lib/demos.mjs`](https://github.com/korczis/korczis.github.io/blob/master/scripts/lib/demos.mjs): `export async function report`
<!-- /code -->

Try all four combinations in the demonstration. Three of them tell the truth. The fourth has the defect, finds it, and still passes.

| The function | The test | What the check finds | What the test reports |
| --- | --- | --- | --- |
| is right | waits | nothing | passed |
| is right | does not wait | nothing | passed |
| has the defect | waits | a counterexample | failed |
| has the defect | does not wait | a counterexample | **passed** |

## Step four: test the test

How do you notice? Reading does not help, since a missing word is hard to see. Coverage does not help either, because every line did run. One thing helps: **give the test something it must refuse.**

Each of the files below holds a claim that is plainly false, and a test that demands its failure. If the runner ever stops waiting, that one goes red first:

```sh
node --test scripts/check-posts.mjs
node --test scripts/check-academy.mjs
node --test scripts/check-papers.mjs
```

The same habit works for any check. A linter gets a file with the mistake. A deployment gate gets a build that must not go out. A check you have never seen fail is only a hope.

## Where it breaks

- **A property that repeats the code.** If the test computes the answer in the same way, both are wrong together. State a consequence, not the algorithm.
- **Inputs that are too tame.** Random letters contain no emoji and no accents. Ask what your generator never makes.
- **A failure without a seed.** It cannot be repeated, so somebody will call it an accident.

## Where to go next

Random inputs find a counterexample; they never prove that there is none. For a small definition you can have the proof as well, and [the last lesson](@/academy/a-floor-you-can-prove.md) does it.
