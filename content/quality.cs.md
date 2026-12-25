+++
title = "Kvalita"
description = "Kvalita webu naměřená z jeho dat a buildu: každá metrika s laťkou, pod kterou nesmí klesnout, hlídaná gatem a zvedaná každou obnovou dat."
template = "quality.html"
path = "cs/quality"

[extra]
article_title = "Proč se web smí jen zlepšovat"
terms = ["majordomus", "github-actions", "commit", "repository", "json-ld", "open-graph", "i18n", "apache-echarts", "policy-as-code", "rust", "rhai", "lean"]
seo_title = "Kvalita: měřená, nikdy pod svou laťkou · Tomáš Korčák"
og_title = "Naměřená kvalita a laťka, pod kterou nesmí klesnout."
og_image = "og/cs-quality.png"
schema = "about"
keywords = ["ráčna kvality", "quality gate", "průběžná integrace", "metriky", "JSON-LD", "Open Graph"]
[[extra.viz]]
id = "ratchet"
kind = "ratchet"
source = "quality.history"
title = "quality_viz_title"
lead = "quality_viz_lead"
span = 3
height = "lg"
+++
Ráčna se otáčí jen jedním směrem. Tento web vede záznam o všem, co se dá na jeho kvalitě změřit, a nejlepší hodnota, které kdy metrika dosáhla, se stává její laťkou. Změna, která tvrdou metriku zhorší pod laťku o víc než malou toleranci, neprojde gatem, kterým musí projít každý [commit](@/glossary/commit.cs.md); změna, která ji zlepší, neprojde také, dokud se ve stejné změně laťka nezvedne. Laťka tak může jen zůstat, nebo stoupnout.

Metriky se čtou z vlastních dat [repozitáře](@/glossary/repository.cs.md) a z hotového buildu, nikdy se nepíšou ručně: kolik původních repozitářů má dossier a jak čerstvé ty dossiery jsou, jak hustě stránky prací odkazují na zbytek webu a zda je některá stránka osiřelá, kolik stránek nese [JSON-LD](@/glossary/json-ld.cs.md) a vlastní kartu [Open Graph](@/glossary/open-graph.cs.md) a zda každá stránka existuje ve všech jazycích ([internacionalizace](@/glossary/i18n.cs.md)).

Některé metriky se hýbou bez jakékoli změny zde: repozitář přibere commit a jeho dossier zestárne, web projektu přestane odpovídat, objeví se nový veřejný repozitář dřív, než ho někdo přečte. Ty jen varují; tabulka u každé metriky říká proč. Plánovaná obnova v [GitHub Actions](@/glossary/github-actions.cs.md) měří znovu, zapíše záznam a pak spustí všechny gaty, takže každý běh laťku drží, nebo zvedá, a graf nahoře kreslí historii pomocí [Apache ECharts](@/glossary/apache-echarts.cs.md). Pravidlo patří k pravidlům, ke kterým tento repozitář drží [Majordomus](@/glossary/majordomus.cs.md).
