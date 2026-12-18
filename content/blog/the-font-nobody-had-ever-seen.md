+++
title = "The font nobody had ever seen"
description = "A site named Inter first in its font list but never served it, so nobody saw it. Serving it properly took a third of the bytes and a tuned fallback."
date = "2026-12-04"
template = "post.html"

[taxonomies]
tags = ["Web", "CSS"]

[extra]
og_title = "The font nobody had ever seen"
og_image = "og/blog-the-font-nobody-had-ever-seen.png"
schema = "post"
terms = ["blog", "i18n", "playwright"]
keywords = ["Web", "Web fonts", "Font subsetting", "Layout shift", "Tomas Korcak"]
+++
The style sheet of [Sonic Playground](@/work/sonic-playground.md) started its font list with Inter. The design counts on Inter, and on a computer that has it installed, the pages looked exactly as intended.

The site never served the file. Every visitor without Inter on their own computer, which is nearly everyone, saw whatever the system offered next. Nothing was broken, there was no error, and no test noticed, because text in the wrong font is still text.

## Step one: serve it

The official variable font is a single file with all the weights, 352 kB compressed. Serving it is one rule in the style sheet and one line in the page that asks the browser to fetch it early.

That creates a new problem. Until the file arrives, the browser shows a fallback. Then it swaps, and since the two fonts have different widths, lines break elsewhere and the page jumps under the reader's eyes.

## Step two: a fallback with the same measurements

CSS lets you describe a local font with adjusted proportions. So there is now a font called "Inter Fallback", which is the Arial already on the computer, scaled to take up the room Inter will need:

```css
@font-face {
  font-family: "Inter Fallback";
  src: local("Arial");
  size-adjust: 106.71%;
  ascent-override: 90.78%;
  descent-override: 22.6%;
  line-gap-override: 0%;
}
```

The numbers are computed from the two font files, and the width from the site's own text, because an average over the alphabet is not an average over what people read here. With the font held back by a second and a half on purpose, the layout shift stayed at 0.0063. Anything under 0.1 counts as good.

## Step three: send only the letters you use

352 kB is a lot for the sake of looks. The full file knows Greek, Cyrillic, Vietnamese and dozens of stylistic variants. The site is in English and Czech.

The subset keeps Latin with all the Czech letters, punctuation, currencies and arrows. And then the part that is easy to get wrong: 44 further characters that the pages *actually show*. They were found by scanning the text of every built page. Song titles brought in things nobody would put on a list by hand, such as a Σ, the ọ in an artist's name, or two titles in Cyrillic.

| | Size |
| --- | --- |
| Full variable font | 352 240 bytes |
| Subset | 113 924 bytes |

About a third, with both variable axes, the kerning and the number styles still there.

## Proving that nothing is missing

A subset fails quietly. A missing letter is drawn in another font, and you see one odd character in one name on one page. So the check asks the browser itself: for every text element on the page, which font really drew these glyphs? On the home page it was more than sixteen thousand glyphs in each language, every one by Inter.

The question "which font is this?" has two answers: the one in the style sheet and the one on the screen. If you are the author of the design, your own computer is the worst place to look for the second. Try a machine that never had your fonts.

The two changes are [commit 1635d8f4](https://github.com/korczis/sonic-playground/commit/1635d8f4) and [commit 310ff5d9](https://github.com/korczis/sonic-playground/commit/310ff5d9).
