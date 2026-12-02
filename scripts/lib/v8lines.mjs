// V8 coverage to lines, shared by the browser audit (scripts/audit-ui.mjs --coverage, the Chrome
// DevTools Protocol's Profiler.takePreciseCoverage) and scripts/coverage.mjs (Node's own
// NODE_V8_COVERAGE files). Both hand over V8's ScriptCoverage: functions, each with ranges whose
// first is the whole function and the rest its blocks, nested ranges after the ranges that hold
// them. Painting the ranges in that order leaves every character with the count of the innermost
// range around it, which is what "executed" means for that character.

// Per character: -1 outside every range, 0 never executed, 1 executed. `into` (a painting of the
// same source) is painted over, so one script's readings from many pages or processes merge.
export function paint(source, functions, into = null) {
  const state = new Int8Array(source.length).fill(-1);
  for (const fn of functions) {
    for (const r of fn.ranges) {
      state.fill(r.count > 0 ? 1 : 0, Math.max(0, r.startOffset), Math.min(r.endOffset, source.length));
    }
  }
  return into ? merge(into, state) : state;
}

// Two paintings of the same source merged: executed anywhere is executed.
export function merge(into, from) {
  for (let i = 0; i < into.length && i < from.length; i += 1) if (from[i] > into[i]) into[i] = from[i];
  return into;
}

// A line with nothing to execute: blank, a comment, or only punctuation.
export const INERT = /^\s*(?:$|\/\/|\/\*|\*|[{}()[\];,]+\s*$)/;

// The lines (1-based) a painting says ran and the lines it says never ran. A line is covered when
// any of its characters ran: a statement on it executed.
export function lines(source, state) {
  const covered = [];
  const uncovered = [];
  let at = 0;
  source.split('\n').forEach((text, i) => {
    if (!INERT.test(text)) {
      let seen = false;
      let ran = false;
      for (let k = 0; k < text.length && !ran; k += 1) {
        if (/\s/.test(text[k]) || state[at + k] === -1) continue;
        seen = true;
        ran = state[at + k] === 1;
      }
      if (ran) covered.push(i + 1);
      else if (seen) uncovered.push(i + 1);
    }
    at += text.length + 1;
  });
  return { covered, uncovered };
}

// The length of the source V8 measured: the end of the widest range (a module's own function spans
// its whole source). A reading whose length differs from the file on disk is of another version.
export const measuredLength = (functions) => Math.max(0, ...functions.flatMap((f) => f.ranges.map((r) => r.endOffset)));
