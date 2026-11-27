# AGENTS.md

Mini-workspace s bookmarkletom pre firemný Project Web App (PWA, SharePoint/Project Server na `http://pwa`).
Komunikácia s používateľom aj UI texty sú po slovensky.

## Súbory

- [pwa-filter/pwa-task-filter.js](pwa-filter/pwa-task-filter.js) — čitateľný zdroj bookmarkletu s komentármi a návodom na inštaláciu. Pridáva vyhľadávanie, auto-rozbalenie stromu, zväčšenie okna a uložiteľné množiny checkboxov do PWA dialógu „Add an Existing Task" (Timesheet → Add Row → Select From Existing Assignments). Bez dialógu na timesheete: Actual hodiny (uložiť/predvyplniť) + Prevziať úlohy z iného timesheetu.
- [pwa-filter/pwa-task-filter.min.txt](pwa-filter/pwa-task-filter.min.txt) — jednoriadková minifikovaná verzia; **generovaná** skriptom `make-min.ps1`, ručne needitovať.
- [pwa-filter/make-min.ps1](pwa-filter/make-min.ps1) → vygeneruje `pwa-task-filter.min.txt` z `pwa-task-filter.js` cez Google Closure Compiler (vyžaduje `java` + `pip install closure`; zlepí výstup do jedného riadka a vráti prefix `javascript:`).
- [pwa-filter/make-install-html.ps1](pwa-filter/make-install-html.ps1) → generuje jednu inštalačnú stránku [`index.html`](index.html) v koreni (GitHub Pages + lokálne); starú duplicitnú `pwa-task-filter.install.html` pri behu zmaže (`bookmarklet.html` necháva — je to redirect stub). **Primárna inštalácia**: potiahnuť odkaz z `index.html`, aktualizácia = starú záložku zmazať a potiahnuť nanovo (dialóg obľúbených má limit dĺžky URL, drag & drop nie; používateľ nechce sťahovať skripty zo siete).

Do koreňa môžu pribúdať generované HTML reporty (globálny príkaz `/tfs-tasky`) — nie sú to zdrojáky, nemeniť.

## Železné pravidlá

1. **Každá zmena logiky sa robí v `pwa-task-filter.js`; `pwa-task-filter.min.txt` sa z neho generuje** príkazom `pwsh -File pwa-filter/make-min.ps1` (Closure Compiler). Min verziu ručne needitovať — pri ďalšom generovaní by sa zmena stratila.
2. Po zmene min verzie spusti `pwa-filter/make-install-html.ps1` — **vždy cez `pwsh`** (powershell.exe 5.1 číta UTF-8 bez BOM ako ANSI a rozbije diakritiku) — a na konci odpovede pripomeň používateľovi, že má starú záložku zmazať a **znova pretiahnuť z `index.html`** (a môže commitnúť/pushnúť).
3. **Pri každej zmene správania aktualizuj README.md** — návod (funkcie, inštalácia, použitie) musí vždy sedieť s realitou. README je zároveň dokumentácia pre kolegov na GitHube.
4. **Nedá sa testovať lokálne** — cieľ je intranetová stránka. Overenie robí používateľ v prehliadači; pri neistote o DOM si vyžiadaj outerHTML alebo screenshot.
5. Bookmarklet musí ostať vanilla ES5-kompatibilný JS (žiadne moduly, žiadne async/await), celý v jednom IIFE s prefixom `javascript:`.
6. **Zmeny musia byť spätne kompatibilné.** Hlavne formát množín v `localStorage` (kľúč `tsFilterPresets`) sa nesmie meniť tak, aby existujúce uložené dáta prestali fungovať — pri zmene formátu treba staré dáta čítať ďalej (migrácia pri načítaní, nie zahodenie). To isté platí pre názvy kľúčov a `dataset` príznaky, na ktorých závisí správanie pri opakovanom spustení bookmarkletu.

## Minifikácia

Min verzia sa generuje automaticky (`make-min.ps1`): Closure Compiler, `SIMPLE_OPTIMIZATIONS`, ES5 in/out, UTF-8; lokálne premenné sú premenované strojovo (žiadna ručná mapa mien). Minifikátor zlučuje reťazcové konštanty a vyhadzuje nepoužité funkcie — pri porovnávaní `.js` ↔ `.min.txt` sa preto reťazce nemusia zhodovať 1:1.

Pozn.: `filterItem` vracia bitmask — 1 = zhoda s filtrom, 2 = má čo zaškrtnúť (enabled checkbox v podstrome); uzly bez bitu 2 sa skrývajú, ale uzly s nenačítanými deťmi (`aria-expanded=false` a prázdny kontajner) sa držia viditeľné, kým ich pump nerozbalí. `checkboxByPath` vracia mapu normalizovaná cesta → `{cb, disp}`.

## DOM kontrakt PWA dialógu (overené z reálneho HTML)

- Dialóg beží v **iframe** SharePoint modálu — bookmarklet hľadá dokument s `#idDivTreePicker` rekurzívne cez `window.top.frames`.
- Strom: `#idDivTreePicker .tree-results`; uzol = `div[role=treeitem][aria-expanded]`, jeho prvý child div = riadok (expand ikona `.ms-commentexpand-icon` + `input[type=checkbox]` + `span.entry-text`), deti v `.outer-children-container > .inner-children-container`.
- Pozor: kontajnery detí majú **tiež** `role=treeitem` — uzly rozlišuj cez `classList`, nie cez role.
- Deti sa **lazy-loadujú AJAXom** až po kliknutí na expand ikonu; checkboxy projektov sú `disabled`, zaškrtávateľné sú len úlohy (listy).
- Programové zaškrtnutie robiť cez `.click()`, nie `.checked = true` — inak to widget nezaregistruje.
- SP modál má inline px rozmery na rodičoch iframe (zväčšovanie okna upravuje len hodnoty končiace na `px`).
- Stránka dialógu (SelectTaskDlg.aspx) nescrolluje v `documentElement` — scroll kontajner je `#s4-workspace`; presah obsahu treba merať tam (`fixOverflow`).

## Doménové konvencie

- Porovnávanie textov vždy cez `NORM` (lowercase + odstránená diakritika cez NFD).
- Projekty/uzly (na ľubovoľnej úrovni stromu) sa ignorujú podľa prefixov konfigurovateľných v UI (pole "ignorovať prefixy", čiarkou oddelené, default `xo,swd`); uložené v `localStorage` kľúč `tsFilterIgnored`, porovnáva sa začiatok normalizovaného názvu. Listov (úloh) sa to prakticky netýka — ich názvy začínajú `[id] `. Ignorované sa ani nerozbaľujú — po zmene zoznamu sa musí znova spustiť `startPump()`, aby sa predtým ignorované donačítali.
- Uzly obsahujúce „nevykazovat" sú default skryté; checkbox „zahrnúť aj položky Nevykazovat" ich zobrazí.
- Množiny checkboxov: `localStorage` na origine `http://pwa`, kľúč `tsFilterPresets`, formát `{ "názov": ["projekt|cesta|úloha", …] }` — cesty z normalizovaných názvov spojené `|`. Záznamy uložené z timesheetu majú formát `projekt|*|úloha` — párujú sa voľne cez prvý segment + posledný bez `[id]` prefixu (loose kľúče pridáva `checkboxByPath`).
- Hodiny za týždeň: `localStorage` kľúč `tsFilterWeekHours`, formát Period/`__last__` → `{ days:["po"…"ne"], hours:{ "projekt|*|úloha":[7 hodnôt] }, preset? }`. Period z `#pageStatusBar`. Čítanie/zápis cez `GetJsGridControlInstance()` + `GetRecord` / `SP.JsGrid.CreateUnvalidatedPropertyUpdate` + `UpdateProperties` — **len** `TPD_col{N}a` (Actual, duration 1h=60000), nie `t`. Mapovanie dní cez `weekdayIndex`/`toWeekHours` (št pred st). Zdroj: Period, inak `__last__`, inak max. prekrytie. UI overlay `#tsFilterAsk` (vymazanie Actual na TS + localStorage; vymazanie úloh cez JSOM/REST `TimeSheetPeriods(period)/TimeSheet/Lines(line)/deleteObject` + `TimeSheet/update`, period z page/probe alebo `$expand=TimeSheet` podľa `tsUID`/dátumu — **nie** klientsky `DeleteRecords`/pre-clear, lebo duchové riadky; po úspechu `location.reload`). **Prevziať úlohy:** `MyTSSummary.aspx` + skrytý iframe zdroja + `ShowAddTaskDialog` + výber podľa `ASSN_UID` (`#tsFilterCopyOverlay`). Varianta **s hodnotami** číta Actual cez `GetDataValue('TPD_colNa')` pri `loadAllRecords` (nie JSGrid v iframe), uloží do `tsFilterWeekHours`/`__last__`, po OK v dialógu auto-doplní. Spätne kompatibilné.
- Verzia: konštanta `VER` na začiatku IIFE (dátum `d.m.rrrr`) — zobrazuje sa drobným písmom vpravo v paneli dialógu aj v hlavičke `#tsFilterAsk`. **Pri každej zmene správania ju aktualizuj** a doplň záznam do sekcie „História verzií“ v README.
- [bookmarklet.html](bookmarklet.html) — pôvodný samostatný „Prevziať úlohy“; funkcionalita je v PWA filtri, súbor ostáva ako odkaz/poznámka.
- Klik na bookmarklet bez dialógu: timesheet JSGrid; súčtový/group riadok (LineType 10/40) vypadne.
