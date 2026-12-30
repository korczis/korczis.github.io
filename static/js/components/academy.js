// The academy's demonstrations (Alpine.js; templates/partials/academy-demo.html). What they compute is
// scripts/lib/demos.mjs, bundled as KorczisDemos and loaded with the first use.
document.addEventListener('alpine:init', () => {
  const demos = () => window.KorczisHub.lib('demos').then(() => window.KorczisDemos);

  // The reader's text as the picture a post with that text would get. The picture is shown as an
  // image, so nothing in the text can run.
  Alpine.data('pictureDemo', () => ({
    text: '',
    src: '',
    alt: '',
    kind: '',

    init() {
      this.text = this.$refs.sample.content.textContent.trim();
      this.$watch('text', () => this.draw());
      this.draw();
    },

    async draw() {
      const { pictureOf } = await demos();
      const { svg, alt, kind } = pictureOf(this.text, { lang: document.documentElement.lang, title: this.$root.dataset.title });
      this.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
      this.alt = alt;
      this.kind = kind;
    },
  }));

  // A gate's findings against the list it tolerates; the list can be written back, only shorter.
  Alpine.data('ratchetDemo', () => ({
    found: 'about: Contact\ncards: algoglyph\ncards: maze-rs',
    tolerated: 'about: Contact\ncards: algoglyph\ncards: gists-search\ncards: maze-rs',
    result: null,

    init() {
      this.$watch('found', () => this.judge());
      this.$watch('tolerated', () => this.judge());
      this.judge();
    },

    async judge() {
      const { entries, ratchet } = await demos();
      this.result = ratchet(entries(this.found), entries(this.tolerated));
    },

    async write() {
      const { entries, shrink } = await demos();
      this.tolerated = shrink(entries(this.found), entries(this.tolerated)).join('\n');
    },
  }));

  // A property run on random texts, with a defect and a missing await to switch on.
  Alpine.data('propertyDemo', () => ({
    wrong: true,
    awaited: false,
    seed: 20261225,
    result: null,

    async run() {
      const { CUTS, report } = await demos();
      this.result = await report(CUTS[this.wrong ? 'wrong' : 'right'], { awaited: this.awaited, seed: Number(this.seed), runs: 1000 });
    },
  }));
});
