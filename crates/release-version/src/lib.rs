//! The version a landing releases (rule project.version-is-released): the highest version tagged so
//! far, raised by the highest level of the commits since. The policy is a Rhai script with
//! `fn level(commit)`, which answers "none", "patch", "minor" or "major".
use rhai::{Dynamic, Engine, Map, Scope};
use serde_json::{json, Value};

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub enum Level {
    None,
    Patch,
    Minor,
    Major,
}

impl Level {
    pub const ALL: [(&'static str, Level); 4] = [("none", Level::None), ("patch", Level::Patch), ("minor", Level::Minor), ("major", Level::Major)];

    pub fn name(self) -> &'static str {
        Self::ALL[self as usize].0
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct Version(pub u32, pub u32, pub u32);

impl Version {
    /// `v1.2.3`, three plain numbers; any other tag is no release.
    pub fn of_tag(tag: &str) -> Option<Version> {
        let mut parts = tag.strip_prefix('v')?.split('.').map(|p| p.parse::<u32>().ok().filter(|n| n.to_string() == p));
        let version = Version(parts.next()??, parts.next()??, parts.next()??);
        parts.next().is_none().then_some(version)
    }

    pub fn raised(self, level: Level) -> Version {
        match level {
            Level::None => self,
            Level::Patch => Version(self.0, self.1, self.2 + 1),
            Level::Minor => Version(self.0, self.1 + 1, 0),
            Level::Major => Version(self.0 + 1, 0, 0),
        }
    }
}

impl std::fmt::Display for Version {
    fn fmt(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result {
        write!(f, "{}.{}.{}", self.0, self.1, self.2)
    }
}

/// A commit message as the policy reads it: `type(scope)!: text`, and a `BREAKING CHANGE:` footer.
pub fn commit(message: &str) -> Map {
    let subject = message.lines().next().unwrap_or("");
    let head = subject.split_once(": ").map_or("", |(head, _)| head);
    let (head, bang) = head.strip_suffix('!').map_or((head, false), |h| (h, true));
    let (kind, scope) = match head.split_once('(') {
        Some((kind, rest)) => (kind, rest.strip_suffix(')').unwrap_or("")),
        None => (head, ""),
    };
    let conventional = !kind.is_empty() && kind.chars().all(|c| c.is_ascii_lowercase());
    let footer = message.lines().skip(1).any(|l| l.starts_with("BREAKING CHANGE:") || l.starts_with("BREAKING-CHANGE:"));
    let mut map = Map::new();
    map.insert("kind".into(), if conventional { kind } else { "" }.into());
    map.insert("scope".into(), if conventional { scope } else { "" }.into());
    map.insert("breaking".into(), ((conventional && bang) || footer).into());
    map.insert("merge".into(), subject.starts_with("Merge ").into());
    map
}

/// `history` is `{ tags: [names], commits: [messages since the highest of them] }`. Answers `{ base,
/// level, version }`.
pub fn next(history: &str, policy: &str) -> Result<Value, String> {
    let history: Value = serde_json::from_str(history).map_err(|e| format!("history: {e}"))?;
    let list = |key: &str| -> Result<Vec<&str>, String> {
        history[key].as_array().and_then(|l| l.iter().map(Value::as_str).collect()).ok_or(format!("history: {key} is no list of texts"))
    };
    let base = list("tags")?.into_iter().filter_map(Version::of_tag).max().ok_or("history: no tag names a version")?;
    let mut engine = Engine::new();
    // A policy that never ends is refused, not waited for, and it reads no file.
    engine.set_max_operations(100_000);
    engine.set_module_resolver(rhai::module_resolvers::DummyModuleResolver::new());
    let ast = engine.compile(policy).map_err(|e| format!("policy: {e}"))?;
    let mut highest = Level::None;
    for message in list("commits")? {
        let answer: Dynamic = engine.call_fn(&mut Scope::new(), &ast, "level", (commit(message),)).map_err(|e| format!("policy: level: {e}"))?;
        let answer = answer.to_string();
        let (_, level) = Level::ALL.into_iter().find(|(name, _)| *name == answer).ok_or(format!("policy: level answers {answer:?}"))?;
        highest = highest.max(level);
    }
    Ok(json!({ "base": base.to_string(), "level": highest.name(), "version": base.raised(highest).to_string() }))
}
