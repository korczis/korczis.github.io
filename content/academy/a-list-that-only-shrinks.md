+++
title = "A list that only shrinks"
description = "Bring a strict rule to a project that breaks it in a hundred places: tolerate the old debt by name, refuse every new one, and keep daily data out of the list."
template = "lesson.html"
weight = 4

[extra]
og_title = "Lesson: a strict rule for an old project, from the first day"
og_image = "og/academy-a-list-that-only-shrinks.png"
schema = "lesson"
demo = "ratchet"
minutes = 15
terms = ["javascript", "github-actions", "policy-as-code"]
keywords = ["Academy", "Tutorial", "Baseline", "Technical debt", "Quality gate", "Continuous integration"]

[[extra.tasks]]
id = "gone"
ask = "The demonstration opens with a refusal, although nothing new was found. Why does the gate mind an entry that nobody finds any more?"
answer = "Because it is an excuse waiting to be used. If the same defect came back next month, the list would let it through. Once the defect is gone, its entry has to go with it."

[[extra.tasks]]
id = "write"
ask = "Add a line to the left side and press the button that writes the list back. Does that make the gate pass?"
answer = "No. Writing back keeps only what the list held before and the gate still finds. The new finding stays refused, so the way to a green result is to correct it, not to record it."

[[extra.tasks]]
id = "data"
ask = "Each line under cards is a name from a list that is refreshed every night. What happens on the night one name leaves?"
answer = "The gate refuses a build in which nobody changed any code. The entry depends on data, and data changes by itself. Correct what produces those findings, so that no such name needs to be in the list."
+++
You have a good rule and an old project. The check finds a hundred places that break it. Correct them all first, and the rule arrives in half a year. Switch the check to warnings, and nobody reads them. There is a third way, and it works from the first day: **write the hundred down, tolerate exactly those, and refuse everything else.**

Such a list is often called a baseline. Its idea fits in one sentence. It may get shorter and never longer.

## What you will learn

- to introduce a strict rule without stopping the work;
- to see why an entry that is no longer needed must be refused too;
- to recognise a finding that must never be put in such a list.

## Step one: two lists, two refusals

The gate has what it finds now and what it tolerates. Comparing them gives two differences, and both are failures.

<!-- code: scripts/lib/demos.mjs :: export function ratchet -->
```javascript
export function ratchet(found, tolerated) {
  const added = found.filter((x) => !tolerated.includes(x));
  const stale = tolerated.filter((x) => !found.includes(x));
  return { ok: !added.length && !stale.length, added, stale };
}
```

[`scripts/lib/demos.mjs`](https://github.com/korczis/korczis.github.io/blob/master/scripts/lib/demos.mjs): `export function ratchet`
<!-- /code -->

The first difference is plain: somebody broke the rule in a new place. The second surprises people. Why should a build fail because something got *better*? Because the entry that stays behind is a permission. The next person who makes the same mistake in the same place will be excused by it, and no one will know.

## Step two: a way back that cannot cheat

Nobody wants to edit such a list by hand, so a command writes it. That command is the weak point. If it simply saves what the gate finds now, then one run turns every new defect into a tolerated one, and the rule is over.

<!-- code: scripts/lib/demos.mjs :: export const shrink -->
```javascript
export const shrink = (found, tolerated) => tolerated.filter((x) => found.includes(x));
```

[`scripts/lib/demos.mjs`](https://github.com/korczis/korczis.github.io/blob/master/scripts/lib/demos.mjs): `export const shrink`
<!-- /code -->

It keeps what the list held before and is still found. A property states it for any two lists: nothing new ever enters, writing twice changes nothing, and what was refused stays refused. You met such sentences in [the second lesson](@/academy/property-that-bites.md).

```sh
node --test scripts/check-academy.mjs
```

## Step three: what must not be in the list

Now the mistake that made this lesson. [Another public site of mine](https://korczis.github.io/homenet-public/) has a gate against names that are shown without a link. Its list held 108 entries, and 35 of them were names of repositories on one page. That page is filled from data which a job refreshes every morning.

On 20 December one repository left the data. Its entry was found no more, the gate did what step one says, and the site stopped deploying. No code had changed. The gate was right, the list was wrong: **it contained data.**

| An entry names | It changes when | Does it belong in the list? |
| --- | --- | --- |
| a place in the code | a person edits that place | yes |
| a value from daily data | the data changes, at night, by itself | no |
| one thing out of many made by the same template | a new thing is added | no, correct the template |

Deleting the one stale line would have helped until the next change. The correction was in the template: the name on every card became a link, and so did the headings that each machine's page repeats. The list fell from 108 entries to 38, and neither fresh data nor a new machine can break it that way again.

## Step four: put it into your project

1. Let the check print its findings one per line, sorted, without line numbers. A line number moves with every edit above it.
2. Save them once as the list, and read it. Entries that repeat with a different name point to one template.
3. Refuse both differences in [continuous integration](@/glossary/github-actions.md), and print the lines.
4. Give the check a build it must refuse, and see it refuse.

The same shape exists in ready tools. ESLint has [bulk suppressions](https://eslint.org/docs/latest/use/suppressions), and PHPStan has [the baseline](https://phpstan.org/user-guide/baseline). Read how each treats an entry that is no longer found, because that is where they differ.

This site uses the idea for [links between its pages](https://github.com/korczis/korczis.github.io/blob/master/scripts/link-graph.mjs): an exception needs a written reason, and one that is no longer needed fails the build. Its list is empty today.

## Where it breaks

- **It hides the size of the debt.** A green result says nothing about a hundred tolerated defects. Print their number on every run.
- **It can stand still for years.** Nothing forces the list to get shorter. When you touch a file, correct its entries too.
- **It is wrong for danger.** A leaked password or a hole in security is not a debt to pay later. Such findings are corrected before the rule starts.

## Where to go next

Look at one check in your project that only warns. Count its findings, group them by what produced them, and see how many templates stand behind the number. Usually it is far fewer than you feared.
