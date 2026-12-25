// One request to the Rust core as WebAssembly (crates/page-depth/src/wasm.rs), through its plain
// memory: JSON in, JSON out. static/js/components/page-depth.js does the same in the browser.
export function ask({ alloc, free, measure_page: measure, memory }, request) {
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
