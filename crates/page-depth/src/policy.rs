//! The policy: a Rhai script, so a floor or a whole new criterion is written without touching Rust.
//!
//! It defines `fn floors(kind)`, the least of each part a page of that kind has, `fn exempt()`, the
//! pages excused with their reason, and may define `fn extra(page)`, findings of its own.
use crate::Depth;
use rhai::{Dynamic, Engine, Map, Scope, AST};
use std::collections::{BTreeMap, BTreeSet};

pub struct Policy {
    engine: Engine,
    ast: AST,
}

pub const PARTS: [&str; 5] = ["words", "own", "sections", "sources", "figures"];

fn part(page: &Depth, name: &str) -> i64 {
    (match name {
        "words" => page.words,
        "own" => page.own,
        "sections" => page.sections,
        "sources" => page.sources,
        _ => page.figures,
    }) as i64
}

fn as_map(page: &Depth) -> Map {
    let mut map: Map = PARTS.iter().map(|p| ((*p).into(), part(page, p).into())).collect();
    for (key, value) in [("path", &page.path), ("lang", &page.lang), ("kind", &page.kind)] {
        map.insert(key.into(), value.clone().into());
    }
    map.insert("cited".into(), page.cited.into());
    map
}

impl Policy {
    pub fn new(script: &str) -> Result<Self, String> {
        let mut engine = Engine::new();
        // A policy that never ends is refused, not waited for.
        engine.set_max_operations(100_000);
        // Nor does it read a file: `import` finds no module.
        engine.set_module_resolver(rhai::module_resolvers::DummyModuleResolver::new());
        let ast = engine.compile(script).map_err(|e| format!("policy: {e}"))?;
        for (name, params) in [("floors", 1), ("exempt", 0)] {
            if !ast.iter_functions().any(|f| f.name == name && f.params.len() == params) {
                return Err(format!("policy: fn {name} with {params} parameter(s) is missing"));
            }
        }
        Ok(Self { engine, ast })
    }

    fn call<T: Clone + 'static>(&self, name: &str, args: Vec<Dynamic>) -> Result<T, String> {
        self.engine
            .call_fn::<Dynamic>(&mut Scope::new(), &self.ast, name, args)
            .map_err(|e| format!("policy: {name}: {e}"))?
            .try_cast::<T>()
            .ok_or_else(|| format!("policy: {name} answers another type"))
    }

    /// The floors of one kind; a name that is no part, or a value that is no number, is refused.
    pub fn floors(&self, kind: &str) -> Result<BTreeMap<String, i64>, String> {
        let map: Map = self.call("floors", vec![kind.to_string().into()])?;
        map.into_iter()
            .map(|(name, floor)| {
                let floor = floor.as_int().map_err(|_| format!("policy: floors({kind}): {name} is no number"))?;
                PARTS.contains(&name.as_str()).then(|| (name.to_string(), floor)).ok_or(format!("policy: floors({kind}): {name} is no part"))
            })
            .collect()
    }

    /// Every finding. An exemption that is not needed, has no reason or names no page is one too,
    /// so the list can only get shorter.
    pub fn judge(&self, pages: &[Depth]) -> Result<Vec<String>, String> {
        let exempt: Map = self.call("exempt", vec![])?;
        let extra = self.ast.iter_functions().any(|f| f.name == "extra" && f.params.len() == 1);
        let kinds: BTreeSet<&str> = pages.iter().map(|p| p.kind.as_str()).collect();
        let floors: BTreeMap<_, _> = kinds.into_iter().map(|k| Ok((k, self.floors(k)?))).collect::<Result<_, String>>()?;
        let mut findings = Vec::new();
        for page in pages {
            let mut short: Vec<String> = floors[page.kind.as_str()]
                .iter()
                .filter(|(name, floor)| part(page, name) < **floor)
                .map(|(name, floor)| format!("{} {name}, at least {floor}", part(page, name)))
                .collect();
            if !page.cited {
                short.push("no citation of its own address".into());
            }
            if extra {
                let more: rhai::Array = self.call("extra", vec![as_map(page).into()])?;
                short.extend(more.into_iter().map(|m| m.to_string()));
            }
            match (short.is_empty(), exempt.contains_key(page.path.as_str())) {
                (false, false) => findings.push(format!("{}: {}", page.path, short.join("; "))),
                (true, true) => findings.push(format!("{}: meets its floors now, remove its exemption", page.path)),
                _ => {}
            }
        }
        for (path, reason) in &exempt {
            if !pages.iter().any(|p| p.path == path.as_str()) {
                findings.push(format!("{path}: exemption of a page that is not built"));
            }
            if reason.to_string().trim().is_empty() {
                findings.push(format!("{path}: exemption without a reason"));
            }
        }
        Ok(findings)
    }
}
