// The depth laboratory of /quality/ (Alpine.js, x-data="pageDepth"): measures any page of this site
// in the reader's browser with the code the gate runs (crates/page-depth as WebAssembly) and judges
// it by the policy in Rhai, which the reader may change. The module, the policy and the table of
// every page's own text (depth.json, written by the build) load on the first measurement.
document.addEventListener('alpine:init', () => {
  const PARTS = ['words', 'own', 'sections', 'sources', 'figures'];
  let core = null;

  // One request through the module's plain memory: JSON in, JSON out. The answer is an address and
  // a length, written where the first argument points.
  function ask({ alloc, free, measure_page: measure, memory }, request) {
    const bytes = new TextEncoder().encode(JSON.stringify(request));
    const at = alloc(bytes.length);
    new Uint8Array(memory.buffer).set(bytes, at);
    const slot = alloc(8);
    measure(slot, at, bytes.length);
    const [from, length] = new Uint32Array(memory.buffer.slice(slot, slot + 8));
    const answer = JSON.parse(new TextDecoder().decode(new Uint8Array(memory.buffer, from, length)));
    free(at, bytes.length);
    free(slot, 8);
    free(from, length);
    return answer;
  }

  Alpine.data('pageDepth', () => ({
    path: '',
    policy: '',
    busy: false,
    error: '',
    result: null,
    ms: 0,

    async load(base) {
      const get = async (name) => {
        const r = await fetch(new URL(name, base));
        if (!r.ok) throw new Error(`${name}: ${r.status}`);
        return r;
      };
      const [wasm, policy, pages] = await Promise.all([get('wasm/page-depth.wasm'), get('wasm/page-depth.rhai'), get('depth.json')]);
      const { instance } = await WebAssembly.instantiate(await wasm.arrayBuffer(), {});
      if (!this.policy) this.policy = await policy.text();
      core = { exports: instance.exports, pages: await pages.json() };
    },

    async measure() {
      this.busy = true;
      this.error = '';
      this.result = null;
      try {
        // Read from where this page is served; judged under the address the site was built for.
        const base = new URL('/', window.location.href).href;
        const site = `${this.$root.dataset.base}/`;
        if (!core) await this.load(base);
        const url = new URL((this.path.trim() || this.$root.dataset.first).replace(site, '/'), base);
        if (!url.href.startsWith(base) || !(url.pathname in core.pages)) throw new Error(this.$root.dataset.unknown);
        const page = await fetch(url);
        const html = await page.text();
        const start = performance.now();
        const answer = ask(core.exports, {
          path: url.pathname, lang: url.pathname.startsWith('/cs/') ? 'cs' : 'en', own: core.pages[url.pathname], site, html, policy: this.policy,
        });
        this.ms = performance.now() - start;
        if (answer.error) throw new Error(answer.error);
        this.result = answer;
      } catch (e) {
        this.error = e.message;
      } finally {
        this.busy = false;
      }
    },

    // The parts as rows: what the page has, its floor, and how full its bar is (twice the floor is full).
    get rows() {
      return PARTS.map((id) => {
        const floor = this.result?.floors[id] ?? 0;
        const has = this.result?.[id] ?? 0;
        return { id, has, floor, ok: has >= floor, width: `${floor ? Math.min(100, (50 * has) / floor) : 100}%` };
      });
    },
  }));
});
