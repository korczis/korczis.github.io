+++
title = "O jeden stroj víc"
description = "Web se přestal nasazovat, i když na jeho kód nikdo nesáhl. Některé věci v něm byly zapsané ručně a data je přerostla."
date = "2026-12-26"
template = "post.html"

[taxonomies]
tags = ["Testování", "Web", "Systémy a infrastruktura"]

[extra]
og_title = "O jeden stroj víc: jak data přerostla web, který nikdo neměnil"
og_image = "og/cs-blog-one-machine-more.png"
schema = "post"
terms = ["blog", "github-actions", "policy-as-code", "data-visualisation"]
keywords = ["Testování", "Web", "Systémy a infrastruktura", "Tomáš Korčák"]
+++
[Veřejný web mé domácí sítě](https://korczis.github.io/homenet-public/) vzniká z dat. Úloha data každé ráno obnoví, sestavení z nich udělá stránky a stovky testů rozhodnou, jestli výsledek smí ven. Pět dní ven nesměl. Kód byl přitom stejný jako v den, kdy to naposledy fungovalo.

## Co stálo v cestě

Příčiny byly dvě a druhá se schovávala za první. Sestavení se zastaví u první kontroly, která selže, takže nikdo neviděl, že za ní čeká další.

| Zapsáno ručně | Co to přerostlo | Co viděl čtenář |
| --- | --- | --- |
| seznam tolerovaných jmen | z dat zmizel repozitář | starý web |
| výška kresby | do sítě přibyl stroj | starý web |

Obě kontroly měly pravdu. A obě věci, o které zakoply, platily v den, kdy je někdo napsal.

## Seznam, ve kterém byla data

Jedna brána hledá jména, která nejsou odkazem. Když přišla, měl jich web spoustu, a tak se ta stará zapsala do seznamu a odmítala se jen nová. Odmítne se i položka, kterou už nikdo nenašel. To je důležité: zapomenutá položka by později omluvila stejnou chybu.

Pak jsem se podíval, co v seznamu je. Třetinu tvořila jména repozitářů na jediné stránce a tu plní denní data. Dne 20. prosince jeden repozitář zmizel. Jeho položku už nikdo nenašel a brána sestavení odmítla, přesně jak má.

Smazat řádek by trvalo minutu a pomohlo by to do příští změny. Opravit se měla stránka. Každá karta na ní teď vede na svůj repozitář, takže žádné z těch jmen omluvu nepotřebuje. Seznam klesl ze 108 položek na 38 a zbyla v něm jen místa v kódu.

## Rám, ve kterém bylo číslo

Když byla první kontrola spokojená, došlo sestavení dál než celé dny předtím a zastavilo se u kresby. Síť se kreslí jako strom. Když by se jména nedala přečíst, vezme stránka těsnější rozvržení určené pro notebook. Test říká, že velká obrazovka dostane to velké.

Rám měl na výšku 544 pixelů. To číslo někdo napsal a pro tehdejší síť bylo dobré. Dne 24. prosince přibyl jeden stroj a strom potřeboval 581. Počítač s velkou obrazovkou potichu dostal kresbu pro notebook.

Zvednout číslo na 600 by testu stačilo. Čekalo by ale na další stroj. Výška se teď bere ze samotné kresby a nový stroj rám zvětší. Při psaní jsem zjistil, že vzorec už v kódu je, pro menší grafy, a že v něm byla chyba: na úzkých obrazovkách pod nimi nechával prázdné místo.

## Otázka, kterou si teď kladu

Obě opravy měly rychlou verzi, která jako oprava jen vypadá: smazat řádek, zvednout číslo. Obě by sestavení obarvily na zeleno a obě by znovu selhaly některé ráno, kdy u klávesnice nikdo není.

Než tedy vedle dat něco napíšu ručně, položím si jednu otázku. **Kdo to změní, až se změní data?** Pokud je odpovědí člověk, který si vzpomene, je ta hodnota na špatném místě.

- Číslo, které z dat plyne, se z nich počítá.
- Seznam výjimek jmenuje místa v kódu, nikdy hodnoty z dat.
- Kontrolu, která končí u prvního selhání, je potřeba dovést až do konce, protože druhé selhání už tam čeká.

Z první opravy vznikla [lekce s živou ukázkou](@/academy/a-list-that-only-shrinks.cs.md). Na jednu stranu dáte nález, na druhou výjimku a sledujete, jak brána rozhodne. Obrázek nad tímto článkem drží stejné pravidlo: nikdo ho nekreslil, je to tabulka, kterou jste právě přečetli.
