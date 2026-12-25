+++
title = "A picture nobody draws"
description = "Turn a text into its own picture: read its diagram, table or code, draw it as SVG and refuse a picture that no longer matches the words."
template = "lesson.html"
weight = 1

[extra]
og_title = "Lesson: a picture nobody draws, made from the text it stands beside"
og_image = "og/academy-picture-from-text.png"
schema = "lesson"
demo = "picture"
minutes = 20
terms = ["markdown", "mermaid", "open-graph", "nodejs", "javascript"]
keywords = ["Academy", "Tutorial", "SVG", "Open Graph image", "Markdown", "Derived content"]

[[extra.tasks]]
id = "swap"
ask = "In the demonstration, turn the table's numbers into words. What does the picture become, and why?"
answer = "Bars become pairs. A column of words has no length to draw, so the table is shown as what stands beside what. The choice is made in one function, and the text alone decides it."

[[extra.tasks]]
id = "richest"
ask = "Add a flowchart in a mermaid block under the table. Which of the two is drawn?"
answer = "The flowchart. The order is fixed: a flowchart, a table with numbers, another table, code, and last the outline of the headings. A fixed order means the same text always gets the same picture."

[[extra.tasks]]
id = "twins"
ask = "Two posts carry the same table. What should the build do?"
answer = "Refuse them by name. A picture that two posts share tells a reader nothing about either. The gate compares the figures, not the files, so a different colour does not hide a twin."
+++
A shared link shows a picture before it shows a word. Most sites use one picture for everything, or ask an author to make one for each page. The first says nothing. The second is forgotten after the third edit, and then the picture contradicts the text.

There is a third way. The text already holds a figure: a diagram, a table, a piece of code, at least a list of headings. This lesson takes that figure out and draws it.

## What you will build

A function that takes [Markdown](@/glossary/markdown.md) and answers an [SVG](https://developer.mozilla.org/en-US/docs/Web/SVG), and a check that refuses a stale one. Every post of [this blog](@/blog/_index.md) goes through the same code. So does the demonstration above: it is the module the build runs, bundled for the browser.

## Step one: choose the figure

Look for the richest thing the text contains, in one fixed order. No setting in the front matter, no exception list. An author who wants another picture changes the text.

<!-- code: scripts/lib/post-art.mjs :: export function figureOf -->
```javascript
export function figureOf(body, { lang = 'en', title = '', intro = title } = {}) {
  const { fences, tables, sections } = blocks(body);
  // The first flowchart short enough to read at a glance, else the first.
  const flows = fences.filter((f) => f.info === 'mermaid').map(flow).filter(Boolean);
  if (flows.length) return flows.find((f) => layout(f.graph).layers <= LAYERS) ?? flows[0];
  const read = tables.map((rows) => table(rows, lang)).filter(Boolean);
  const chosen = read.find((t) => t.kind === 'bars') ?? read[0];
  if (chosen) return chosen;
  const code = fences.find((f) => !['mermaid', 'viz'].includes(f.info) && f.lines.some((l) => l.trim()));
  if (code) return { kind: 'code', title: code.section || title, lines: code.lines.map((l) => l.replace(/\t/g, '  ').trimEnd()) };
  const named = sections.filter((s) => s.title || s.words).map((s) => ({ ...s, title: s.title || intro }));
  return { kind: 'outline', title, sections: (named.length ? named : [{ title: intro, words: 0 }]).slice(0, ROWS + 1) };
}
```

[`scripts/lib/post-art.mjs`](https://github.com/korczis/korczis.github.io/blob/master/scripts/lib/post-art.mjs): `export function figureOf`
<!-- /code -->

The function returns data, not a drawing. A figure of kind `bars` holds labels and values. That matters twice later: the same data gives the picture's text alternative, and two posts can be compared by what they say.

## Step two: say it in words

A picture without a text alternative is missing for anyone who cannot see it, and [the guideline](https://www.w3.org/WAI/tutorials/images/) is clear that the alternative carries the same information. Here nobody writes it. It is read from the same figure, so it cannot drift from the drawing.

<!-- code: scripts/lib/post-art.mjs :: export function describe -->
```javascript
export function describe(figure) {
  const items = {
    flow: () => figure.graph.nodes.map((n) => plain(n.label)),
    bars: () => figure.labels.map((l, i) => `${l}: ${figure.series.map((s) => s.values[i].text).join(' / ')}`),
    pairs: () => figure.rows.map(([a, b]) => `${a}: ${b}`),
    code: () => figure.lines.filter((l) => l.trim()),
    outline: () => figure.sections.map((s) => s.title),
  }[figure.kind]();
  return { kind: figure.kind, title: figure.title, n: items.length, items };
}
```

[`scripts/lib/post-art.mjs`](https://github.com/korczis/korczis.github.io/blob/master/scripts/lib/post-art.mjs): `export function describe`
<!-- /code -->

## Step three: draw it

Drawing is arithmetic. The longest bar takes the width that is left after its label, and the text takes the largest size at which all of it fits. SVG needs no canvas and no browser, so [Node.js](@/glossary/nodejs.md) writes it during the build.

One rule holds everything together: **escape every character that came from the text**. A title with a `<` in it would otherwise end the drawing, and a hostile one could do more. The demonstration goes one step further and shows the result as an image, where a script never runs.

## Step four: refuse the stale one

A generated file that is committed can be forgotten. So the build has a second mode that writes nothing. It draws every picture again and compares.

Run it yourself:

```sh
npm run posts
node scripts/build-posts.mjs --check
```

Change one number in a post, run only the second command, and it names the file. The check runs before every push and again before every deployment. A post cannot go out with yesterday's picture.

## Where it breaks

- **A figure too large for its box.** A long flowchart shrinks until nobody can read it. The code prefers the first flowchart that is short enough, and takes a long one only when there is no other.
- **Fonts.** A server without the font you measured with moves every word. Measure with a table of widths in the repository, not with what the machine happens to have.
- **Two languages.** The Czech post has its own table, so it gets its own picture. Pictures are made per text, never per topic.

## Where to go next

The finished picture is only as good as the check behind it, and a check can pass without testing anything. That happened here, and [the next lesson](@/academy/property-that-bites.md) shows how. The specification of the preview tags is short and worth reading once: [the Open Graph protocol](https://ogp.me/).
