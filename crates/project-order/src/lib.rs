//! The order of the projects (rule project.projects-ordered): the most finished and most interesting
//! first, the ones the policy names last after all others. The policy is a Rhai script with
//! `fn points(project)`, what a project earns, and `fn last()`, name -> why it stands last.
use rhai::{Dynamic, Engine, Map, Scope, AST};
use serde_json::{json, Value};
use std::cmp::Ordering;

/// The rows in order: those not last, then the last ones, each by points. Equal points keep the
/// order they came in, so a run that changes nothing moves nothing. `lean/` proves the rest.
pub fn order<T>(rows: Vec<T>, last: impl Fn(&T) -> bool, points: impl Fn(&T) -> f64) -> Vec<T> {
    let (mut end, mut front): (Vec<T>, Vec<T>) = rows.into_iter().partition(last);
    let by = |a: &T, b: &T| points(b).partial_cmp(&points(a)).unwrap_or(Ordering::Equal);
    front.sort_by(by);
    end.sort_by(by);
    front.append(&mut end);
    front
}

fn call<T: Clone + 'static>(engine: &Engine, ast: &AST, name: &str, args: Vec<Dynamic>) -> Result<T, String> {
    let answer: Dynamic = engine.call_fn(&mut Scope::new(), ast, name, args).map_err(|e| format!("policy: {name}: {e}"))?;
    answer.try_cast::<T>().ok_or_else(|| format!("policy: {name} answers another type"))
}

/// `facts` is a list of objects, each with a `name`. Answers `{ last: {name: why}, projects: [{name,
/// points}] }`, the projects in order.
pub fn arrange(facts: &str, policy: &str) -> Result<Value, String> {
    let mut engine = Engine::new();
    // A policy that never ends is refused, not waited for, and it reads no file.
    engine.set_max_operations(100_000);
    engine.set_module_resolver(rhai::module_resolvers::DummyModuleResolver::new());
    let ast = engine.compile(policy).map_err(|e| format!("policy: {e}"))?;
    let last: Map = call(&engine, &ast, "last", vec![])?;
    let mut reasons = serde_json::Map::new();
    for (name, why) in &last {
        let why = why.to_string();
        if why.trim().is_empty() {
            return Err(format!("policy: last: {name} has no reason"));
        }
        reasons.insert(name.to_string(), why.into());
    }
    let facts: Vec<serde_json::Map<String, Value>> = serde_json::from_str(facts).map_err(|e| format!("facts: {e}"))?;
    let mut rows = Vec::new();
    for fact in facts {
        let name = fact.get("name").and_then(Value::as_str).ok_or("facts: a project without a name")?.to_string();
        let project: Map = engine.parse_json(Value::Object(fact).to_string(), true).map_err(|e| format!("facts: {name}: {e}"))?;
        let points: Dynamic = call(&engine, &ast, "points", vec![project.into()])?;
        let points = points.as_float().or_else(|_| points.as_int().map(|n| n as f64)).map_err(|_| format!("policy: points of {name} are no number"))?;
        rows.push((name, points));
    }
    let rows = order(rows, |(name, _)| last.contains_key(name.as_str()), |(_, points)| *points);
    let projects: Vec<Value> = rows.into_iter().map(|(name, points)| json!({ "name": name, "points": points })).collect();
    Ok(json!({ "last": reasons, "projects": projects }))
}
