# Character Creation Rules – Extracted for the Character Builder

Extracted from the files in `rules/` to drive the guided character builder (the second section of Stridsrundan, next
to the combat simulator). Same conventions as [combat-rules.md](combat-rules.md).

**Precedence:** the basic rules (*I – Rollpersonen*, *III – Spelarboken*) define the procedure. The three
handbooks – *Krigarens Handbok* (KH), *Magikerns Handbok* (MH) and *Tjuvar och Lönnmördare* (TL) – are used as
**advanced rules** on top of them: BP levels, new professions, sight and hearing, profession-family special-ability
tables, new skills and (MH) sub-schools, minimagi and spells. Each handbook says it is "not new rules, but changes
that suit the profession better" `[KH 4, MH 704, TL 3]`; where a handbook changes a basic rule, the handbook wins.
*Hjältarnas Handbok* is out of scope for creation (§18).

Source references: `[I 515]` = `rules/I-Rollpersonen.md` line 515, `[III 67]` = `rules/III-Spelarboken.md`,
`[KH 22]` = `rules/KrigarensHandbok.md`, `[MH 720]` = `rules/MagikernsHandbok.md`, `[TL 17]` = `rules/TjuvarOchLönmördare.md`.

**Status markers** – as in combat-rules: ⚠️ **OCR** garbled source, ❓ **GAP** missing rule with a proposed default,
🔧 **CC** builder interpretation (listed with IDs in §17), **KH⇢I** handbook overrides the basic rule.

---

## 0. The procedure (wizard pages)

The basic order `[I 491–1740]`, with the handbook additions slotted in:

| # | Page | Spends | Source |
| :-: | :--- | :--- | :--- |
| 1 | **Campaign level** – Vanlig / Extraordinär / Hjälte; eastern warriors on/off | sets BP | KH 22, MH 720, TL 17 |
| 2 | **Race** | BP | I 551 |
| 3 | **Profession** (+ soldier rank, bastard magician's second profession) | BP (rank) | I 700, KH 72, MH 764, TL 151/409/653, KH 6602 |
| 4 | **Attributes** (buy 3–18, race modifiers, STO) → KP, SP, SB, FF, actions | BP | I 1193–1342, KH 391–430 |
| 5 | **Special abilities** – 1/2/3 rolls on 2T20 + BP | BP | I 1345, KH 464, MH 1183, TL 106 |
| 6 | **Background** – handedness, sight, hearing, social class, starting capital | BP | I 1420–1502, KH 432 |
| 7 | **Magic talents** (magicians only) – minimagi, improvised magic, wild magic, familiar | BP or EP | MH 1158–1182 |
| 8 | **Age** – attribute changes, EP, max FV, capital multiplier; unspent BP × 5 → EP | – | I 1503, KH 49 |
| 9 | **Profession skills** – choose 12 (magicians 9) from the profession's list | – | I 721–760 |
| 10 | **Skills** – spend EP on primary and profession skills (and weapon techniques, martial arts) | EP | I 1577–1663 |
| 11 | **Spells** (magicians) – spend EP | EP | I 1664, III 67–130 |
| 12 | **Equipment** – weapons and armour from the starting capital | sm | I 1724, KH 3586 |
| 13 | **Details** – name, gender, archetype, appearance, background; export | – | I 1188, 1683, KH 534 |

Remaining BP are always visible. Unspent BP become EP at the age page (×5) `[I 1508–1514]`.

---

## 1. Campaign level and Background Points (BP) `[I 515–549, KH 22–65, MH 720–760, TL 17–59]`

The basic rules give every character **125 BP** `[I 523]`. The handbooks add three levels (identical tables in all three
books) **KH⇢I**:

| | Vanlig | Extraordinär | Hjälte |
| :--- | :-: | :-: | :-: |
| BP | 125 | 150 | 175 |
| Special-ability rolls | 1 | 2 | 3 |
| EP – Ung / Mogen / Medelålders / Gammal | 150 / 200 / 250 / 300 | 175 / 225 / 275 / 325 | 200 / 250 / 300 / 350 |
| Max FV from start – Ung / Mogen / Medelålders / Gammal | 13 / 15 / 17 / 19 | 15 / 17 / 19 / 20 | 17 / 19 / 20 / 20 |

Starting capital and age attribute changes are not affected by the level `[KH 47]`.

BP buy: race, attributes, special-ability rolls, better handedness, social class, extra capital, sight/hearing (KH),
soldier rank (KH), magic talents (MH), and – converted to EP – starting skills `[I 527–541]`. Required: a race (may
cost 0) and attributes meeting the profession's requirements.

---

## 2. Race `[I 551–700]`

| Race | BP | STY | FYS | SMI | INT | PSY | KAR | STO min–max (normal) | Racial skills | FF |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :--- | :-: |
| Alv (elf) | 25 | −1 | | +3 | +3 | | +2 | 8–14 (11) | +4 Upptäcka fara, +4 Lyssna | +1 |
| Anka (duck) | 0 | −4 | +2 | +2 | | | −3 | 3–6 (5) | Simma FV 20, +4 Smyga | −2 |
| Dvärg (dwarf) | 25 | +3 | +2 | | | +2 | | 4–9 (7) | Geologi FV 5 (primary for dwarves); perfect dark vision | −2 |
| Halvalv | 15 | | | +2 | | | +1 | 7–16 (12) | +2 Upptäcka fara, +2 Lyssna | |
| Halvlängdsman | 15 | −4 | +3 | +3 | | +2 | | 3–6 (5) | +4 Gömma sig | −2 |
| Halvorch | 10 | +2 | +2 | −1 | | | −3 | 8–18 (13) | +4 Slagsmål | |
| Människa | 10 | | | | | | | 8–18 (13) | – | |

Mother tongues (BC for *Tala modersmål* / *Läsa/Skriva modersmål*, §9.3) `[I 2453–2461, 2666–2676]`:
anka – a human language; alv – Alviska + a human language (read/write both); dvärg – Dvärgiska (+ a human language
spoken); halvalv – Alviska + a human language (read/write one of them); halvlängdsman, människa – a human language;
halvorch – Svartiska + a human language (read/write the human one).

TL's race chapter `[TL 1171–1350]` is flavour only (which races suit which professions) – no rule changes.
KH's eastern chapter: eastern warriors are usually human; GM decides `[KH 6588]`.

---

## 3. Professions `[I 700–1186, KH 72–390, MH 764–1086, TL 151–1040, KH 6560–6762]`

**Profession skills:** choose **12** from the profession's list (**magicians and all MH professions: 9**) `[I 739–743, MH 84]`.
Unchosen list entries are ordinary secondary skills. Counted groups (weapons, foreign languages, crafts, instruments)
have a maximum, "x"/unlimited means up to 12 `[I 745–753, 1890]`. Only primary skills, profession skills and spells
(magicians) can be learned at creation `[I 731–735, 1577–1584]`.

**Profession families** (used for "all warrior professions" etc. in skill descriptions and for the special-ability
table, §5):
- *Warriors*: Krigare, Riddare (basic) + Barbar, Gladiator, Krigarmunk, Paladin, Prisjägare, Soldat, Sprätthök, Vapenmästare (KH).
- *Eastern* (optional, KH 6602): Samuraj, Ronin, Kensai, Budoka, Ninja – "completely new, not sub-groups of the warrior" `[KH 6604]`.
- *Magicians*: Magiker (basic) + Akademiker, Alkemist, Andebesvärjare, Artefaktmagiker, Druid, Bastardmagiker, Lärling, Nekromantiker, Ärkemagiker (MH).
- *Bards*: Bard + Bedragare, Fingerkonstnär, Gycklare, Kurtisan, Spelare (TL).
- *Assassins*: Lönnmördare + Kunskapare, Giftmästare, Kultist, Spion (TL).
- *Thieves*: Tjuv + Ficktjuv, Fixare, Gentlemannatjuv, Gillrare, Gravplundrare, Hantlangare, Stråtrövare, Tiggare (TL).
- *Others*: Helare, Lärd man, Munk, Sjöfarare, Utbygdsjägare.

The TL professions all have their parent's ability **plus** their own, and at least the parent's requirements
`[TL 163–167, 418–423, 661–665]`. MH professions have at least the magician's requirements (INT 12, PSY 14) `[MH 82]`.
KH professions state their own; only the basic *Krigare* gets +5 initiative (combat-rules SIM-3).

### 3.1 Requirements and abilities

| Profession | Req. | Ability (summary) | Source |
| :--- | :--- | :--- | :--- |
| Bard | SMI 12, KAR 14 | Music raises KAR +5 for an hour | I 780 |
| Helare | INT 12, PSY 12 | Heal 1 KP/SR for 1 PSY; cure disease/poison | I 825 |
| Krigare | STY 14, FYS 12 | +5 on all initiative rolls | I 869 |
| Lärd man | INT 16 | −5 on fear-table rolls | I 894 |
| Lönnmördare | SMI 14, PSY 12 | Backstab ×2 / ×4 damage | I 925 |
| Magiker | INT 12, PSY 14 | Learns spells from the start; one magic school as profession skill | I 964 |
| Munk | INT 12, PSY 12 | Meditate: +1 FV per SR (max ×2) | I 1004 |
| Sjöfarare | FYS 12, SMI 12 | +5 vs elemental resistance rolls | I 1043 |
| Riddare | STY 14, FYS 12, PSY 12 | 5 PSY: free aimed location or max damage | I 1074 |
| Tjuv | SMI 16 | PSY → +1 CL each (max +3), twice per sleep | I 1121 |
| Utbygdsjägare | FYS 12, SMI 12, PSY 12 | Animism as profession skill; general/animism spells SV ≤ 12 later, **none at start** | I 1156 |
| Barbar | STY 14, FYS 15 | +3 STO and FYS for KP, +7 FYS for SP | KH 97 |
| Gladiator | STY 14, FYS 12, SMI 12 | +3 BC on weapon profession skills | KH 133 |
| Krigarmunk | STY 14, FYS 12, SMI 16, PSY 15, INT 11 | Martial-art techniques at half base cost (sum, halve, round up) | KH 161 |
| Paladin | STY 15, FYS 12, PSY 14, INT 12 | Mentalism as profession skill, mentalism spells SV ≤ 12 (no general spells); max ⅓ of EP on spells at start | KH 195 |
| Prisjägare | STY 14, FYS 12, SMI 14 | Always at least CL 17 in Upptäcka fara | KH 236 |
| Soldat | STY 14, FYS 12 | Army friends; **rank costs BP**: menig 0, sergeant 10, kapten 20, överste 30 | KH 280 |
| Sprätthök | STY 14, FYS 12, SMI 15 | Daring stunts succeed (GM) | KH 321 |
| Vapenmästare | STY 14, FYS 12, SMI 15, PSY 12 | 5 PSY: one extra parry/attack per SR; weapon techniques as profession skills at half cost | KH 360, 2873 |
| Akademiker | INT 15, PSY 14 | Recognise artefacts | MH 789 |
| Alkemist | SMI 12, FYS 13, INT 12, PSY 14 | Starts with a small alchemy laboratory | MH 820 |
| Andebesvärjare | INT 12, PSY 15 | Exorcise spirits | MH 851 |
| Artefaktmagiker | STY 11, SMI 13, INT 12, PSY 14 | A free craft (Hantverk) at FV 12; half time making magic items | MH 886 |
| Druid | INT 12, PSY 14, KAR 12 | Talks with animals | MH 923 |
| Bastardmagiker | both professions' | Both professions' abilities and skill lists; all magic SV ≤ 10 at start | MH 955 |
| Lärling | SMI 12, INT 12, PSY 14 | Survives anything; **max 5 spells, S ≤ 12, max ⅓ of the points on spells** (🔧 CC-14) | MH 985 |
| Nekromantiker | FYS 13, INT 12, PSY 15 | Senses death and undead | MH 1021 |
| Ärkemagiker | INT 15, PSY 15 | Several schools from the start; **always Hjälte (175 BP), middle-aged or older; max ¼ of EP on non-magic skills** | MH 1053 |
| Bedragare | SMI 12, INT 14, KAR 16 | + bard: +5 CL in Bluffa/Köpslå/Övertala twice per sleep | TL 178 |
| Fingerkonstnär | SMI 16, KAR 14 | + bard: up to 5 minimagi from a list, 1 PSY each | TL 214 |
| Gycklare | SMI 14, KAR 16 | + bard: 1 PSY – a target stands amazed 1 SR | TL 262 |
| Kurtisan | SMI 12, KAR 14 ⚠️ OCR ("KARM") | + bard: 5 PSY – infatuate a target | TL 308 |
| Spelare | SMI 14, KAR 14, INT 12 | + bard: PSY → CL in gambling/board games/Bluffa | TL 352 |
| Kunskapare | SMI 14, INT 12, PSY 12, KAR 12 | + assassin: also the bard's ability | TL 437 |
| Giftmästare | SMI 14, INT 16, PSY 12 | + assassin: improvise poison | TL 484 |
| Kultist | SMI 14, PSY 12 | + assassin: +2 CL in combat, −1 to every KP and SP loss; 35% divine gift | TL 532 |
| Spion | SMI 14, INT 14, PSY 14, KAR 14 | + assassin: 5 PSY for a piece of information | TL 584 |
| Ficktjuv | SMI 16 | + thief: Stjäla föremål CL never below 5 | TL 678 |
| Fixare | SMI 16, INT 9, KAR 12 | + thief: arrange contacts | TL 721 |
| Gentlemannatjuv | SMI 16, KAR 14 | + thief: 3 PSY turns a fumble into a failure | TL 764 |
| Gillrare | SMI 16, INT 16 | + thief: PSY → CL in locks/traps | TL 809 |
| Gravplundrare | SMI 16, PSY 12 | + thief: +5 FYS vs disease | TL 847 |
| Hantlangare | STY 14, SMI 16 | + thief: also the Krigare's +5 initiative | TL 880 |
| Stråtrövare | FYS 12, SMI 16 | + thief: forest bonuses | TL 913 |
| Tiggare | SMI 16 | + thief: feign misery; **always Egendomslös, owns nothing**; 1T4−2 rolls on the handicap table | TL 947 |
| Samuraj ⁽ᴱ⁾ | STY 14, FYS 12, SMI 12 | Commanding voice | KH 6613 |
| Ronin ⁽ᴱ⁾ | STY 14, FYS 12, SMI 12 | Frighten commoners | KH 6645 |
| Kensai ⁽ᴱ⁾ | SMI 15, PSY 14 | 5 PSY: chosen location, double damage | KH 6680 |
| Budoka ⁽ᴱ⁾ | SMI 14, PSY 14 | 5 PSY: a blow armour doesn't absorb | KH 6704 |
| Ninja ⁽ᴱ⁾ | SMI 14, PSY 12 | No penalties at night / torchlight | KH 6729 |

### 3.2 Profession skill lists

Lists are transcribed in `src/data/creation/professions.ts`. Summary:

- **Bard** `[I 809, TL 173]`: 1 weapon, 2 foreign languages (speak), 1 read/write, Administration, Akrobatik, Buktala, Dans, Djurträning, Dolk, Förfalskning, Geografi, Gyckelkonster, 1 Hantverk, Hasardspel, Heraldik, Historia, Hypnotisera, Knopar, Kulturkännedom, Låsdyrkning, Läppläsning, Muta, Målning, Schack & brädspel, Simma, Skådespeleri, Spela instrument, Språkkunskap, Trästav; **TL adds** Dölja, Spåkonst, Provsmaka, Förföra, Förklädnad, Ljuga, Utbrytarkonst, Allmänkunskap, Imitera röster.
- **Helare** `[I 856]`, **Krigare** `[I 883]`, **Lärd man** `[I 912]`, **Lönnmördare** `[I 953, TL 429]`, **Magiker** `[I 991]`, **Munk** `[I 1029]`, **Sjöfarare** `[I 1061]`, **Riddare** `[I 1109, KH 273]`, **Tjuv** `[I 1143, TL 672]`, **Utbygdsjägare** `[I 1178]` – as in the basic skill table `[I 1920–1987]`, plus the handbook additions.
- KH professions `[KH 125, 155, 189, 227, 266, 304, 351, 383]`, MH professions ("same as the magician plus …") `[MH 113–381]`, TL professions `[TL 202–1017]`, eastern `[KH 6640–6760]`.
- **Skill descriptions also add professions**: every skill in KH/MH/TL lists *Yrken* (e.g. Fallteknik: all warrior professions, Lönnmördare, Munk, Tjuv, Utbygdsjägare `[KH 1192]`; Fly: … Krigare, Utbygdsjägare `[TL 1478]`). The builder's list for a profession = its own list ∪ every skill whose *Yrken* names it or its family.

Special entries: **Dolk** and **Trästav** are named list entries and don't count against the weapon limit (🔧 CC-13).
*Vapenmästare*: one weapon, or two if weapon+shield, two one-handed weapons (with Två vapen) or a two-handed weapon `[KH 386]`.
*Kensai*: Katana, Wakizashi and Båge are named entries `[KH 6701]`. *Budoka*: any weapons except swords `[KH 6725]`.
**Magic schools** are forbidden for every profession except magicians (one school; Ärkemagiker several), Utbygdsjägare (Animism) and Paladin (Mentalism) `[I 1919, 3713, KH 218]`.

---

## 4. Attributes `[I 1193–1256, KH 391–413]`

Buy each of STY, FYS, SMI, INT, PSY, KAR (3–18), then add the race modifier:

| Value | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| BP | 0 | 1 | 2 | 3 | 5 | 7 | 9 | 10 | 11 | 12 | 14 | 17 | 20 | 25 | 30 | 40 |

**STO** starts at the race's normal value. Larger: +1/+2/+3/+4/+5 costs 2/4/6/8/10 BP. Smaller: −1/−2/−3/−4/−5 gives
+1/+2/+3/+5/+7 BP. Always within the race's min–max `[I 1227–1255]`.

The profession requirements must be met (🔧 CC-2: by the bought value plus race modifier). KH/MH: "you can buy more
high values as extraordinary or hero" – only through the larger BP pool; the price table is unchanged `[KH 391]`.

### 4.1 Derived values
- **KP** = ⌈(FYS + STO)/2⌉, spread over locations by the body point table `[I 1258–1285]` (combat-rules §2.2). Barbarian: +3 to FYS and STO first `[KH 117]`. *Stryktålig*/*Extremt smärttålig*: ×1.5 `[KH 516, I 1404]`.
- **SP** (KH) = FYS × 2, same table; Barbarian: FYS +7 `[KH 396–413, 121]`. *Smärttålig* ×1.5.
- **SB** from STY + STO `[I 1287]`; **FF** from STO + FYS + SMI with race modifier `[I 1312]` (combat-rules §2.4–2.5).
- **Actions** (KH): 2, or 3 with SMI > 18 `[KH 415–426]`; light weapons and *Extremt snabb* give more in combat.

---

## 5. Special abilities (Särskilda förmågor) `[I 1345–1418, KH 464–531, MH 1183–1244, TL 106–113]`

Spend **at least 1 BP** to roll **2T20 + BP** (max +40) on the table; **1/2/3 rolls** by campaign level (KH⇢I: basic = 1 roll).
Each roll has its own BP. **The same result twice → take the next higher result** `[KH 471]` (🔧 CC-5: for every table).
The GM may adjust unsuitable results `[I 1352]`. A secondary skill given by an ability is known at that FV but can't
be raised at creation `[I 1356–1359]` – except *Hobbyist*, which can be learned from the start.

**Which table** (🔧 CC-4): warrior and eastern professions → KH table; magician professions → MH table; bard,
assassin and thief families → basic table with the TL family replacements; all others → basic table.

Basic table `[I 1361–1403]` (3–4 … 81+), KH `[KH 479–531]`, MH `[MH 487–540]` – transcribed in
`src/data/creation/abilities.ts`. TL replacements:
- Bards `[TL 396]`: 5–6 Storstadsbakgrund (+2 Stadskunskap, Bluffa), 7–8 Vän stämma (+3 Sjunga), 13–14 Silvertunga (+3 Övertala), 17–18 Ormtunga (+2 Bluffa, Ljuga), 21–22 Vackert ansikte (+3 Förföra), 31–32 Absolut gehör (+5 one instrument or Sjunga), 68 Tur i spel, 69 God kroppskontroll (+3 Förföra, Massage).
- Assassins `[TL 639]`: 5–6 Storstadsbakgrund, 11–12 Tjuvbakgrund (+3 Undre världen), 15–16 Kampsportsbakgrund (+3 Stridskonster), 23–24 Tyst smygare (+2 Smyga, Smyga osedd), 31–32 Nattsyn, 33–34 Dra snabbt (+3 Dra vapen), 39–40 Dolkmästare (+3 Dolk), 41–42 Gifttålig, 62 Skendöd.
- Thieves `[TL 1028]`: 5–6 Storstadsbakgrund, 11–12 Tjuvbakgrund, 21–22 Flinka fingrar (+3 Stjäla föremål), 23–24 Kattfot (+3 Smyga), 31–32 Nattsyn, 33–34 Dra snabbt, 35–36 Vardagligt utseende, 39–40 Dolkmästare, 41–42 Gifttålig.

Results the builder applies mechanically: FV bonuses to named skills, chosen-skill bonuses (*+1 valfri sekundär*,
*Hängiven student* +2 and +2 to the limit, *Naturlig färdighet med vapen* +5, *Kunnig*, *Magikerbakgrund*,
*Magikerämne*, *Född till magiker*, *Lätt att lära magi*), *Hobbyist* (FV 3 in a learnable secondary skill),
*Stort kunskapsområde* (2 more profession skills from any secondary skills), attribute increases (*Höjd grundegenskap*
+1 to three or +2 to one, MH *Hög PSY*/*Hög INT*), *Dubbelhänt*/*Ambidextriös* (handedness, no roll), KP/SP ×1.5,
*Lättlärd* (secondary base cost 4), *God känsla för yrket* (one profession skill or spell at half cost; KH: weapon
skills), *Absolut gehör* (base cost 1 for Spela instrument and Sjunga), MH *Minimagi* (10 free minimagi), *Vild magi*
(1T3 abilities). Combat abilities are passed to the simulator (§16). Everything else is recorded as text.

---

## 6. Background rolls

### 6.1 Handedness (Svärdshand) `[I 1420–1452]`
2T6 + BP: 2–11 right, 12–14 left, 15–18 dubbelhänt, ≥ 19 ambidextriös. No roll if an ability gave dubbelhänt or ambidextriös.

### 6.2 Sight and hearing (KH/MH/TL) `[KH 432–462, MH 1127–1156, TL 72–104]`
1T6 + BP each: 1 dålig −2, 2 nedsatt −1, 3–4 normal ±0, 5–6 god +1, 7–9 mycket god +2, 10+ utmärkt +3.
Sight modifies FV in Upptäcka fara and Finna dolda ting; hearing modifies Upptäcka fara (TL: and Lyssna). ⚠️ OCR:
KH's hearing table says "10" (read as 10+); MH says bad sight + bad hearing = −6 (the tables give −4).
🔧 CC-9: hearing also modifies Lyssna for bard, assassin and thief families (TL), Upptäcka fara only otherwise.

### 6.3 Social class (Socialt stånd) `[I 1454–1478]`
2T6 + BP: 2 egendomslös, 3–4 lägre underklass, 5–7 högre underklass, 8–11 lägre medelklass, 12–16 högre medelklass,
17–22 lägre överklass, 23–29 högre överklass, 30–37 lågadel, ≥ 38 högadel.
- *Tiggare*: always Egendomslös, owns nothing but rags, staff and bowl `[TL 966–969]`.
- *Eastern* `[KH 6955–6975]`: Samuraj/Ronin/Kensai 1T10 + 10 (+ BP allowed); Budoka 1T6, no BP; Ninja always Eta.
  1 Eta, 2 egendomslös, 3–4 lägre underklass, 5–6 högre underklass, 7–8 lägre medelklass, 9–10 högre medelklass, 11–13 jordlös adel, 14–16 lågadel, 17–18 adel, 19–20 högadel.

### 6.4 Starting capital `[I 1480–1501]`
2T6 + BP spent on capital + ⌈BP spent on social class / 2⌉, never more than 10 above the social-class total:
2 → 200, 3–4 → 400, 5–7 → 600, 8–11 → 1 000, 12–16 → 2 000, 17–22 → 3 000, 23–29 → 5 000, 30–37 → 10 000,
38–46 → 20 000, 47–56 → 30 000, ≥ 57 → 50 000 sm. Then × the age multiplier (§7).
Soldier rank: "the player counts half the BP he spent [on rank] for extra starting capital" `[KH 290]` (🔧 CC-11: ⌊rank BP/2⌋ is added to the capital roll).

---

## 7. Age `[I 1503–1575, KH 49–56]`

| | Ung | Mogen | Medelålders | Gammal |
| :--- | :-: | :-: | :-: | :-: |
| STY / FYS / SMI | −1 / +1 / +1 | ±0 | −2 / −1 / −1 | −5 / −3 / −3 |
| INT / PSY / KAR | ±0 / −1 / ±0 | ±0 | +1 / +2 / +1 | +1 / +4 / +1 |
| EP (Vanlig; see §1 for the other levels) | 150 | 200 | 250 | 300 |
| Capital × | 1 | 1.5 | 2 | 2.5 |
| Max FV from start (Vanlig) | 13 | 15 | 17 | 19 |

Years: anka 16–20/21–40/41–60/61–80; dvärg 21–40/41–150/151–250/251–400 (⚠️ OCR "41–155"); halvalv 30–40/41–70/71–100/101–130;
halvlängdsman 20–30/31–60/61–75/76–100; halvorch 12–18/19–30/31–45/46–55; människa 16–20/21–45/46–60/61–80.
**Elves** count as *Ung* for EP and capital, *Mogen* for attribute changes and max FV, and don't age `[I 1531–1534]`.
Requirements no longer matter after age `[I 1518–1522]`. **Unspent BP × 5 are added to the EP** `[I 1508–1514]`.
Ärkemagiker: middle-aged or older `[MH 371]`.

---

## 8. Skills `[I 1739–1987, 2205–4460, KH 1104–1370, MH 1665–1883, TL 1353–1830]`

- **Primary skills** (every character): Bluffa (KAR), Finna dolda ting (INT), Första hjälpen (INT), Gömma sig (INT),
  Hoppa (SMI), Klättra (SMI), Köpslå (KAR), Lyssna (INT), Läsa/Skriva modersmål (special), Rida (SMI), Sjunga (KAR),
  Slagsmål (STY), Smyga (SMI), Spåra (INT), Stjäla föremål (SMI), Tala modersmål (special), Upptäcka fara (PSY),
  Värdera (INT), Övertala (KAR) `[I 1896–1915]`; TL adds **Smyga osedd** (SMI) `[TL 1694]`.
  *Känna magi* is primary for magicians `[I 3488]`.
- **Secondary skills**: the basic table `[I 1920–1987]` plus KH, MH and TL skills; each with attribute, B-category flag
  and professions – transcribed in `src/data/creation/skills.ts`.
- **Category B** skills use FV → B-level (0, 1–4 B1, 5–10 B2, 11–15 B3, 16–19 B4, 20+ B5) `[I 1817–1828]`.

---

## 9. Starting skills and EP `[I 1577–1663]`

### 9.1 Base chance (BC)
Every primary and profession skill starts at BC from its attribute: 1–3 → 0, 4–8 → 1, 9–12 → 2, 13–16 → 3,
17–20 → 4, > 20 → 5 `[I 1586–1601]`. No BC in spells. Gladiator: +3 BC in weapon profession skills `[KH 148]`.
Two weapons: BC = ½ (round down) the lower of the two weapon FVs; FV never above the lower FV `[I 4282–4290]`.
Smyga osedd: FV = ⌊(Smyga + Gömma sig)/2⌋, raised independently (🔧 CC-21).

### 9.2 Costs
Base cost: **primary 2**, **profession 3**, **secondary 5** (only skills a special ability made learnable) `[I 1611–1614]`.
The cost of raising FV *a → b* is base × (M[b] − M[a]) where M is row 0 of the cost table `[I 1640–1663]`:

| FV | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 | 21 |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| M | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 12 | 14 | 16 | 18 | 21 | 24 | 27 | 31 | 35 | 39 | 44 |

(Every row of the printed table equals the difference of two row-0 entries; beyond 21, +5 per FV, as row "20+".)
FV can't exceed the age/level maximum (§1) unless an ability says so.

**Spells** – base cost by school value (SV): 1–3 → 2, 4–6 → 4, 7–9 → 6, 10–12 → 8, 13–15 → 10, 16–18 → 12, 19–21 → 14,
+2 per further 3 `[I 1664–1680]`. Only magicians learn spells at start (Utbygdsjägare not; Paladin mentalism ≤ 12, max ⅓ EP).

**Martial arts (Stridskonster)** `[I 3997–4040]`: base cost = sum of the chosen techniques' costs, rounded up
(+2 if not a profession skill). Krigarmunk: half the sum, rounded up `[KH 180]`. One FV for all techniques.
Techniques: Avväpning 1, Bakåtspark 0.5, Bedövningsslag 1, Blind strid 2, Dubbelslag 1, Dubbelspark 1.5, Fallteknik/Rullningar 0.5,
Fint 0.5, Hoppspark 1, Högt kast 1, Initiativbonus 0.5, Krosslag 1, Liggande/Knästående strid 1, Lågt kast 0.5,
Låsning/Neddragning 1, Normalt slag 0.5, Normal spark 0.5, Obeväpnad parering av vapen 0.5, Rundspark 1, Stålsättning 1,
Uppresning 0.5, Vidvinkelsyn 1.

**Weapon techniques (Vapentekniker)** `[KH 2873–2950]`: each technique is its own secondary skill with its own attribute and base
cost (Anfall bakifrån SMI 1, Avväpna SMI 2, Bryta vapen SMI 1, Distrahera SMI 1, Dra vapen SMI 3, Dödande anfall SMI 2,
Flygande hugg SMI 2, Förutse blotta INT 1, Hugg STY 1, Härskri PSY 2, Kanes manöver SMI 2, Kasta svärd SMI 1, Knähugg SMI 1,
Krossande slag STY 2, Lång stöt SMI 2, Parering SMI 1, Psykisk duell PSY 3, Sköldanfall STY 1, Smärtstöt SMI 1, Stöt SMI 1,
Svepande hugg SMI 3, Tvinga ur balans STY 1, Undanmanöver SMI 1, Virvelvindsanfall SMI 2, Vrida klinga SMI 1).
Only Vapenmästare can take them as profession skills, at half cost (round up); FV never above the weapon's FV.
KH also puts *Vapentekniker* on the Riddare and eastern lists (🔧 CC-15).

### 9.3 Special skills
- **Tala modersmål**: BC 20 (B5) for upper class and nobility, otherwise 16 (B4) `[I 2650–2660]`.
- **Läsa/Skriva modersmål**: BC by social class and INT – upper class/nobility 20 (INT 15+) / 16; högre medelklass 16 / 11;
  lägre medelklass 11 / 5; högre underklass 5 / 1; others 1 / 0 `[I 2425–2441]`.
- **Känna magi**: magicians have FV = school FV in *Känna <school>* automatically `[I 3524–3529]`.
- **Weapon groups**: every weapon in a group has at least ½ (round down) of the highest FV in that group `[I 4334–4341]`.
- **Dwarf Geologi** FV 5 as a primary skill; **duck Simma** FV 20.

---

## 10. Magic `[III 9–130, 269, 443–503, MH 1158–1182, 4784–5920]`

- Schools: **Animism**, **Elementarmagi**, **Mentalism**. A magician chooses one school as a profession skill; others only
  as secondary skills later `[III 42–55]`. *Ärkemagiker* may start with several `[MH 367]`.
- **School value (SV)**: a spell can be learned only if the school FV ≥ SV. General spells (*Allmänna*) count as the best school `[III 78–94, 127–136]`.
- Spells use skicklighetsvärde (S); category A; S may exceed the school FV `[III 104–118]`. 🔧 CC-14: S is capped by the max FV from start.
- **MH sub-schools** `[MH 4786–4792]`: Animism → Djurhamn, Växtrikets magi; Mentalism → Kroppskontroll, Illusionism, Dödens magi;
  Elementarmagi → Jordmagi, Luftmagi, Eldmagi, Vattenmagi, Köldmagi. Sub-school FV = school FV up to 7 for free;
  specialise in **one** sub-school per school to raise it further at **half cost**. Sub-school spells need sub-school FV ≥ SV.
- Spell lists: III `[880–2572]` and MH `[4794–5920]` – 208 spells, transcribed in `src/data/creation/spells.ts`.
  ⚠️ OCR names corrected from the MH register `[MH 5933–6200]` (BUKT → BLIXT, KALLA ELÄNDEN → KALLA HANDEN, FD3NDSKAP → FIENDSKAP,
  ÅSKVLGG → ÅSKVIGG, LEVTIATION → LEVITATION, SPRANG → SPRÅNG).
- **Magic talents** (MH): each minimagi 1 BP or 2 EP (needs the skill *Minimagi*); Improviserad magi 15 BP or 30 EP; Vild magi
  15 BP or 30 EP; Familiar 7 BP or 14 EP and 1 PSY permanently `[MH 1158–1182]`.

---

## 11. Equipment `[I 1724–1737, KH 3586–4120]`

Buy with the starting capital from the equipment lists. The builder offers the simulator's weapons and armour at KH prices
(`[KH 3638–3800]` weapons, `[KH 3888–4085]` armour; pairs of arm/leg guards cost twice the per-limb price, 🔧 CC-16),
plus free-text other gear. A kind GM gives a weapon, a backpack and clothes for free `[I 1731]` – so going over the capital is a warning, not a blocker (🔧 CC-26).

## 12. Gender, appearance and background `[I 1188–1191, 1683–1722]`
Man or woman – no rule effect. Appearance and history are free text.

## 13. Archetypes (Karaktärer) `[KH 534–1103, 6762–6954, MH 1246–1663, TL 1041–1170]`
Optional personality templates with recommended professions; **no abilities or skills** `[KH 570]`. Listed in
`src/data/creation/archetypes.ts`.

---

## 14–15. (reserved)

## 16. Export

- **JSON**: the full builder state (choices and rolls) plus the derived character sheet.
- **PDF character sheet** for table-top play: the browser's print dialog (“Save as PDF”, A4) prints a three-page sheet – identity, attributes, combat values, carrying capacity `[III 3372]`, KP/SP and armour per body part, weapons with damage incl. SB, abilities, money; all skills with experience-mark boxes; magic; equipment; background; experience; contacts and lined notes.
- **To the simulator**: a custom character (`CharacterSheet`) – final attributes, handedness, race, combat skills
  (weapons, Slagsmål, Smyga, Upptäcka fara, Gömma sig, Finna dolda ting, Strid i mörker, Anfall bakifrån, Två vapen,
  Stridskonster, Fallteknik, Dra vapen), weapon techniques, combat-relevant special abilities, magic schools and the spells the
  simulator knows, chosen weapons and armour. Professions the simulator doesn't know map to their family (magicians → wizard,
  TL bards/assassins/thieves → bard/assassin/thief; Hantlangare → thief).

## 17. Gaps, OCR issues and builder decisions

| ID | Topic | Decision |
| :--- | :--- | :--- |
| CC-1 | Campaign level | Default *Vanlig* (125 BP, 1 roll). Ärkemagiker forces *Hjälte* |
| CC-2 | When requirements are checked | On the attribute page: bought value + race modifier. Age changes come later and don't matter `[I 1518]` |
| CC-3 | Highest bought value | 18 (the price table ends there); race modifiers may take it higher |
| CC-4 | Which special-ability table | By profession family (§5). Bastardmagiker uses the MH table |
| CC-5 | Duplicate ability results | Next higher result (KH rule) for every table |
| CC-6 | Dice | Rolled in the app, or entered by hand (option). BP for a roll are locked once rolled; changing them discards the roll after a warning |
| CC-7 | Abilities needing a choice | The player picks (skill, attribute, race for *Baneman*, profession for *Kluven personlighet*) |
| CC-8 | Age taking an attribute below 1 | Minimum 1 |
| CC-9 | Hearing and Lyssna | Bard/assassin/thief families also add hearing to Lyssna (TL) |
| CC-10 | Overclass/nobility for mother tongue | Lägre/högre överklass, lågadel, högadel (eastern: jordlös adel and above) |
| CC-11 | Soldier rank and capital | ⌊rank BP / 2⌋ added to the capital roll |
| CC-12 | Bonuses and the max FV | The max FV limits BC + bought FV; race, ability, sight and hearing bonuses are added on top and don't change the EP cost |
| CC-13 | Dolk / Trästav | Named entries covering the skills *Dolk* and *Trästav*; other daggers are weapon skills |
| CC-14 | Lärling "⅓ of the BP on spells" `[MH 1003]` | Read as ⅓ of the EP; max 5 spells, S ≤ 12. All spells: S ≤ max FV from start |
| CC-15 | *Vapentekniker* as one list entry | Choosing it lets the character buy any weapon techniques as profession skills (Vapenmästare at half cost); FV ≤ the highest weapon FV |
| CC-16 | Arm/leg guard prices are per limb | A pair costs twice the table price |
| CC-17 | *Bluffa* listed as secondary in TL `[TL 1403]` | Kept primary (TL says it works as in the basic rules) |
| CC-18 | Undescribed skills *Bära rustning*, *Ledarskap*, *Ninjavapen*, *Stadskunskap* | Included as secondary skills; attribute SMI, KAR, SMI, INT (❓ GAP) |
| CC-19 | Hero rules (HH) | Out of scope for the builder |
| CC-20 | Eastern professions | Behind the *Eastern warriors* option, as in the simulator |
| CC-21 | Smyga osedd | Starts at ⌊(Smyga + Gömma sig)/2⌋ instead of BC; raised as a primary skill |
| CC-22 | Bastardmagiker | Choose a second profession; requirements of both; union of the skill lists; 9 profession skills; spells SV ≤ 10 |
| CC-23 | Sub-school specialisation at start | Allowed for the profession school: profession base cost halved (round up) above FV 7 |
| CC-24 | *Hobbyist* skill | Secondary base cost 5 (4 with *Lättlärd*) |
| CC-25 | Magic talents paid with EP | Paid on the magic page; EP cost is taken from the skill EP pool |
| CC-26 | Equipment over the starting capital | Warning only (the GM may hand out gear, I 1731) |
| CC-27 | Känna magi for magicians | Shown as derived (= school FV, else BC); not bought separately at creation |
