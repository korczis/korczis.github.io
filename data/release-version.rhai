// What a commit raises the version by (rule project.version-is-released): "major", "minor", "patch"
// or "none". The highest answer since the last tag wins. `commit` has `kind` (feat, fix, ...; ""
// when the subject follows no convention), `scope`, `breaking` and `merge`.
fn level(commit) {
    if commit.breaking { return "major"; }
    // A merge carries commits that are asked themselves.
    if commit.merge { return "none"; }
    // The refresh moves the measured numbers several times a day; the commit beside the version names it.
    if commit.kind == "chore" && commit.scope == "data" { return "none"; }
    if commit.kind == "feat" { return "minor"; }
    "patch"
}
