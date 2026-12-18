+++
title = "Čekání na ten správný konec řádku"
description = "Snímání obrazovky přes USB občas spadlo s hláškou „unsupported wire type 4“. Protokol byl v pořádku, program jen začal poslouchat o řádek dřív."
date = "2026-11-28"
template = "post.html"

[taxonomies]
tags = ["Nástroje", "Python", "Testování"]

[extra]
og_title = "Čekání na ten správný konec řádku"
og_image = "og/cs-blog-waiting-for-the-right-newline.png"
schema = "post"
terms = ["blog", "flipper-zero", "protobuf"]
keywords = ["Nástroje", "Testování", "Sériový protokol", "Souběh", "RPC", "Tomáš Korčák"]
+++
[Flipper Zero](@/glossary/flipper-zero.cs.md) mluví přes USB dvěma způsoby po stejném drátu. Nejdřív je to textová konzole: napíšete příkaz, ona ho zopakuje a odpoví. Jeden z příkazů, `start_rpc_session`, přepne drát na binární zprávy [Protocol Buffers](@/glossary/protobuf.cs.md). Od té chvíle tam žádný text nesmí být.

Používám to ke snímání obrazovky pro dokumentaci. Fungovalo to. A občas to skončilo takhle:

```text
unsupported wire type 4
```

## Číst chybu jako data

Typ 4 v Protocol Buffers opravdu existuje: konec skupiny, dávno opuštěná konstrukce. Žádné rozumné zařízení ho neposílá. Parser se tedy na zprávu vůbec nedíval.

Na co se díval? Zpráva začíná délkou a potom číslem a typem pole, složenými do jednoho bajtu. Vezměte bajt písmene `t`, rozložte ho stejným způsobem a dostanete pole 14, typ 4. Písmeno před ním, `s`, se přečetlo jako délka.

`s`, `t`. První dvě písmena slova `start_rpc_session`. Parser dostal ozvěnu mého vlastního příkazu z konzole.

Tuhle část mám rád. Nesmyslná chyba binárního parseru bývá docela obyčejný text. Vypište si ty bajty a často vám samy napíšou, kdo je viník.

## O jeden konec řádku dřív

Aby začal načisto, program poslal Ctrl-C, které ukončí vše rozběhlé, potom Enter, vyprázdnil vstup, poslal příkaz a čekal na konec řádku. Ozvěna koncem řádku končí a hned za ní začíná binární proud.

Předpoklad zněl, že nejbližší konec řádku patří ozvěně. Jenže Ctrl-C i Enter mohou konzoli přimět k vykreslení nové výzvy a ta si nese vlastní konec řádku. Obvykle dorazily obě před vyprázdněním vstupu. Když se druhá opozdila, přišla až *po* něm a program její konec řádku považoval za konec ozvěny. Binární data začal číst, když byla celá ozvěna teprve na cestě.

```python
# dřív: stačí libovolný konec řádku
self._cli_until(b"\n")
```

Oprava čeká na samotnou ozvěnu, tedy na text příkazu, a teprve pak na konec jejího řádku. Co přijde potom, si nechá, protože to už patří protokolu.

## Test, který se opozdí schválně

Tohle se nedá otestovat tím, že to stokrát spustíte. Záleží na tom, kdy dorazí výzva, a v klidném odpoledni dorazí vždycky včas.

Test má falešné zařízení, které druhou výzvu pošle až po vyprázdnění vstupu a bajty vydává po řádcích, jako skutečný drát. Proti starému kódu selže pokaždé. Na skutečném zařízení pak prošlo dvanáct snímků z dvanácti, což je příjemné vědět a dokazuje to mnohem méně než ta atrapa.

## Pravidlo

Nikdy se nesynchronizujte na oddělovači, který může poslat i někdo jiný. Konec řádku, prázdný řádek nebo znak výzvy říkají, že skončilo *něco*. Čekejte na to, co mohl způsobit jen váš vlastní požadavek: ozvěnu příkazu, číslo, které jste poslali, značku, kterou jste si vymysleli. Platí to i pro logy, ve kterých skript hledá slovo „hotovo“, a pro stránky, na kterých test čeká na libovolné okno.

Opravu nese [commit ea87232](https://github.com/korczis/prismatic-flipperzero/commit/ea87232) projektu [Prismatic Pocket](@/work/prismatic-flipperzero.cs.md).
