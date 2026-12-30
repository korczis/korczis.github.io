/-!
# What a raised version guarantees

The definitions of `src/lib.rs`: a level (0 none, 1 patch, 2 minor, 3 major) raises a version, and the
level of a landing is the highest of its commits'. Proved, with no `sorry` and no axiom beyond Lean's own:
- `none_keeps`: a landing that raises nothing keeps the version.
- `raised_is_newer`: any other level gives a version that stands after the old one.
- `no_commit_is_understated`: no commit asks for more than the landing's level.

Not proved: that the Rust code computes these definitions. The tests in `tests/` check the same
statements on generated versions.
-/
namespace ReleaseVersion

structure Version where
  major : Nat
  minor : Nat
  patch : Nat

def raised (v : Version) : Nat → Version
  | 0 => v
  | 1 => ⟨v.major, v.minor, v.patch + 1⟩
  | 2 => ⟨v.major, v.minor + 1, 0⟩
  | _ => ⟨v.major + 1, 0, 0⟩

def older (a b : Version) : Prop :=
  a.major < b.major ∨ (a.major = b.major ∧
    (a.minor < b.minor ∨ (a.minor = b.minor ∧ a.patch < b.patch)))

def highest (levels : List Nat) : Nat := levels.foldr max 0

theorem none_keeps (v : Version) : raised v 0 = v := rfl

theorem raised_is_newer (v : Version) (level : Nat) (h : level ≠ 0) : older v (raised v level) := by
  match level with
  | 0 => exact absurd rfl h
  | 1 => simp [older, raised]
  | 2 => simp [older, raised]
  | n + 3 => simp [older, raised]

theorem no_commit_is_understated (levels : List Nat) : ∀ l ∈ levels, l ≤ highest levels := by
  induction levels with
  | nil => intro l h; cases h
  | cons a rest ih =>
    intro l h
    simp only [highest, List.foldr_cons]
    cases h with
    | head => exact Nat.le_max_left _ _
    | tail _ h => exact Nat.le_trans (ih l h) (Nat.le_max_right _ _)

end ReleaseVersion
