# Daily dossiers: re-mine the dossiers whose repository moved

This is the whole prompt of the daily Claude Code cloud scheduled agent that keeps
`data/dossiers/` current (rule `project.dossiers-inferred`). It is self-contained: the agent has
this GitHub repository and the network, and nothing of the owner's machine. A worker on the
owner's machine follows the same steps by hand.

The list of what to re-mine is derived, never chosen: `scripts/dossiers-stale.mjs` compares each
dossier's `sources.commit` with the head that `data/recent.json` measured (the six-hourly refresh
writes it). The policy is `[dossiers]` in `data/projects.toml`: `per_run` dossiers per run, the most
recently active first. A dossier whose repository has only gained data refreshes since it was
read (commits with the subject that `.github/workflows/refresh.yml` uses) is not stale.
`stale_budget` and `stale_max_days` are the limits of the `dossiers-stale` gate, which the daily
Monitor runs. When the gate fails, the Monitor turns red, but the refresh keeps landing data.

## Hard limits

- Never push to `master`, never merge, never approve. Open a pull request and stop. The owner merges.
- Never `--no-verify`. If a hook refuses a commit, fix the cause and make a new commit.
- Name no client, employer, person, private repository or local path in a dossier, a commit or the
  pull request (rule `project.nda-never-named`). Describe problems, solutions and stacks only. If a
  repository's files name a company or a person, leave the name out.
- Change only `data/dossiers/*.json` and the files `npm run derive` regenerates from them, and, in
  step 6 only, `data/crawlers.toml` and the note it names. If something else looks wrong, say so in
  the pull request body and leave it as it is.
- Read only public sources: the repository's own files at a named commit, on GitHub or GitLab.

## 1. Set up

```sh
git clone https://github.com/korczis/korczis.github.io.git && cd korczis.github.io
npm ci                      # the locked tools; also points git at .githooks
```

The hooks need `majordomus`, and the gates need Zola. Install both the way
`.github/workflows/refresh.yml` and `.github/actions/setup/action.yml` do: majordomus at the
pinned `MAJORDOMUS_VERSION` through `https://majordomus.dev/install.sh` (read the script before
you run it), and Zola at the version in `.zola-version`, checked against the SHA-256 in the setup
action. `npm run derive` renders the New Year pictures with `rsvg-convert` and `pngquant`
(`apt-get install librsvg2-bin pngquant`). If you cannot install a tool, do not work around its
hook or gate: report it in the pull request, or in the run's output when nothing could be
committed.

## 2. What to re-mine

```sh
node scripts/dossiers-stale.mjs            # the list, explained
node scripts/dossiers-stale.mjs --json --batch
```

`--batch` gives this run's entries: at most `per_run`, depth 0 first. If it is empty, stop: there
is nothing to do and no pull request to open. Each entry has the following fields:

| field | meaning |
| --- | --- |
| `repo`, `hosts` | the repository and its GitHub and/or GitLab URL (the index's own) |
| `dossier_commit`, `read_at` | where and when the current dossier was read (`null`: no dossier yet) |
| `head`, `head_at` | the measured head to read at (`null` when the refresh read no commits) |
| `reason` | `behind` (by `behind` commits that do more than refresh data), `unlisted` (another branch, or moved further than the `[recent] commits` the refresh reads), `pushed-after-read`, `missing`, or `related` |
| `depth`, `via` | 0: stale itself; 1: a current dossier that the stale dossier `via` names in `related` |

Check whether an open pull request on a `chore/dossiers-*` branch already covers an entry
(`gh pr list --search "head:chore/dossiers-"`). If one does, skip that entry, and write in your
pull request that you skipped it.

## 3. Re-read each repository at its head

Read at `head`, so that the merged dossier matches the measurement. When `head` is `null`, read
the default branch's current head and use that sha. Use the forge in `hosts`, preferring GitHub:

```sh
# GitHub (gh, or curl https://api.github.com/... anonymously)
gh api repos/<owner>/<repo>/compare/<dossier_commit>...<head> --jq '.files[].filename'
gh api "repos/<owner>/<repo>/git/trees/<head>?recursive=1" --jq '.tree[].path'
curl -fsSL https://raw.githubusercontent.com/<owner>/<repo>/<head>/<path>
# GitLab (anonymous REST works; the project id is the URL-encoded <owner>/<repo>)
curl -fsSL "https://gitlab.com/api/v4/projects/<owner>%2F<repo>/repository/compare?from=<dossier_commit>&to=<head>"
curl -fsSL "https://gitlab.com/api/v4/projects/<owner>%2F<repo>/repository/tree?ref=<head>&recursive=true&per_page=100"
curl -fsSL "https://gitlab.com/api/v4/projects/<owner>%2F<repo>/repository/files/<url-encoded path>/raw?ref=<head>"
```

A `git clone --filter=blob:none` of the public URL, followed by `git checkout <head>`, reads the
same files. For a `behind` or `unlisted` entry, look at what changed since `dossier_commit`
first, then read the README, the manifests (`package.json`, `Cargo.toml`, `mix.exs`, `go.mod`,
...) and the entry points that the change touches.

- **Nothing the dossier says changed** (data refreshes, formatting, tests): keep the texts. Set
  `sources.commit` to the head and `sources.read_at` to today, and list in `sources.read` the
  files you actually read.
- **Something changed:** rewrite only the claims the change affects, in `en` and `cs` (Czech
  with proper diacritics). Keep `architecture.mermaid` a `flowchart LR` or `TD` of 4 to 12 nodes,
  with no HTML and no `click`, `style`, `linkStyle`, `classDef`, `class` or `%%` lines. Set
  `confidence` to what you could verify: `high` when the files show every claim, `medium` when
  some claims are read from the structure, and `low` when there is little more than a README.
- **`missing`:** write a new dossier in the shape of `static/schemas/dossier.schema.json`.
  Follow an existing dossier of the same `kind` as the model. `sources.github` and
  `sources.gitlab` are the entry's `hosts`, or `null` when the repository is not on that forge.
- **`related` (depth 1):** do not re-read it. Check that its `related` list and the re-mined
  dossier's list still agree, both ways. Edit only `related`, and only when the re-mined
  repository has changed what it is.

Every dossier stays `provenance: inferred`. A claim that you cannot see in the files does not
belong in it. `related` names only originals of `data/index.json`.

## 4. Derive and check

```sh
node scripts/check-dossiers.mjs          # shape, provenance, Mermaid, en+cs, related
npm run derive                           # work pages, llms.txt, site.json, ... follow the dossiers
npm run check                            # every gate CI runs
node scripts/dossiers-stale.mjs          # the re-mined entries are gone from the list
```

Fix every failure before committing. The NDA denylist is the CI secret `NDA_DENYLIST`, and this
agent does not have it. Here, `check-nda.mjs` and the denylist step of `check-dossiers.mjs` skip,
so the NDA verdict comes from CI on the pull request. If the environment sets `CI`, `check-nda.mjs`
fails without the list instead of skipping. In that case, run the gates with `env -u CI npm run check`.
Never invent a list. Write what you could not check in the pull request body. A red NDA job means a name got in: the owner fixes it, and the pull request is not
merged.

## 5. Branch, commit, pull request

```sh
git switch -c chore/dossiers-$(date -u +%F)
git add data/dossiers content static data      # what derive changed; review git status first
git commit -m "chore(dossiers): re-mine <n> dossiers at their measured heads"
git push -u origin HEAD
gh pr create --base master --title "chore(dossiers): re-mine <n> dossiers ($(date -u +%F))" --body-file <body>
```

End the commit message with `Co-Authored-By: Claude <noreply@anthropic.com>`. Write the body for
the owner:

- every repository, with its reason, `dossier_commit` and the head you read;
- what changed in the dossier, or "provenance only";
- the confidence;
- what you skipped and why;
- that the NDA verdict is CI's.

If `npm run check` stays red for a reason the dossiers did not cause, open the pull request
anyway as a draft and say which gate failed. Never merge it, and never push to `master`.

## 6. When the crawler list is due

The crawler list (`data/crawlers.toml`) and its note
(`.ai/repo/knowledge/curated/ai-readers-and-sourcing-tools.md`) must be re-read against the
vendors' own pages within `max_age_days` (rule `project.bot-discoverability`); the Monitor's
`crawlers-fresh` check turns red when they are not. Run it every day:

```sh
node scripts/check-discoverability.mjs --freshness
```

When it fails, or the list is within three days of `max_age_days`, on a separate branch
`chore/crawlers-$(date -u +%F)` (never in the dossier pull request):

1. Open every `doc` URL of `data/crawlers.toml` and read what the vendor says today: the token,
   its purpose, whether robots.txt governs it. Search each vendor's documentation for a crawler
   or fetcher that is not listed yet (OpenAI, Anthropic, Perplexity, Google, Microsoft, Apple,
   DuckDuckGo, Amazon, Meta, Mistral AI, You.com, Common Crawl, LinkedIn).
2. Update `data/crawlers.toml` (tokens, kinds, doc URLs; an agent whose vendor no longer documents
   it leaves the list, with a line in the note saying why) and set `verified` to today.
3. Update the table of the note to match, set its line "Verified against the vendors' pages" to today, and add any new strategy
   under `## Strategies` or `## Next strategies`, each with its source.
4. `npm run derive && npm run check`, then commit
   `chore(crawlers): re-verify the crawler list against the vendors' pages` and open a pull request
   whose body lists every change with its vendor page. Never merge it.
