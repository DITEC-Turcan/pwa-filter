# PWA filter — vyhľadávanie v dialógu „Add an Existing Task"

Bookmarklet pre Project Web App (SharePoint/Project Server na `http://pwa`), ktorý vylepšuje
dialóg **Timesheet → Add Row → Select From Existing Assignments**. Štandardný dialóg ponúka len
malý strom projektov bez vyhľadávania — s týmto bookmarkletom dostaneš:

- **Vyhľadávanie** — políčko nad stromom filtruje projekty aj úlohy priebežne pri písaní,
  bez ohľadu na diakritiku a veľkosť písmen („elektronicke" nájde „Elektronické").
  Keď vyhovuje názov projektu, zobrazia sa všetky jeho úlohy. `Esc` filter vymaže.
- **Auto-načítanie celého stromu** — PWA doťahuje úlohy zo servera až pri rozbalení uzla,
  takže by ich vyhľadávanie inak nevidelo. Bookmarklet po spustení celý strom sám rozbalí
  (trvá to ~1–2 s, stav ukazuje hláška „Načítavam celý strom úloh…").
- **Ignorovanie balastu** — uzly začínajúce na zadané prefixy sa skryjú a nenačítavajú
  (na ľubovoľnej úrovni stromu, nielen medzi top-level projektmi).
  Prefixy si nastavíš priamo v dialógu (pole *ignorovať prefixy*, čiarkou oddelené,
  default `xo,swd`); nastavenie sa pamätá. Uzly obsahujúce „Nevykazovat“ sú tiež skryté;
  checkbox *zahrnúť aj položky „Nevykazovat“* ich v prípade potreby zobrazí.
  Vetvy, v ktorých nie je nič na zaškrtnutie, sa nezobrazujú.
- **Väčšie okno** — modálny dialóg aj strom sa zväčšia, takže vidno viac riadkov
  aj tlačidlá OK/Cancel. Zväčšenie sa limituje veľkosťou obrazovky — na menšom monitore
  sa strom prispôsobí (minimálne ~10 riadkov) tak, aby filtre hore aj tlačidlá dole
  boli vždy viditeľné. Nepoužívané polia *Line Classification* a *Comment* sa skryjú
  a ich miesto dostane strom.
- **Množiny úloh** — aktuálne zaškrtnuté úlohy si uložíš pod názvom (tlačidlo *Uložiť*),
  neskôr ich jedným klikom zaškrtneš znova (*Použiť*) alebo množinu zmažeš (*Zmazať*).
  Množín môže byť ľubovoľne veľa; ukladajú sa do `localStorage` prehliadača na origine
  `http://pwa`, takže prežijú zatvorenie prehliadača. Ak niektorá úloha už v strome nie je,
  preskočí sa a zobrazí sa počet nastavených (napr. „Nastavené 4/5").
- **Prehľad množín** — tlačidlo *Prehľad* otvorí okno: vľavo zoznam uložených množín,
  vpravo obsah vybranej — názov úlohy a za ním sivou cesta k nej, so stavmi
  ☑ (zaškrtnutá v strome), ☐ (v strome, nezaškrtnutá) a ✗ (už v strome nie je).
  Tlačidlo *Použiť* priamo v okne množinu rovno zaškrtne a stavy hneď prekreslí.
  Okno sa otvorí aj automaticky po *Uložiť*, takže vidíš, čo sa uložilo.
  Zatvoríš ho krížikom, tlačidlom *Zavrieť* alebo klikom mimo okna.
- **Množina z timesheetu** — klik na záložku bez otvoreného dialógu: ak je na stránke
  timesheet tabuľka, bookmarklet ponúkne uloženie jej úloh (Project Name + Task Name)
  ako množiny **vrátane Actual hodín za aktuálny týždeň** (Period z banneru).
  Úlohy potom v dialógu jedným „Použiť“ zaškrtneš — páruje sa podľa projektu a názvu úlohy.
- **Hodiny za týždeň** — čítanie/zápis ide cez JSGrid API (`UpdateProperties`), nie cez
  simuláciu klikov (tá hodnoty nezapísala). Ukladajú sa len **Actual** bunky (`TPD_colNa`),
  dni vždy kanonicky **po–ne**. V `localStorage` (`tsFilterWeekHours`) je Period + `__last__`.
  Dialóg na timesheete: predvyplniť / uložiť / vymazať hodiny / **Prevziať úlohy z iného TS**
  (chýbajúce priradenia z iného obdobia do dialógu výberu — hodiny zo zdroja sa neprenášajú).
  Predvyplnenie mapuje podľa dňa; ak sú bunky plné, ponúkne prepísanie. Potom **Save**.
- **Počítadlo** — pri checkboxe „Nevykazovat" sa priebežne ukazuje počet zaškrtnutých
  úloh v celom strome (aj tých práve skrytých filtrom) a pri hľadaní počet nájdených.

## Inštalácia

1. Otvor inštalačnú stránku **<https://ditec-turcan.github.io/pwa-filter/>**
   (lokálne [`index.html`](index.html) — jedna stránka, žiadne ďalšie kópie).
2. Zobraz si panel obľúbených (`Ctrl+Shift+B`).
3. **Potiahni modré tlačidlo „PWA filter" myšou na panel obľúbených.**

Celý skript je vložený priamo v záložke — pri používaní sa nič nesťahuje zo siete.
**Aktualizácia na novšiu verziu:** starú záložku zmazať a potiahnuť nanovo.

## Použitie

1. Otvor timesheet (`http://pwa/Timesheet.aspx`).
2. **Add Row → Select From Existing Assignments** — otvorí sa dialóg so stromom.
3. Klikni na záložku **PWA filter**.
4. Počkaj ~2 s na načítanie stromu a hľadaj/zaškrtávaj; na záver klasicky **OK**.

Opakovaný klik na záložku v dialógu nič nepokazí — len znova zaostrí vyhľadávacie políčko.

**Hodiny / úlohy na timesheete (bez dialógu Select From Existing):**
1. Vyplň Actual na **správnom** týždni → **PWA filter** → *Uložiť množinu + hodiny*.
2. Neskôr → *Predvyplniť hodiny* → skontroluj po–ne → **Save**.
3. Prázdny / neúplný týždeň → *Prevziať úlohy…* / *… s hodnotami* → dialóg Add an Existing Task
   (OK sa skúsi samo); hodiny len do Actual, **Total work** necháva PWA → **Save**.
4. *Vymazať hodiny na timesheete* — Actual na TS + localStorage (úlohy ostanú).
5. *Vymazať úlohy z timesheetu* — zmaže riadky na serveri (JSOM/REST `TimeSheetLine.deleteObject` + `update`) a obnoví stránku. Neuložené zmeny v gride sa stratia.
6. Skúšobné hodnoty: najprv vymaž hodiny/úlohy, potom znova prevziať/uložiť.

## Súbory

| Súbor | Popis |
|---|---|
| [`pwa-filter/pwa-task-filter.js`](pwa-filter/pwa-task-filter.js) | Čitateľný zdrojový kód s komentármi — tu sa robia úpravy. |
| [`pwa-filter/pwa-task-filter.min.txt`](pwa-filter/pwa-task-filter.min.txt) | Minifikovaná jednoriadková verzia — generovaná skriptom `make-min.ps1`, ručne needitovať. |
| [`pwa-filter/make-min.ps1`](pwa-filter/make-min.ps1) | Vygeneruje min verziu zo zdroja (Closure Compiler; vyžaduje `java` + `pip install closure`). |
| [`pwa-filter/make-install-html.ps1`](pwa-filter/make-install-html.ps1) | Vygeneruje inštalačnú stránku z min verzie. |
| [`index.html`](index.html) | Jediná inštalačná stránka (GitHub Pages + lokálne pretiahnutie záložky). |
| [`pwa-filter/pouzivatelska-prirucka.html`](pwa-filter/pouzivatelska-prirucka.html) | Používateľská príručka pre Confluence — otvoriť v prehliadači, Ctrl+A, Ctrl+C a vložiť do editora. |

## Konfigurácia

- Ignorované prefixy projektov: pole *ignorovať prefixy* priamo v dialógu (čiarkou oddelené,
  default `xo,swd`; ukladá sa do `localStorage` pod kľúčom `tsFilterIgnored`).
- Rozmerové konštanty zväčšenia okna (v kóde): `DW`, `DH`.
- Kľúč množín v `localStorage`: `tsFilterPresets`.
- Kľúč hodín za týždeň: `tsFilterWeekHours` (mapa Period → `{ days, hours, preset }`).
- Verzia bookmarkletu: konštanta `VER` na začiatku zdrojáka (dátum poslednej zmeny) —
  zobrazuje sa drobným písmom vpravo hore v paneli dialógu aj v dialógu na timesheete.

Po každej zmene kódu treba spustiť `make-min.ps1` (vygeneruje `.min.txt`), potom `make-install-html.ps1`
a záložku preinstalovať (starú zmazať, novú pretiahnuť z inštalačnej stránky).

## História verzií

Nainštalovanú verziu zistíš priamo v UI — zobrazuje sa drobným písmom vpravo hore
(v paneli dialógu aj v dialógu na timesheete).

### v 27.11.2026 — hodiny a úlohy na timesheete (autor rozšírenia: **Peter Rada**)

- **Uložiť množinu + hodiny** — množina úloh z timesheetu sa ukladá aj s Actual hodinami
  za týždeň (`tsFilterWeekHours`, dni kanonicky po–ne, Period z banneru).
- **Predvyplniť hodiny** — uložené Actual hodiny sa zapíšu späť do gridu cez JSGrid API
  (`UpdateProperties`); obsadené bunky sa neprepisujú, prepísanie až po potvrdení.
- **Prevziať úlohy z iného timesheetu** (± *s hodnotami*) — výber zdrojového obdobia,
  chýbajúce priradenia sa samy zaškrtnú v dialógu *Add an Existing Task* (OK sa skúsi
  kliknúť samo); vo variante s hodnotami sa po pridaní doplnia aj Actual zo zdroja.
  Nahrádza pôvodný samostatný bookmarklet „Prevziať úlohy“ ([`bookmarklet.html`](bookmarklet.html)).
- **Vymazať hodiny na timesheete** — vynuluje Actual bunky + zmaže uložené hodiny v prehliadači.
- **Vymazať úlohy z timesheetu** — zmaže riadky na serveri (JSOM/REST) a obnoví stránku.
- Čítanie timesheetu prešlo z DOM tabuľky na JSGrid API (spoľahlivé hodnoty, filtrovanie
  súčtových riadkov podľa `LineType`).
- Údržba: zobrazenie verzie v UI, minifikácia generovaná skriptom `make-min.ps1`,
  jediná inštalačná stránka `index.html`.

### staršie verzie

- Vyhľadávanie a auto-načítanie stromu, ignorované prefixy, skrývanie „Nevykazovat“,
  zväčšenie okna, množiny úloh + Prehľad, množina z timesheetu (bez hodín), počítadlá.
