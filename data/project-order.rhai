// The order of the projects on every page (rule project.projects-ordered), by the owner's order of
// 2026-12-30: the most finished and most interesting first, the ones that divide readers last.
// crates/project-order reads it; scripts/build-order.mjs measures the facts it is given.

// What a project earns.
fn points(p) {
    let sum = 0.0;
    // Finished: it runs, a browser check guards its production, its rules are written down, and the
    // reader of its dossier could verify the claims.
    if p.live { sum += 2.0; }
    if p.verified { sum += 3.0; }
    if p.supervised { sum += 1.0; }
    if p.confident { sum += 1.0; }
    // Interesting: the owner's choices, what its dossier found worth telling, and the posts about it.
    if p.featured { sum += 4.0; }
    if p.selected { sum += 2.0; }
    if p.spotlight { sum += 2.0; }
    sum += 0.5 * p.highlights;
    sum += if p.posts > 6 { 6.0 } else { 1.0 * p.posts };
    sum
}

// After every other project, in every list, also in lists by date: name -> why.
fn last() {
    #{
        "kompendium-epistemicke-anihilace": "a book on manipulation",
        "prismatic-flipperzero": "the same book on a device known for radio attacks",
        "the-psycho": "manipulation patterns",
        "masscan": "a port scanner",
        "weaponized": "a penetration testing tool",
        "osint-case-ratcliffe-moscow-2026": "politics and a named official",
        "vomaste.cz": "public-interest cases on named subjects",
    }
}
