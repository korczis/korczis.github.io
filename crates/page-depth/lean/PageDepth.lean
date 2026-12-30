/-!
# What `own` in crates/page-depth can and cannot be raised by

The definition of `src/lib.rs` over any alphabet: a run is `k` neighbouring words, a run is shared
by the pages that contain it, and a word of a page is its own when a run covers it and no run over it
stands on more than `s` pages.

Proved, with no `sorry` and no axiom beyond Lean's own:
- `own_le_words`: a page has no more words of its own than words.
- `repeated_run_is_worth_nothing`: no word of a run on more than `s` pages counts, whatever stands
  around the run.
- `padding_is_worth_nothing`: when every run of a page stands on more than `s` pages, it has none.
- `own_antitone`: a page added to the site never raises `own` of a page that was there.

Not proved: that the Rust code computes this definition. The property tests in `tests/` compare it
with a direct transcription of the definition instead.
-/
namespace PageDepth

variable {α : Type} [DecidableEq α]

/-- The run of `k` words that starts at each position. -/
def runs (k : Nat) (page : List α) : List (Nat × List α) :=
  (List.range (page.length + 1 - k)).map fun i => (i, (page.drop i).take k)

/-- How many pages of the site contain the run. -/
def shared (k : Nat) (site : List (List α)) (r : List α) : Nat :=
  site.countP fun page => (runs k page).any fun x => decide (x.2 = r)

/-- Runs cover the word at `j`, and none of them stands on more than `s` pages. -/
def isOwn (k s : Nat) (site : List (List α)) (page : List α) (j : Nat) : Bool :=
  ((runs k page).any fun x => decide (x.1 ≤ j ∧ j < x.1 + k)) &&
    (runs k page).all fun x => decide (x.1 ≤ j ∧ j < x.1 + k → shared k site x.2 ≤ s)

def own (k s : Nat) (site : List (List α)) (page : List α) : Nat :=
  (List.range page.length).countP (isOwn k s site page)

theorem own_le_words (k s : Nat) (site : List (List α)) (page : List α) :
    own k s site page ≤ page.length := by
  have h := List.countP_le_length (p := isOwn k s site page) (l := List.range page.length)
  simpa [own] using h

theorem repeated_run_is_worth_nothing (k s : Nat) (site : List (List α)) (page : List α)
    (x : Nat × List α) (hx : x ∈ runs k page) (hs : s < shared k site x.2)
    (j : Nat) (hj : x.1 ≤ j ∧ j < x.1 + k) : isOwn k s site page j = false := by
  rw [Bool.eq_false_iff]
  intro h
  simp only [isOwn, Bool.and_eq_true, List.all_eq_true, decide_eq_true_eq] at h
  exact absurd (h.2 x hx hj) (Nat.not_le.mpr hs)

theorem padding_is_worth_nothing (k s : Nat) (site : List (List α)) (page : List α)
    (h : ∀ x ∈ runs k page, s < shared k site x.2) : own k s site page = 0 := by
  unfold own
  rw [List.countP_eq_zero]
  intro j _ hj
  have covered := hj
  simp only [isOwn, Bool.and_eq_true, List.any_eq_true, decide_eq_true_eq] at covered
  obtain ⟨⟨x, hx, hc⟩, _⟩ := covered
  rw [repeated_run_is_worth_nothing k s site page x hx (h x hx) j hc] at hj
  exact Bool.false_ne_true hj

theorem shared_le_cons (k : Nat) (added : List α) (site : List (List α)) (r : List α) :
    shared k site r ≤ shared k (added :: site) r := by
  unfold shared
  rw [List.countP_cons]
  exact Nat.le_add_right _ _

theorem own_antitone (k s : Nat) (added : List α) (site : List (List α)) (page : List α) :
    own k s (added :: site) page ≤ own k s site page := by
  unfold own
  apply List.countP_mono_left
  intro j _ hj
  simp only [isOwn, Bool.and_eq_true, List.all_eq_true, decide_eq_true_eq] at hj ⊢
  exact ⟨hj.1, fun x hx hc => Nat.le_trans (shared_le_cons k added site x.2) (hj.2 x hx hc)⟩

end PageDepth
