// Moving things into the order crates/project-order computes (rule project.projects-ordered).

// The [[table]] blocks of a TOML text in the order of `names`; every byte outside the blocks and
// inside each one is kept. A block ends at the next table or at the end of the text.
export function reorder(text, table, names) {
  const parts = text.split(/^(?=\[)/m);
  const at = parts.flatMap((p, i) => (p.startsWith(`[[${table}]]`) ? [i] : []));
  // What follows a block, blank lines and a comment on the next table, stays where it is.
  const cut = at.map((i) => parts[i].match(/^([\s\S]*?\S)(\s*(?:\n\n#[\s\S]*)?)$/).slice(1));
  const body = new Map(cut.map(([block]) => [block.match(/^repo = "([^"]+)"/m)[1], block]));
  const order = names.filter((n) => body.has(n));
  if (order.length !== at.length) throw new Error(`[[${table}]] names a project the order does not hold, or one twice`);
  at.forEach((i, n) => { parts[i] = body.get(order[n]) + cut[n][1]; });
  return parts.join('');
}

// A list by date keeps its order; only the projects that stand last go after the rest.
export const lastAfter = (rows, last, name = (r) => r.name) => [
  ...rows.filter((r) => !(name(r) in last)), ...rows.filter((r) => name(r) in last),
];
