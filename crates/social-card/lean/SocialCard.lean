/-!
# What the chosen type size guarantees

`first_fit` of `src/text.rs` takes the first size of a list, largest first, that fits. Proved, with no
`sorry` and no axiom beyond Lean's own:
- `chosen_fits`: the size it returns fits, so no card cuts its text.
- `none_means_none_fits`: it refuses a card only when no size of the list fits.
- `chosen_is_largest`: in a list that never rises, no size that fits is larger than the chosen one.

Not proved: that the Rust code computes this definition, or that a measured line is as wide as the
drawn one. The tests in `tests/` check both on generated texts.
-/
namespace SocialCard

def firstFit (fits : Nat → Bool) : List Nat → Option Nat
  | [] => none
  | s :: rest => if fits s then some s else firstFit fits rest

theorem chosen_fits (fits : Nat → Bool) (sizes : List Nat) (c : Nat)
    (h : firstFit fits sizes = some c) : fits c = true := by
  induction sizes with
  | nil => simp [firstFit] at h
  | cons a rest ih =>
    simp only [firstFit] at h
    split at h
    · cases h; assumption
    · exact ih h

theorem none_means_none_fits (fits : Nat → Bool) (sizes : List Nat)
    (h : firstFit fits sizes = none) : ∀ s ∈ sizes, fits s = false := by
  induction sizes with
  | nil => intro s hs; cases hs
  | cons a rest ih =>
    simp only [firstFit] at h
    split at h
    · cases h
    · intro s hs
      cases hs with
      | head => simpa using ‹¬fits a = true›
      | tail _ hs => exact ih h s hs

theorem chosen_is_largest (fits : Nat → Bool) (sizes : List Nat) (c : Nat)
    (falls : sizes.Pairwise (fun a b => b ≤ a)) (h : firstFit fits sizes = some c) :
    ∀ s ∈ sizes, fits s = true → s ≤ c := by
  induction sizes with
  | nil => intro s hs; cases hs
  | cons a rest ih =>
    rw [List.pairwise_cons] at falls
    simp only [firstFit] at h
    split at h
    · cases h
      intro s hs _
      cases hs with
      | head => exact Nat.le_refl _
      | tail _ hs => exact falls.1 s hs
    · intro s hs fit
      cases hs with
      | head => exact absurd fit ‹¬fits a = true›
      | tail _ hs => exact ih falls.2 h s hs fit

end SocialCard
