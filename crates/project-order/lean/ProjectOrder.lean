/-!
# What the order of the projects guarantees

The definition of `src/lib.rs`: the rows that are not last, sorted by points, then the last ones,
sorted by points. Proved, with no `sorry` and no axiom beyond Lean's own:
- `order_perm`: no project is lost, added or doubled.
- `last_after_all`: a project named last stands after every one that is not.
- `points_never_rise`: within each of the two parts, points never rise.

Not proved: that the Rust code computes this definition. The property test in `tests/` checks the
same three statements on generated lists.
-/
namespace ProjectOrder

variable {α : Type}

def byPoints (points : α → Nat) (l : List α) : List α :=
  l.mergeSort fun a b => decide (points b ≤ points a)

def order (last : α → Bool) (points : α → Nat) (l : List α) : List α :=
  byPoints points (l.filter fun x => !last x) ++ byPoints points (l.filter last)

theorem order_perm (last : α → Bool) (points : α → Nat) (l : List α) :
    (order last points l).Perm l :=
  ((List.mergeSort_perm _ _).append (List.mergeSort_perm _ _)).trans
    (List.perm_append_comm.trans (List.filter_append_perm last l))

theorem last_after_all (last : α → Bool) (points : α → Nat) (l : List α) :
    (order last points l).Pairwise fun a b => last a = true → last b = true := by
  have front : ∀ x ∈ byPoints points (l.filter fun x => !last x), last x = false := by
    intro x hx
    have h := (List.mergeSort_perm _ _).mem_iff.mp hx
    simpa using (List.mem_filter.mp h).2
  have back : ∀ x ∈ byPoints points (l.filter last), last x = true := by
    intro x hx
    exact (List.mem_filter.mp ((List.mergeSort_perm _ _).mem_iff.mp hx)).2
  unfold order
  rw [List.pairwise_append]
  refine ⟨?_, ?_, ?_⟩
  · exact List.Pairwise.imp_of_mem (R := fun _ _ => True)
      (fun ha _ _ h => by simp [front _ ha] at h) (List.pairwise_of_forall fun _ _ => trivial)
  · exact List.Pairwise.imp_of_mem (R := fun _ _ => True)
      (fun _ hb _ _ => back _ hb) (List.pairwise_of_forall fun _ _ => trivial)
  · intro a ha b _ h
    simp [front a ha] at h

theorem points_never_rise (points : α → Nat) (l : List α) :
    (byPoints points l).Pairwise fun a b => points b ≤ points a := by
  have h := List.pairwise_mergeSort (le := fun a b : α => decide (points b ≤ points a))
    (by intro a b c hab hbc; simp at *; omega) (by intro a b; simp; omega) l
  simpa [byPoints] using h

end ProjectOrder
