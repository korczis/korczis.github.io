// The floors every page of the site stands on (rule project.pages-are-papers), read by
// crates/page-depth: natively by the gate `depth`, in the browser by /quality/.
//
// `own` counts no word of a run that stands on more than two pages, so nothing repeated can meet it.
// Text quoted from another page (`data-quoted`) counts for the page it is from. `sources` are
// distinct addresses outside this site. A floor is raised when the pages allow it, never lowered.
// Written pages stand close to their floor. Pages made from measurements (work, skills, tags,
// projects) keep about a quarter of room: a repository measured tonight has no text yet, and
// it must not stop the refresh.
fn floors(kind) {
    let paper = #{ words: 120, own: 20, sections: 4, sources: 1, figures: 1 };
    switch kind {
        "home" => paper + #{ words: 6500, own: 5500, sections: 30, sources: 80, figures: 15 },
        "about" => paper + #{ words: 1500, own: 1300, sections: 12, sources: 15 },
        "hire" => paper + #{ words: 1300, own: 1100, sections: 10, sources: 12 },
        "stack" => paper + #{ words: 850, own: 750, sections: 8, sources: 12 },
        "quality" => paper + #{ words: 1100, own: 1000, sections: 8, sources: 15 },
        "interfaces" => paper + #{ words: 8000, own: 8000, sections: 6, sources: 150 },
        "repositories" => paper + #{ words: 3000, own: 2500, sources: 300 },
        "production" => paper + #{ words: 700, own: 600, sources: 50 },
        "pf" => paper + #{ words: 400, own: 330, sections: 8, sources: 10 },
        "work" => paper + #{ words: 320, own: 50, sections: 6, sources: 4 },
        "blog" => paper + #{ words: 630, own: 400, sections: 8, sources: 4, figures: 5 },
        "academy" => paper + #{ words: 400, own: 330, sections: 8, sources: 7 },
        "services" => paper + #{ words: 850, own: 410, sections: 15, sources: 12 },
        "skills" => paper + #{ words: 190, own: 22, sections: 5, sources: 2 },
        "tags" => paper + #{ words: 130, sources: 6 },
        "cases" => paper + #{ words: 400, own: 200, sources: 10 },
        "projects" => paper + #{ words: 230, own: 70, sources: 8 },
        "glossary" => paper + #{ words: 210, own: 95, sections: 5 },
        _ => paper
    }
}

// Pages excused, each with its reason: #{ "/path/": "why" }. One that meets its floors must leave.
fn exempt() {
    #{}
}
