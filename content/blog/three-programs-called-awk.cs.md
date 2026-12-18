+++
title = "Tři programy jménem awk"
description = "Kontrola odkazů procházela na notebooku a na sestavovacím serveru padala. Obojí byl awk, jen pokaždé jiný. Pomohla kontrola, která konstrukci zakáže."
date = "2026-12-01"
template = "post.html"

[taxonomies]
tags = ["Systémy a infrastruktura", "Shell", "Testování"]

[extra]
og_title = "Několik programů jménem awk"
og_image = "og/cs-blog-three-programs-called-awk.png"
schema = "post"
terms = ["blog", "shell", "majordomus", "github-actions", "ubuntu", "markdown"]
keywords = ["Systémy a infrastruktura", "Shell", "Testování", "awk", "mawk", "Přenositelnost", "Tomáš Korčák"]
+++
Jedna kontrola v [Majordomu](@/work/prismatic-majordomus.cs.md) čte soubory [Markdown](@/glossary/markdown.cs.md) v repozitáři a odmítne odkaz, který nikam nevede. Je napsaná v awk, protože awk je na každém stroji a nemusí se instalovat. Potíž je ve slově „awk“.

Na notebooku, kde vznikla, procházela. Na linuxovém sestavovacím serveru nehlásila špatný odkaz. Spadla už při překladu programu.

## Jedno jméno, víc programů

`awk` je jazyk s několika implementacemi a každý systém rozhoduje, která z nich na to jméno slyší. macOS dodává potomka té původní. Řada Linuxů má mawk, malý a velmi rychlý. Jiné mají gawk z projektu GNU, který toho umí nejvíc.

Kontrola potřebovala poznat nadpis a ten smí být v Markdownu odsazený až o tři mezery. Přirozeně se to zapíše intervalem:

```awk
line ~ /^ {0,3}(=+|-+)[ \t]*$/
```

„Nula až tři mezery a potom jedno ze dvou.“ Výraz je správný a dvě ze tří implementací ho přijmou. Verze 1.3.4 programu mawk, která byla na serveru, zpanikaří, když za intervalem následuje skupina s alternativami.

## Obyčejnější zápis

Totéž se dá říct bez intervalu:

```awk
line ~ /^ ? ? ?(=+|-+)[ \t]*$/
```

Tři mezery, každá nepovinná. Vypadá to trochu hloupě a přeloží se to všude. Neberu to jako obcházení. Program, který má běžet pod několika implementacemi, se píše jazykem, který mají společný, a ten je menší než kterýkoli z manuálů.

## Oprava, která vydrží

Přepsat čtyři výrazy by spravilo ten den. Za měsíc někdo na notebooku napíše další interval, všechny testy projdou a server spadne znovu.

Test kontroly proto dostal řádek navíc: prohledá skenery, zda v nich není v regulárním výrazu jakýkoli interval, a když ho najde, selže. Nezáleží na tom, který awk je zrovna nainstalovaný. Konstrukci odmítne už na notebooku, kde pád vidět není.

Ten trik se hodí obecně. Když se porucha objevuje jen jinde, nesnažte se doma vyrobit jinde. Najděte příčinu v textu programu a odmítněte ten text.

## Než napíšete přenositelný skript

- Zjistěte, na co jméno na cílovém stroji ukazuje: `awk`, `sed`, `date`, `mkdir` i `sh` jsou celé rodiny.
- Testy pouštějte pod nejchudším členem rodiny, ne pod nejlepším.
- Když vás konstrukce spálí, zakažte ji jménem v testu a do komentáře napište, kdo ji neumí přečíst.

Opravu nese [commit 54dfc235](https://github.com/korczis/prismatic-majordomus/commit/54dfc235acba).
