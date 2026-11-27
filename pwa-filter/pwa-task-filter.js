// Bookmarklet: vyhľadávanie v PWA dialógu "Add an Existing Task" (Timesheet → Add Row → Select From Existing Assignments)
//
// Inštalácia (Edge/Chrome):
//   1. Zobraz panel obľúbených (Ctrl+Shift+B).
//   2. Pravý klik na panel → Pridať obľúbenú položku / Add favorite.
//   3. Názov: "PWA filter", URL: celý jednoriadkový kód zo súboru pwa-task-filter.min.txt.
//
// Použitie: otvor timesheet → Add Row → Select From Existing Assignments → klikni na záložku "PWA filter".
// V dialógu sa nad stromom objaví políčko. Bookmarklet hneď po spustení postupne rozbalí celý strom
// (PWA doťahuje úlohy lazy až pri rozbalení — bez toho by filter nenačítané úlohy nevidel).
// Píš — strom sa filtruje (bez ohľadu na diakritiku a veľkosť písmen); keď match-ne názov projektu,
// zobrazia sa všetky jeho úlohy. Esc vymaže filter.
// Ignorované prefixy (skryté, nerozbaľujú sa — platí na všetkých úrovniach stromu) si používateľ
// definuje v poli "ignorovať prefixy" (čiarkou oddelené, default xo,swd; localStorage kľúč tsFilterIgnored).
// Uzly obsahujúce "Nevykazovat" sú defaultne skryté; checkbox vedľa vyhľadávania ich zahrnie.
// Množiny: aktuálne zaškrtnuté úlohy sa dajú uložiť pod názvom (localStorage PWA), neskôr vyvolať
// (zaškrtne tie ešte existujúce úlohy klikom, takže ich widget zaregistruje) alebo zmazať.
// Bez dialógu na timesheete: uloží/predvyplní Actual hodiny (tsFilterWeekHours) a vie Prevziať úlohy
// z iného timesheetu (výber obdobia → chýbajúce ASSN do SelectTaskDlg), ako starý bookmarklet.html.

javascript: (function () {
    var NORM = function (s) { return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); };
    // verzia bookmarkletu — aktualizovať pri každej zmene správania (zobrazuje sa v UI)
    var VER = '27.11.2026';
    var igList = [];
    var setIgnored = function (s) {
        igList = [];
        s.split(',').forEach(function (x) { x = NORM(x.trim()); if (x) igList.push(x); });
    };
    var isIgnored = function (label) {
        for (var i = 0; i < igList.length; i++) if (label.indexOf(igList[i]) === 0) return true;
        return false;
    };

    // dialóg beží v iframe SharePoint modálu — nájdi dokument s pickerom
    var findDoc = function (w) {
        try { if (w.document && w.document.getElementById('idDivTreePicker')) return w.document; } catch (e) { }
        for (var i = 0; i < w.frames.length; i++) { var d = findDoc(w.frames[i]); if (d) return d; }
        return null;
    };

    var doc = findDoc(window.top);
    if (!doc) {
        // bez dialógu: timesheet — uloženie množiny úloh + hodín za týždeň / predvyplnenie hodín
        var findTsDoc = function (w) {
            try { if (w.document && w.document.querySelector('table[id$="_leftpane_mainTable"]')) return w.document; } catch (e) { }
            for (var i = 0; i < w.frames.length; i++) { var d = findTsDoc(w.frames[i]); if (d) return d; }
            return null;
        };
        var tsDoc = findTsDoc(window.top);
        if (!tsDoc) { alert('Najprv otvor dialóg "Add an Existing Task".'); return; }
        var leftGrid = tsDoc.querySelector('table[id$="_leftpane_mainTable"]');
        var rightGrid = tsDoc.querySelector('table[id$="_rightpane_mainTable"]');
        var hdr = leftGrid.querySelector('tr').children;
        var pi = -1, ti = -1, ii2;
        for (ii2 = 0; ii2 < hdr.length; ii2++) {
            var tt = hdr[ii2].getAttribute('title');
            if (tt === 'Project Name') pi = ii2;
            else if (tt === 'Task Name') ti = ii2;
        }
        if (pi < 0 || ti < 0) { alert('V timesheete som nenašiel stĺpce Project Name / Task Name.'); return; }

        var WKEY = 'tsFilterWeekHours';
        var tsStore = tsDoc.defaultView.localStorage;
        var loadWeekHours = function () {
            try { return JSON.parse(tsStore.getItem(WKEY)) || {}; } catch (e2) { return {}; }
        };
        var saveWeekHours = function (all) { tsStore.setItem(WKEY, JSON.stringify(all)); };

        // kľúč týždňa z banneru "Period: 16. 11. 2026 0:00 - 22. 11. 2026 23:59"
        var parsePeriodKey = function () {
            var bar = tsDoc.getElementById('pageStatusBar') || tsDoc.body;
            var m = (bar.textContent || '').match(/Period:\s*(\d{1,2}\.\s*\d{1,2}\.\s*\d{4}).*?(\d{1,2}\.\s*\d{1,2}\.\s*\d{4})/i);
            if (m) return m[1].replace(/\s+/g, ' ') + '|' + m[2].replace(/\s+/g, ' ');
            var m2 = (tsDoc.defaultView.location.search || '').match(/tsUID=([^&]+)/i);
            return m2 ? decodeURIComponent(m2[1]) : '';
        };
        var periodKey = parsePeriodKey();
        // Actual riadky vpravo: pri showPlanned (default) je každý ľavý riadok = Actual + Planned
        var listTaskRows = function () {
            var leftRows = leftGrid.querySelectorAll('tr');
            var rightRows = rightGrid ? rightGrid.querySelectorAll('tr') : [];
            var leftBody = leftRows.length - 1, rightBody = Math.max(0, rightRows.length - 1);
            var step = (rightBody >= leftBody * 2 - 1) ? 2 : 1;
            var out = [], ri = 1;
            for (ii2 = 1; ii2 < leftRows.length; ii2++) {
                var ch = leftRows[ii2].children;
                var act = rightRows[ri] || null;
                ri += step;
                if (ch.length <= pi || ch.length <= ti) continue;
                var pj = (ch[pi].textContent || '').trim();
                var tk = (ch[ti].textContent || '').trim();
                if (!pj || !tk || /^total work$/i.test(pj)) continue;
                out.push({ key: NORM(pj) + '|*|' + NORM(tk), project: pj, task: tk, actualRow: act });
            }
            return out;
        };
        var win = tsDoc.defaultView;
        // oficiálne JSGrid API — DOM zápis (dblclick/editbox) hodnoty nezaregistruje
        var getJsGrid = function () {
            var el = tsDoc.querySelector('[id$="_TimesheetPartJSGridControl"]');
            var sat = null, grid = null;
            if (el && win[el.id + '_JSGridController']) sat = win[el.id + '_JSGridController'];
            if (!sat && win.timesheetComponent) {
                try {
                    if (win.timesheetComponent.get_TimesheetSatellite)
                        sat = win.timesheetComponent.get_TimesheetSatellite();
                } catch (e3) { }
            }
            if (sat) {
                try {
                    if (sat.GetJsGridControlInstance) grid = sat.GetJsGridControlInstance();
                    else if (sat.get_JsGridControlInstance) grid = sat.get_JsGridControlInstance();
                } catch (e4) { }
            }
            if (!grid && el && el.jsgrid) grid = el.jsgrid;
            return grid;
        };
        var propLoc = function (prop) {
            if (!prop) return '';
            if (prop.localizedValue != null && prop.localizedValue !== '') return String(prop.localizedValue);
            if (prop.dataValue != null && prop.dataValue !== '' && prop.dataValue !== 0)
                return String(prop.dataValue);
            return '';
        };
        var propHour = function (prop) {
            var raw = propLoc(prop).trim();
            var hm = raw.match(/^([\d]+([.,]\d+)?)\s*h?$/i);
            if (hm) return hm[1].replace(',', '.');
            // duration units: 60000 = 1h
            if (prop && typeof prop.dataValue === 'number' && prop.dataValue > 0)
                return String(prop.dataValue / 60000);
            return '';
        };
        var listRecordKeys = function (grid) {
            var keys = [], i, k;
            try {
                if (grid.GetViewInfo) {
                    var vi = grid.GetViewInfo();
                    if (vi && vi.length) return vi.slice ? vi.slice() : vi;
                }
            } catch (e5) { }
            try {
                var top = grid.GetTopRowIndex ? grid.GetTopRowIndex() : 0;
                var n = 0;
                while (n < 200) {
                    k = grid.GetRecordKeyByViewIndex(top + n);
                    if (k == null || k === '') break;
                    keys.push(k);
                    n++;
                }
                if (keys.length) return keys;
            } catch (e6) { }
            return keys;
        };
        // pevné poradie dní po–ne (št pred st pri matchi — diakritika)
        var WD = ['po', 'ut', 'st', 'št', 'pi', 'so', 'ne'];
        var weekdayIndex = function (label) {
            var s = String(label == null ? '' : label).toLowerCase().replace(/^\s+/, '');
            if (/^\d+$/.test(s)) {
                var n = parseInt(s, 10);
                return (n >= 0 && n <= 6) ? n : -1;
            }
            if (s.indexOf('št') === 0) return 3;
            if (s.indexOf('po') === 0) return 0;
            if (s.indexOf('ut') === 0) return 1;
            if (s.indexOf('st') === 0) return 2;
            if (s.indexOf('pi') === 0) return 4;
            if (s.indexOf('so') === 0) return 5;
            if (s.indexOf('ne') === 0) return 6;
            return -1;
        };
        // vals[] + days[] → kanonické [po…ne] (oprava starých posunutých / DOM zberov)
        var toWeekHours = function (vals, days) {
            var out = ['', '', '', '', '', '', ''], i, wi;
            vals = vals || [];
            for (i = 0; i < vals.length; i++) {
                wi = (days && days[i] != null) ? weekdayIndex(days[i]) : i;
                if (wi < 0) wi = i;
                if (wi >= 0 && wi < 7) out[wi] = vals[i];
            }
            return out;
        };
        // Total work / group — počíta PWA, nikdy nečítať ani nezapisovať
        var isTotalOrGroupProps = function (p, proj, task) {
            var lt = p && p.LineType && (p.LineType.dataValue != null ? p.LineType.dataValue : p.LineType.localizedValue);
            if (lt === 10 || lt === 40 || lt === '10' || lt === '40') return true;
            proj = String(proj || '');
            task = String(task || '');
            if (/total\s*work/i.test(proj) || /total\s*work/i.test(task)) return true;
            if (/^Project Name:/i.test(proj) || /^Project Name:/i.test(task)) return true;
            return false;
        };
        var collectHoursFromGrid = function (grid) {
            var keys = listRecordKeys(grid);
            var hours = {}, mapKeyToRk = {};
            keys.forEach(function (rk) {
                var rec;
                try { rec = grid.GetRecord(rk); } catch (e7) { return; }
                if (!rec || !rec.properties) return;
                var p = rec.properties;
                var proj = propLoc(p.TS_LINE_CACHED_PROJ_NAME).trim();
                var task = propLoc(p.TASK_NAME).trim() || propLoc(p.TS_LINE_CACHED_ASSIGN_NAME).trim();
                if (isTotalOrGroupProps(p, proj, task)) return;
                if (!proj || !task) return;
                // len riadky s priradením (nie súčty)
                var assn = p.ASSN_UID && (p.ASSN_UID.dataValue != null ? p.ASSN_UID.dataValue : p.ASSN_UID.localizedValue);
                if (!assn) return;
                var key = NORM(proj) + '|*|' + NORM(task);
                var vals = [], i, h;
                for (i = 0; i < 7; i++) {
                    h = propHour(p['TPD_col' + i + 'a']);
                    vals.push(h);
                }
                hours[key] = vals;
                mapKeyToRk[key] = rk;
            });
            return { days: WD.slice(), hours: hours, keyToRk: mapKeyToRk };
        };
        var countFilledHours = function (hoursMap) {
            var n = 0;
            Object.keys(hoursMap || {}).forEach(function (k) {
                (hoursMap[k] || []).forEach(function (h) { if (h !== '' && h != null) n++; });
            });
            return n;
        };
        // Work v PWA = duration units (1h = 60000); len Actual (TPD_colNa), NIE total/t
        var hourToDuration = function (h) {
            var n = parseFloat(String(h).replace(',', '.'));
            if (!(n > 0)) return 0;
            return Math.round(n * 60000);
        };
        var applyHoursViaGrid = function (grid, saved, onlyEmpty) {
            if (!saved || !saved.hours) return { filled: 0, tried: 0, err: 'žiadne uložené hodiny' };
            if (!win.SP || !SP.JsGrid || !SP.JsGrid.CreateUnvalidatedPropertyUpdate) {
                return { filled: 0, tried: 0, err: 'SP.JsGrid.CreateUnvalidatedPropertyUpdate nie je dostupný' };
            }
            var snap = collectHoursFromGrid(grid);
            var updates = [], tried = 0;
            Object.keys(saved.hours).forEach(function (key) {
                if (/total\s*work/i.test(key)) return; // nikdy Total work
                var rk = snap.keyToRk[key];
                if (!rk) return;
                var rec;
                try { rec = grid.GetRecord(rk); } catch (eSkip) { return; }
                if (!rec || !rec.properties) return;
                var p = rec.properties;
                var proj = propLoc(p.TS_LINE_CACHED_PROJ_NAME).trim();
                var task = propLoc(p.TASK_NAME).trim() || propLoc(p.TS_LINE_CACHED_ASSIGN_NAME).trim();
                if (isTotalOrGroupProps(p, proj, task)) return;
                var week = toWeekHours(saved.hours[key], saved.days);
                var cur = snap.hours[key] || [];
                var i, h, dur, upd;
                for (i = 0; i < 7; i++) {
                    h = week[i];
                    if (h === '' || h == null) continue;
                    tried++;
                    if (onlyEmpty && cur[i]) continue;
                    dur = hourToDuration(h);
                    if (!dur) continue;
                    try {
                        // len Actual TPD_colNa — Total work necháva PWA
                        upd = SP.JsGrid.CreateUnvalidatedPropertyUpdate(rk, 'TPD_col' + i + 'a', dur, false);
                        updates.push(upd);
                    } catch (e9) { }
                }
            });
            if (!updates.length) return { filled: 0, tried: tried, err: tried ? 'všetky bunky už majú hodnotu alebo sa nenašiel záznam' : 'žiadna zhoda úloh so uloženými hodinami' };
            try {
                var action = (SP.JsGrid.UserAction && SP.JsGrid.UserAction.UserEdit != null)
                    ? SP.JsGrid.UserAction.UserEdit : undefined;
                if (action != null) grid.UpdateProperties(updates, action);
                else grid.UpdateProperties(updates);
            } catch (e10) {
                return { filled: 0, tried: tried, err: 'UpdateProperties: ' + (e10.message || e10) };
            }
            return { filled: updates.length, tried: tried, err: '' };
        };
        var findHoursSource = function (taskKeys, allWh) {
            var scoreOf = function (wh) {
                var score = 0;
                if (!wh || !wh.hours) return 0;
                taskKeys.forEach(function (k) {
                    var vals = toWeekHours(wh.hours[k], wh.days);
                    for (var j = 0; j < vals.length; j++) {
                        if (vals[j] !== '' && vals[j] != null) { score++; break; }
                    }
                });
                return score;
            };
            if (periodKey && scoreOf(allWh[periodKey]) > 0) {
                return { key: periodKey, data: allWh[periodKey], sameWeek: true, score: scoreOf(allWh[periodKey]) };
            }
            // preferuj posledné vedomé uloženie pred náhodným starým týždňom („moky“)
            if (scoreOf(allWh['__last__']) > 0) {
                return { key: '__last__', data: allWh['__last__'], sameWeek: false, score: scoreOf(allWh['__last__']) };
            }
            var best = null, bestScore = 0, bestKey = '';
            Object.keys(allWh).forEach(function (pk) {
                if (pk === periodKey || pk === '__last__') return;
                var sc = scoreOf(allWh[pk]);
                if (sc > bestScore) { bestScore = sc; bestKey = pk; best = allWh[pk]; }
            });
            return bestScore > 0 ? { key: bestKey, data: best, sameWeek: false, score: bestScore } : null;
        };
        var pairsFromTasks = function (tasks) {
            var pairs = [], seen = {};
            tasks.forEach(function (t) {
                if (!seen[t.key]) { seen[t.key] = 1; pairs.push(t.key); }
            });
            return pairs;
        };
        // --- Prevziať úlohy z iného timesheetu (logika z bookmarklet.html) ---
        var currentTsUid = (function () {
            var m = (win.location.search || '').match(/[?&]tsUID=([^&]+)/i);
            return m ? decodeURIComponent(m[1]) : '';
        })();
        var waitUntil = function (check, description, timeout) {
            return new Promise(function (resolve, reject) {
                var started = Date.now();
                var timer = win.setInterval(function () {
                    try {
                        var result = check();
                        if (result) {
                            win.clearInterval(timer);
                            resolve(result);
                        } else if (Date.now() - started > (timeout || 30000)) {
                            win.clearInterval(timer);
                            reject(new Error(description));
                        }
                    } catch (errW) {
                        win.clearInterval(timer);
                        reject(errW);
                    }
                }, 200);
            });
        };
        var getTsController = function (page) {
            var keys = Object.keys(page), name = '', ki;
            for (ki = 0; ki < keys.length; ki++) {
                if (/_JSGridController$/.test(keys[ki])) { name = keys[ki]; break; }
            }
            var controller = name && page[name];
            return controller && controller._viewLoaded && controller._tableCache && controller.$8_5 ? controller : null;
        };
        // GetDataValue hodín: .NET ticks / JSGrid duration (60000=1h) / číslo hodín / „8h“
        var hourFromRaw = function (raw) {
            if (raw == null || raw === '') return '';
            if (typeof raw === 'object' && raw !== null) {
                if (typeof raw.dataValue === 'number') raw = raw.dataValue;
                else if (raw.localizedValue != null) raw = raw.localizedValue;
                else return '';
            }
            if (typeof raw === 'number') {
                if (!(raw > 0)) return '';
                if (raw >= 36000000000) return String(raw / 36000000000); // .NET TimeSpan ticks
                if (raw >= 60000) return String(raw / 60000); // JSGrid duration
                return String(raw); // už hodiny
            }
            var s = String(raw).trim();
            var hm = s.match(/^([\d]+([.,]\d+)?)\s*h?$/i);
            return hm ? hm[1].replace(',', '.') : '';
        };
        // withHours → { lines, hoursSnap }; inak len lines (spätná kompatibilita volaní)
        var readTsLines = function (controller, recordUtilities, withHours) {
            var idList = controller.GetAllLines() || [];
            var idMap = {}, ii;
            for (ii = 0; ii < idList.length; ii++) idMap[idList[ii]] = 1;
            var records = recordUtilities.getAllRecords(controller.get_tableCache()) || [];
            var lines = [], hours = {}, nOk = 0;
            records.forEach(function (record) {
                var k = record.key();
                if (!idMap[k]) return;
                nOk++;
                var project = record.GetDataValue('TS_LINE_CACHED_PROJ_NAME');
                var task = record.GetDataValue('TASK_NAME');
                var lt = record.GetDataValue('LineType');
                lines.push({
                    projectId: record.GetDataValue('PROJ_UID'),
                    taskId: record.GetDataValue('TASK_UID'),
                    assignmentId: record.GetDataValue('ASSN_UID'),
                    project: project,
                    task: task
                });
                if (!withHours) return;
                if (lt === 10 || lt === 40 || lt === '10' || lt === '40') return;
                if (!project || !task || /total\s*work/i.test(String(project)) || /total\s*work/i.test(String(task))) return;
                if (/^Project Name:/i.test(String(task)) || /^Project Name:/i.test(String(project))) return;
                if (!record.GetDataValue('ASSN_UID')) return; // bez ASSN = súčet / group
                var key = NORM(String(project)) + '|*|' + NORM(String(task));
                var vals = [], di, filledNew = 0, filledOld = 0;
                for (di = 0; di < 7; di++) {
                    vals.push(hourFromRaw(record.GetDataValue('TPD_col' + di + 'a')));
                    if (vals[di]) filledNew++;
                    if (hours[key] && hours[key][di]) filledOld++;
                }
                // Planned vs Actual — nechaj riadok s viac Actual hodinami
                if (!hours[key] || filledNew >= filledOld) hours[key] = vals;
            });
            if (nOk !== idList.length) throw new Error('Nepodarilo sa načítať všetky riadky timesheetu.');
            if (withHours) return { lines: lines, hoursSnap: { days: WD.slice(), hours: hours } };
            return lines;
        };
        var taskUidKey = function (line) {
            if (!line.projectId || !line.taskId) return null;
            return String(line.projectId).toLowerCase() + ':' + String(line.taskId).toLowerCase();
        };
        var compareTsLines = function (source, target) {
            var existing = {}, missing = [], unsupported = [];
            target.forEach(function (line) {
                var k = taskUidKey(line);
                if (k) existing[k] = 1;
            });
            source.forEach(function (line) {
                var k = taskUidKey(line);
                if (!k || !line.assignmentId) unsupported.push(line);
                else if (!existing[k]) {
                    existing[k] = 1;
                    missing.push(line);
                }
            });
            return { missing: missing, unsupported: unsupported };
        };
        var loadTsLines = function (page, withHours) {
            return waitUntil(function () { return getTsController(page); }, 'Timesheet sa nepodarilo načítať.').then(function (controller) {
                return new Promise(function (resolve, reject) {
                    var timer = win.setTimeout(function () { reject(new Error('Načítanie riadkov trvalo príliš dlho.')); }, 30000);
                    try {
                        controller.$8_5.loadAllRecords();
                        controller.$8_5.waitForAllRecordsToLoad(function () {
                            win.clearTimeout(timer);
                            try {
                                if (!page.PJ || !page.PJ.Utilities || !page.PJ.Utilities.RecordUtilities)
                                    throw new Error('PJ.Utilities.RecordUtilities nie je dostupné.');
                                resolve(readTsLines(controller, page.PJ.Utilities.RecordUtilities, !!withHours));
                            } catch (errR) { reject(errR); }
                        });
                    } catch (errL) {
                        win.clearTimeout(timer);
                        reject(errL);
                    }
                });
            });
        };
        var getTsPeriods = function () {
            return win.fetch('/_layouts/15/pwa/Timesheet/MyTSSummary.aspx', { credentials: 'same-origin' }).then(function (response) {
                if (!response.ok) throw new Error('Zoznam timesheetov sa nepodarilo načítať.');
                return response.text();
            }).then(function (html) {
                var page = new win.DOMParser().parseFromString(html, 'text/html');
                var rows = page.querySelectorAll('tr[tsuid]'), out = [], ri;
                for (ri = 0; ri < rows.length; ri++) {
                    var row = rows[ri];
                    var id = row.getAttribute('tsuid');
                    var label = row.cells[1] && row.cells[1].textContent.trim();
                    if (id && label && id.toLowerCase() !== currentTsUid.toLowerCase())
                        out.push({ id: id, label: label });
                }
                return out;
            });
        };
        var PENDKEY = 'tsFilterCopyPending';
        // withHours: vráti { lines, hoursSnap } — hodiny cez GetDataValue (spoľahlivejšie než JSGrid v iframe)
        var loadTsSource = function (id, withHours) {
            var frame = tsDoc.createElement('iframe');
            frame.id = 'tsFilterCopySrc';
            frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:1200px;height:800px;border:0';
            frame.tabIndex = -1;
            frame.setAttribute('aria-hidden', 'true');
            frame.src = '/Timesheet.aspx?tsUID=' + encodeURIComponent(id);
            tsDoc.body.appendChild(frame);
            return waitUntil(function () {
                var page = frame.contentWindow;
                return page && page.location.pathname.toLowerCase() === '/timesheet.aspx' && getTsController(page) && page;
            }, 'Zdrojový timesheet sa nepodarilo načítať.').then(function (page) {
                return loadTsLines(page, !!withHours).then(function (result) {
                    if (withHours) return result; // { lines, hoursSnap }
                    return { lines: result, hoursSnap: null };
                });
            }).then(function (payload) {
                if (frame.parentNode) frame.parentNode.removeChild(frame);
                return payload;
            }, function (err) {
                if (frame.parentNode) frame.parentNode.removeChild(frame);
                throw err;
            });
        };
        // po OK v SelectTaskDlg: počkaj na nové riadky a doplň Actual
        var applyHoursAfterDialog = function (hoursEntry) {
            if (!hoursEntry || !hoursEntry.hours) return Promise.resolve(null);
            return waitUntil(function () {
                var frames = tsDoc.querySelectorAll('iframe'), fi;
                for (fi = 0; fi < frames.length; fi++) {
                    if (/\/SelectTaskDlg\.aspx/i.test(frames[fi].src || '')) return null;
                }
                var g = getJsGrid();
                if (!g) return null;
                var snap = collectHoursFromGrid(g);
                var keys = Object.keys(hoursEntry.hours), found = 0, ki;
                for (ki = 0; ki < keys.length; ki++) {
                    if (snap.keyToRk[keys[ki]]) found++;
                }
                return found > 0 ? g : null;
            }, 'Po OK sa úlohy v gride neobjavili (alebo dialóg ostal otvorený).', 180000).then(function (g) {
                var r = applyHoursViaGrid(g, hoursEntry, true);
                if (!r.filled && r.tried && /už majú hodnotu/.test(r.err || ''))
                    r = applyHoursViaGrid(g, hoursEntry, false);
                try { tsStore.removeItem(PENDKEY); } catch (eClr) { }
                return r;
            });
        };
        var saveCopiedHours = function (hoursSnap) {
            if (!hoursSnap || !hoursSnap.hours) return { count: 0, entry: null };
            var normHours = {}, hc;
            Object.keys(hoursSnap.hours).forEach(function (key) {
                if (/total\s*work/i.test(key)) return;
                normHours[key] = toWeekHours(hoursSnap.hours[key], hoursSnap.days);
            });
            hc = countFilledHours(normHours);
            if (!hc) return { count: 0, entry: null };
            var entry = { days: WD.slice(), hours: normHours, preset: '__copy__' };
            var all = loadWeekHours();
            if (periodKey) all[periodKey] = entry;
            all['__last__'] = entry;
            saveWeekHours(all);
            tsStore.setItem(PENDKEY, '1');
            return { count: hc, entry: entry };
        };
        var clickSelectTaskOk = function (page) {
            var docP = page.document;
            var cands = docP.querySelectorAll('input[type="button"], input[type="submit"], button');
            var i, el, label;
            for (i = 0; i < cands.length; i++) {
                el = cands[i];
                label = ((el.value || '') + ' ' + (el.textContent || '') + ' ' + (el.id || '') + ' ' + (el.name || '')).toLowerCase();
                if (/\bok\b/.test(label) && !/cancel|zru[sš]/i.test(label)) {
                    try { el.click(); return true; } catch (eOk) { }
                }
            }
            return false;
        };
        var openTsAssignments = function (lines, withHours) {
            var controller = getTsController(win);
            if (!controller || typeof controller.ShowAddTaskDialog !== 'function')
                throw new Error('Okno výberu úloh nie je dostupné.');
            var existingFrames = [], fi, frames0 = tsDoc.querySelectorAll('iframe');
            for (fi = 0; fi < frames0.length; fi++) existingFrames.push(frames0[fi]);
            controller.ShowAddTaskDialog();
            return waitUntil(function () {
                var frames = tsDoc.querySelectorAll('iframe'), f, page;
                for (f = 0; f < frames.length; f++) {
                    if (existingFrames.indexOf(frames[f]) >= 0) continue;
                    if (!/\/SelectTaskDlg\.aspx/i.test(frames[f].src || '')) continue;
                    page = frames[f].contentWindow;
                    if (!page) return null;
                    if (page.model_idDivTreePicker && page.model_idDivTreePicker.get_loaded() && page.treepicker_idDivTreePicker)
                        return page;
                }
                return null;
            }, 'Okno výberu úloh sa nepodarilo otvoriť.').then(function (page) {
                var model = page.model_idDivTreePicker;
                var tree = page.treepicker_idDivTreePicker;
                var selected = 0, unavailable = [];
                lines.forEach(function (line) {
                    var node = model.getNodeById(line.assignmentId);
                    var properties = node && node.node && node.node.namedProperties;
                    if (!properties
                        || String(properties.projUid).toLowerCase() !== String(line.projectId).toLowerCase()
                        || String(properties.taskUid).toLowerCase() !== String(line.taskId).toLowerCase()) {
                        unavailable.push(line);
                        return;
                    }
                    var parents = model.expandTo(line.assignmentId);
                    if (!parents || !tree.$H_2) { unavailable.push(line); return; }
                    var ready = true, pi;
                    parents = parents.slice().reverse();
                    for (pi = 0; pi < parents.length; pi++) {
                        var item = tree.$H_2[parents[pi]];
                        if (!item) { ready = false; break; }
                        if (!item.get_childrenLoaded()) {
                            if (item.get_expanded()) item.collapse();
                            item.get_expander().click();
                        } else if (!item.get_expanded()) {
                            item.get_expander().click();
                        }
                        if (!item.get_childrenLoaded()) { ready = false; break; }
                    }
                    var leaf = tree.$H_2[line.assignmentId];
                    if (!ready || !leaf || !leaf.get_selectable() || leaf.get_checkBox().disabled || !tree.SelectItemById(line.assignmentId)) {
                        unavailable.push(line);
                        return;
                    }
                    selected++;
                });
                return new Promise(function (resolve) {
                    win.setTimeout(function () {
                        var autoOk = false;
                        if (selected > 0) autoOk = clickSelectTaskOk(page);
                        if (!selected) {
                            win.alert('Žiadna úloha sa neoznačila.\nV okne PWA zvoľ Cancel.'
                                + (unavailable.length ? '\nNedostupné: ' + unavailable.length : ''));
                        } else if (!autoOk) {
                            win.alert('Označené úlohy: ' + selected + '.\nV dialógu Add an Existing Task klikni OK.'
                                + (withHours ? '\nPo OK sa doplnia hodiny.' : ''));
                        }
                        resolve({ selected: selected, unavailable: unavailable.length, autoOk: autoOk });
                    }, 450);
                });
            });
        };
        var showPrevziatPanel = function (withHours) {
            if (!currentTsUid) {
                alert('Prevziať úlohy funguje len v detaile timesheetu (URL s tsUID).');
                return;
            }
            if (!win.fetch || !win.Promise || !win.DOMParser) {
                alert('Prehliadač nepodporuje fetch/Promise — prevzatie úloh nie je dostupné.');
                return;
            }
            if (tsDoc.getElementById('tsFilterCopyOverlay')) return;
            var overlay = tsDoc.createElement('div');
            overlay.id = 'tsFilterCopyOverlay';
            overlay.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:100000;background:rgba(0,0,0,.4);font:14px Segoe UI,sans-serif;display:flex;align-items:center;justify-content:center';
            var panel = tsDoc.createElement('div');
            panel.style.cssText = 'box-sizing:border-box;width:min(460px,100%);padding:18px 16px;background:#fff;color:#242424;box-shadow:0 8px 28px rgba(0,0,0,.25)';
            var heading = tsDoc.createElement('div');
            heading.style.cssText = 'font-weight:bold;font-size:16px;margin:0 0 12px;color:#0072c6';
            heading.textContent = withHours
                ? 'Prevziať úlohy + hodiny z iného TS'
                : 'Prevziať úlohy z iného timesheetu';
            var lab = tsDoc.createElement('label');
            lab.style.cssText = 'display:block;margin:0 0 6px';
            lab.textContent = 'Zdrojový timesheet';
            var sel = tsDoc.createElement('select');
            sel.style.cssText = 'box-sizing:border-box;width:100%;padding:6px;font:13px Segoe UI,sans-serif';
            sel.disabled = true;
            var status = tsDoc.createElement('div');
            status.style.cssText = 'min-height:20px;margin:10px 0;color:#555';
            status.textContent = 'Načítavam obdobia…';
            var actions = tsDoc.createElement('div');
            actions.style.cssText = 'text-align:right;margin-top:8px';
            var btnCancel = tsDoc.createElement('button');
            btnCancel.type = 'button';
            btnCancel.textContent = 'Zrušiť';
            btnCancel.style.cssText = 'font:12px Segoe UI,sans-serif;padding:4px 12px;margin-left:6px;cursor:pointer';
            var btnGo = tsDoc.createElement('button');
            btnGo.type = 'button';
            btnGo.textContent = withHours ? 'Prevziať s hodinami' : 'Prevziať';
            btnGo.disabled = true;
            btnGo.style.cssText = 'font:12px Segoe UI,sans-serif;padding:4px 12px;margin-left:6px;cursor:pointer;background:#0072c6;color:#fff;border:1px solid #0072c6';
            actions.appendChild(btnCancel);
            actions.appendChild(btnGo);
            panel.appendChild(heading);
            panel.appendChild(lab);
            panel.appendChild(sel);
            panel.appendChild(status);
            panel.appendChild(actions);
            overlay.appendChild(panel);
            tsDoc.body.appendChild(overlay);
            btnCancel.onclick = function () { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); };
            getTsPeriods().then(function (periods) {
                periods.forEach(function (period) {
                    var opt = tsDoc.createElement('option');
                    opt.value = period.id;
                    opt.textContent = period.label;
                    sel.appendChild(opt);
                });
                status.textContent = periods.length ? '' : 'Nenašli sa iné timesheety v aktuálnom zobrazení.';
                sel.disabled = btnGo.disabled = !periods.length;
            }).catch(function (err) { status.textContent = err.message || String(err); });
            btnGo.onclick = function () {
                btnGo.disabled = sel.disabled = btnCancel.disabled = true;
                status.textContent = withHours
                    ? 'Načítavam úlohy a Actual hodiny zo zdroja…'
                    : 'Načítavam a porovnávam úlohy…';
                Promise.all([loadTsSource(sel.value, !!withHours), loadTsLines(win)]).then(function (results) {
                    var srcPayload = results[0];
                    var srcLines = srcPayload.lines;
                    var comparison = compareTsLines(srcLines, results[1]);
                    var saved = { count: 0, entry: null };
                    if (withHours) {
                        saved = saveCopiedHours(srcPayload.hoursSnap);
                        if (!saved.count) {
                            status.textContent = 'Varovanie: zo zdroja 0 hodín (skontroluj Actual na zdroji). Úlohy aj tak prenesiem.';
                        }
                    }
                    if (!comparison.missing.length) {
                        if (withHours && saved.entry) {
                            if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
                            status.textContent = 'Doplńam hodiny do existujúcich úloh…';
                            return applyHoursAfterDialog(saved.entry).then(function (r) {
                                if (!r) return;
                                win.alert('Úlohy už boli v timesheete.\nPredvyplnené Actual: ' + r.filled + ' buniek (skúšaných ' + r.tried + ').'
                                    + (r.err && !r.filled ? '\n' + r.err : '')
                                    + '\nSkontroluj a ulož (Save).');
                            });
                        }
                        status.textContent = comparison.unsupported.length
                            ? 'Žiadne chýbajúce úlohy. Nepodporované riadky: ' + comparison.unsupported.length + '.'
                            : 'Všetky úlohy už existujú v aktuálnom timesheete.';
                        sel.disabled = btnCancel.disabled = btnGo.disabled = false;
                        return;
                    }
                    if (comparison.unsupported.length)
                        win.alert('Niektoré riadky sa nedajú preniesť: ' + comparison.unsupported.length + '.');
                    if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
                    return openTsAssignments(comparison.missing, !!withHours).then(function (selInfo) {
                        if (!withHours || !saved.entry || !selInfo || !selInfo.selected) return;
                        return applyHoursAfterDialog(saved.entry).then(function (r) {
                            if (!r) return;
                            win.alert('Predvyplnené Actual zo zdroja: ' + r.filled + ' buniek (skúšaných ' + r.tried + ').'
                                + (r.err && !r.filled ? '\n' + r.err : '')
                                + '\nSkontroluj dni po–ne a ulož (Save).');
                        });
                    });
                }).catch(function (err) {
                    status.textContent = err.message || String(err);
                    sel.disabled = btnCancel.disabled = btnGo.disabled = false;
                    try {
                        if (!tsDoc.getElementById('tsFilterCopyOverlay')) { /* overlay už zatvorený */ }
                        else { sel.disabled = btnCancel.disabled = btnGo.disabled = false; }
                    } catch (eX) { }
                    win.alert('Prevzatie: ' + (err.message || err));
                });
            };
        };

        // vlastný dialóg — window.confirm na PWA často „zmizne“ / neukáže sa
        var askChoice = function (title, text, onFill, onSave, onClear, onCopy, onCopyHours, onDeleteTasks) {
            var old = tsDoc.getElementById('tsFilterAsk');
            if (old) old.parentNode.removeChild(old);
            var md = tsDoc.createElement('div');
            md.id = 'tsFilterAsk';
            md.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:99999;background:rgba(0,0,0,.35);font:13px Segoe UI,sans-serif';
            var pn = tsDoc.createElement('div');
            pn.style.cssText = 'position:absolute;left:50%;top:38%;transform:translate(-50%,-50%);background:#fff;border:1px solid #0072c6;box-shadow:0 4px 16px rgba(0,0,0,.3);padding:14px 16px;min-width:340px;max-width:560px;color:#333';
            var h = tsDoc.createElement('div');
            h.style.cssText = 'font-weight:bold;margin:0 0 8px;color:#0072c6';
            var verTag2 = tsDoc.createElement('span');
            verTag2.style.cssText = 'float:right;margin-left:10px;font:10px Segoe UI,sans-serif;font-weight:normal;color:#8aa';
            verTag2.textContent = 'v ' + VER;
            h.appendChild(verTag2);
            h.appendChild(tsDoc.createTextNode(title));
            var p = tsDoc.createElement('div');
            p.style.cssText = 'white-space:pre-wrap;margin:0 0 12px;line-height:1.35';
            p.textContent = text;
            var row = tsDoc.createElement('div');
            row.style.cssText = 'text-align:right';
            var mk = function (label, primary, fn) {
                var b = tsDoc.createElement('button');
                b.type = 'button';
                b.textContent = label;
                b.style.cssText = 'font:12px Segoe UI,sans-serif;padding:4px 12px;margin-left:6px;margin-top:4px;cursor:pointer;'
                    + (primary ? 'background:#0072c6;color:#fff;border:1px solid #0072c6;' : 'background:#f5f5f5;border:1px solid #aaa;');
                b.addEventListener('click', function () {
                    if (md.parentNode) md.parentNode.removeChild(md);
                    fn();
                });
                row.appendChild(b);
                return b;
            };
            pn.appendChild(h);
            pn.appendChild(p);
            pn.appendChild(row);
            md.appendChild(pn);
            tsDoc.body.appendChild(md);
            if (onFill) mk('Predvyplniť hodiny', true, onFill);
            if (onCopy) mk('Prevziať úlohy z iného TS', !onFill, onCopy);
            if (onCopyHours) mk('Prevziať úlohy z iného TS s hodnotami', false, onCopyHours);
            if (onSave) mk('Uložiť množinu + hodiny', !onFill && !onCopy && !onCopyHours, onSave);
            if (onClear) mk('Vymazať hodiny na timesheete', false, onClear);
            if (onDeleteTasks) mk('Vymazať úlohy z timesheetu', false, onDeleteTasks);
            mk('Zrušiť', false, function () { });
        };

        var grid = getJsGrid();
        if (!grid) {
            alert('Nenašiel som JSGrid timesheetu (GetJsGridControlInstance). Obnov stránku a skús znova.');
            return;
        }
        var gridSnap = collectHoursFromGrid(grid);
        var pairs = Object.keys(gridSnap.hours);
        if (!pairs.length) {
            // fallback na DOM zoznam úloh (aspoň množina)
            pairs = pairsFromTasks(listTaskRows());
        }
        // prázdny timesheet: stále ponúkni Prevziať úlohy (ak je tsUID)
        if (!pairs.length && !currentTsUid) {
            alert('V timesheete som nenašiel žiadne úlohy.');
            return;
        }

        var allWh = loadWeekHours();
        var src = pairs.length ? findHoursSource(pairs, allWh) : null;

        var doSave = function () {
            if (!pairs.length) { alert('Nie sú žiadne úlohy na uloženie.'); return; }
            var tsName = win.prompt('Názov množiny:');
            if (!tsName) return;
            var snap = collectHoursFromGrid(grid);
            var savePairs = Object.keys(snap.hours);
            if (!savePairs.length) savePairs = pairs;
            // normalizuj na po–ne (7 slotov)
            var normHours = {};
            savePairs.forEach(function (k) {
                normHours[k] = toWeekHours(snap.hours[k], snap.days);
            });
            var tsPresets;
            try { tsPresets = JSON.parse(tsStore.getItem('tsFilterPresets')) || {}; } catch (e2) { tsPresets = {}; }
            tsPresets[tsName] = savePairs;
            tsStore.setItem('tsFilterPresets', JSON.stringify(tsPresets));
            var entry = { days: WD.slice(), hours: normHours, preset: tsName };
            var hc = countFilledHours(normHours);
            if (periodKey) allWh[periodKey] = entry;
            allWh['__last__'] = entry;
            saveWeekHours(allWh);
            alert('Množina "' + tsName + '" uložená (' + savePairs.length + ' úloh, ' + hc + ' hodín. buniek, dni po–ne).'
                + (hc === 0 ? '\n\nVAROVANIE: nenačítali sa hodiny z gridu.' : '')
                + '\nÚlohy: dialóg → Použiť.\nHodiny: znova PWA filter na timesheete.');
        };
        var doFill = function () {
            if (!src) { alert('Nie sú uložené hodiny.'); return; }
            var r = applyHoursViaGrid(grid, src.data, true);
            // ak sú bunky už plné (posun / moky), ponúkni prepísanie
            if (!r.filled && r.tried && /už majú hodnotu/.test(r.err || '')) {
                if (!win.confirm('Cieľové Actual bunky už majú hodnotu (možno posunuté alebo skúšobné).\nPrepísať ich uloženými hodinami podľa dní po–ne?')) return;
                r = applyHoursViaGrid(grid, src.data, false);
            }
            if (r.err && !r.filled) {
                alert('Predvyplnenie zlyhalo: ' + r.err + '\n(skúšaných: ' + r.tried + ')');
                return;
            }
            try { tsStore.removeItem(PENDKEY); } catch (eP) { }
            alert('Predvyplnené cez JSGrid: ' + r.filled + ' buniek Actual (skúšaných: ' + r.tried + ').'
                + '\nZdroj: ' + (src.key === '__last__' ? 'posledné uložené' : src.key.replace('|', ' – '))
                + '\nSkontroluj dni po–ne a ulož (Save).');
        };
        // vymazať Actual bunky na timesheete (Total work nechá PWA)
        var clearHoursOnGrid = function (g) {
            if (!win.SP || !SP.JsGrid || !SP.JsGrid.CreateUnvalidatedPropertyUpdate)
                return { cleared: 0, err: 'SP.JsGrid.CreateUnvalidatedPropertyUpdate nie je dostupný' };
            var snap = collectHoursFromGrid(g);
            var updates = [], tried = 0;
            Object.keys(snap.keyToRk).forEach(function (key) {
                var rk = snap.keyToRk[key], cur = snap.hours[key] || [], i, upd;
                var rec;
                try { rec = g.GetRecord(rk); } catch (eC) { return; }
                if (!rec || !rec.properties) return;
                var p = rec.properties;
                var proj = propLoc(p.TS_LINE_CACHED_PROJ_NAME).trim();
                var task = propLoc(p.TASK_NAME).trim() || propLoc(p.TS_LINE_CACHED_ASSIGN_NAME).trim();
                if (isTotalOrGroupProps(p, proj, task)) return;
                for (i = 0; i < 7; i++) {
                    if (!cur[i]) continue;
                    tried++;
                    try {
                        upd = SP.JsGrid.CreateUnvalidatedPropertyUpdate(rk, 'TPD_col' + i + 'a', 0, false);
                        updates.push(upd);
                    } catch (eU) { }
                }
            });
            if (!updates.length) return { cleared: 0, tried: tried, err: tried ? '' : 'žiadne Actual hodiny na vymazanie' };
            try {
                var action = (SP.JsGrid.UserAction && SP.JsGrid.UserAction.UserEdit != null)
                    ? SP.JsGrid.UserAction.UserEdit : undefined;
                if (action != null) g.UpdateProperties(updates, action);
                else g.UpdateProperties(updates);
            } catch (eUp) {
                return { cleared: 0, tried: tried, err: 'UpdateProperties: ' + (eUp.message || eUp) };
            }
            return { cleared: updates.length, tried: tried, err: '' };
        };
        // Mazanie úloh: server-side JSOM/REST (TimeSheetLine.deleteObject + TimeSheet.update).
        // Klientsky ribbon/DeleteRecords na tomto PWA nezmazáva spoľahlivo (duchové riadky).
        var GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        var collectDeletableKeys = function (g) {
            var snap = collectHoursFromGrid(g);
            var keys = [], seen = {}, k;
            Object.keys(snap.keyToRk || {}).forEach(function (path) {
                k = snap.keyToRk[path];
                if (k != null && k !== '' && !seen[String(k)]) {
                    seen[String(k)] = 1;
                    keys.push(String(k));
                }
            });
            return keys;
        };
        var getRequestDigest = function () {
            var el = tsDoc.getElementById('__REQUESTDIGEST');
            if (el && el.value) return Promise.resolve(el.value);
            return win.fetch('/_api/contextinfo', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Accept': 'application/json;odata=verbose' }
            }).then(function (r) {
                if (!r.ok) throw new Error('contextinfo HTTP ' + r.status);
                return r.json();
            }).then(function (j) {
                return j.d.GetContextWebInformation.FormDigestValue;
            });
        };
        var probePeriodIdOnPage = function () {
            var found = '', tryVal = function (v) {
                if (found) return;
                if (v && typeof v === 'object' && typeof v.toString === 'function'
                    && GUID_RE.test(String(v.toString()))) { found = String(v.toString()); return; }
                if (typeof v === 'string' && GUID_RE.test(v)) found = v;
            };
            var scanObj = function (obj, depth) {
                if (!obj || found || depth > 2) return;
                var k, v, lk;
                try {
                    for (k in obj) {
                        if (found) break;
                        lk = String(k).toLowerCase();
                        if (!/period/.test(lk) || /periodic|peripheral/.test(lk)) continue;
                        try {
                            v = obj[k];
                            if (typeof v === 'function') {
                                try { v = obj[k](); } catch (eF) { continue; }
                            }
                            tryVal(v);
                            if (!found && v && typeof v === 'object') {
                                if (v.get_id) try { tryVal(v.get_id()); } catch (eId) { }
                                if (v.Id) tryVal(v.Id);
                            }
                        } catch (eK) { }
                    }
                } catch (eScan) { }
            };
            scanObj(win, 0);
            try {
                if (win.timesheetComponent) {
                    scanObj(win.timesheetComponent, 0);
                    if (win.timesheetComponent.get_TimesheetSatellite)
                        scanObj(win.timesheetComponent.get_TimesheetSatellite(), 1);
                }
            } catch (eTc) { }
            scanObj(getTsController(win), 1);
            var inputs = tsDoc.querySelectorAll('input[type="hidden"]'), ii, nm, vv;
            for (ii = 0; ii < inputs.length && !found; ii++) {
                nm = ((inputs[ii].name || '') + ' ' + (inputs[ii].id || '')).toLowerCase();
                vv = inputs[ii].value || '';
                if (/period/.test(nm) && GUID_RE.test(vv)) found = vv;
            }
            return found;
        };
        var parseEuDate = function (s) {
            var m = String(s || '').match(/(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/);
            return m ? new Date(parseInt(m[3], 10), parseInt(m[2], 10) - 1, parseInt(m[1], 10)) : null;
        };
        var odataDate = function (v) {
            if (!v) return null;
            if (v instanceof Date) return v;
            if (typeof v === 'string') {
                var m = v.match(/\/Date\((-?\d+)(?:[+-]\d+)?\)\//);
                if (m) return new Date(parseInt(m[1], 10));
                var d = new Date(v);
                return isNaN(d.getTime()) ? null : d;
            }
            return null;
        };
        var sameDay = function (a, b) {
            return a && b && a.getFullYear() === b.getFullYear()
                && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
        };
        var resolvePeriodId = function () {
            var probed = probePeriodIdOnPage();
            if (probed) return Promise.resolve(probed);
            var tsUid = currentTsUid;
            var pk = periodKey ? periodKey.split('|') : [];
            var startEu = parseEuDate(pk[0]), endEu = parseEuDate(pk[1]);
            return win.fetch('/_api/ProjectServer/TimeSheetPeriods?$expand=TimeSheet', {
                credentials: 'same-origin',
                headers: { 'Accept': 'application/json;odata=verbose' }
            }).then(function (r) {
                if (!r.ok) throw new Error('TimeSheetPeriods HTTP ' + r.status);
                return r.json();
            }).then(function (j) {
                var results = (j.d && (j.d.results || j.d)) || [];
                if (!results.length && j.value) results = j.value;
                var i, p, ts, id, st, en, tsId;
                // 1) zhoda TimeSheet.Id == tsUID
                if (tsUid) {
                    for (i = 0; i < results.length; i++) {
                        p = results[i];
                        ts = p.TimeSheet || p.timeSheet;
                        tsId = ts && (ts.Id || ts.id);
                        if (tsId && String(tsId).toLowerCase() === String(tsUid).toLowerCase()) {
                            id = p.Id || p.id;
                            if (id) return String(id);
                        }
                    }
                }
                // 2) zhoda dátumu obdobia z bannera
                if (startEu && endEu) {
                    for (i = 0; i < results.length; i++) {
                        p = results[i];
                        st = odataDate(p.Start || p.start || p.StartDate);
                        en = odataDate(p.End || p.end || p.Finish || p.finish || p.EndDate);
                        if (sameDay(st, startEu) && sameDay(en, endEu)) {
                            id = p.Id || p.id;
                            if (id) return String(id);
                        }
                    }
                }
                throw new Error('Nenašiel som Period GUID (tsUID=' + (tsUid || '?')
                    + ', period=' + (periodKey || '?') + ').');
            });
        };
        var deleteLinesViaJsom = function (periodId, lineIds) {
            return new Promise(function (resolve, reject) {
                if (!win.PS || !PS.ProjectContext) {
                    reject(new Error('PS.ProjectContext nie je k dispozícii'));
                    return;
                }
                var ctx = PS.ProjectContext.get_current();
                var ts = ctx.get_timeSheetPeriods().getByGuid(periodId).get_timeSheet();
                var lines = ts.get_lines();
                var i, line;
                for (i = 0; i < lineIds.length; i++) {
                    line = lines.getByGuid(lineIds[i]);
                    line.deleteObject();
                }
                ts.update();
                ctx.executeQueryAsync(
                    function () { resolve({ method: 'jsom', deleted: lineIds.length }); },
                    function (sender, args) {
                        reject(new Error('JSOM: ' + (args && args.get_message ? args.get_message() : 'query failed')));
                    }
                );
            });
        };
        var restPost = function (url, digest) {
            return win.fetch(url, {
                method: 'POST',
                credentials: 'same-origin',
                headers: {
                    'Accept': 'application/json;odata=verbose',
                    'Content-Type': 'application/json;odata=verbose',
                    'X-RequestDigest': digest
                }
            }).then(function (r) {
                if (r.ok || r.status === 204) return r;
                return r.text().then(function (t) {
                    throw new Error('HTTP ' + r.status + ' ' + url.replace(/.*TimeSheetPeriods/, '…')
                        + ': ' + String(t || '').slice(0, 180));
                });
            });
        };
        var deleteLinesViaRest = function (periodId, lineIds, digest) {
            var base = "/_api/ProjectServer/TimeSheetPeriods('" + periodId + "')/TimeSheet";
            var chain = Promise.resolve(), deleted = 0;
            lineIds.forEach(function (lid) {
                chain = chain.then(function () {
                    return restPost(base + "/Lines('" + lid + "')/deleteObject()", digest)
                        .then(function () { deleted++; });
                });
            });
            return chain.then(function () {
                return restPost(base + '/update()', digest);
            }).then(function () {
                return { method: 'rest', deleted: deleted };
            });
        };
        var doClear = function () {
            if (!win.confirm('Vymazať Actual hodiny na tomto timesheete a aj uložené hodiny v prehliadači?\n(Úlohy ostanú. Total work prepočíta PWA. Potom Save.)')) return;
            var r = clearHoursOnGrid(grid);
            tsStore.removeItem(WKEY);
            try { tsStore.removeItem(PENDKEY); } catch (eP2) { }
            if (r.err && !r.cleared) {
                alert('LocalStorage vymazané, ale hodiny na TS: ' + r.err);
                return;
            }
            alert('Vymazané Actual buniek: ' + r.cleared
                + '.\nUložené hodiny v prehliadači tiež.\nSkontroluj timesheet a ulož (Save).');
        };
        var doDeleteTasks = function () {
            if (!pairs.length) { alert('V timesheete nie sú úlohy.'); return; }
            var keys = collectDeletableKeys(grid);
            if (!keys.length) {
                alert('Nenašiel som TS_LINE_UID úloh na zmazanie.');
                return;
            }
            if (!win.confirm('Naozaj zmazať VŠETKY úlohy z tohto timesheetu (' + keys.length + ')?\n'
                + 'Zmaže ich na serveri (PWA API) a stránka sa obnoví.\n'
                + 'Neuložené zmeny v gride sa stratia.')) return;

            resolvePeriodId().then(function (periodId) {
                return deleteLinesViaJsom(periodId, keys).catch(function (eJ) {
                    return getRequestDigest().then(function (digest) {
                        return deleteLinesViaRest(periodId, keys, digest).catch(function (eR) {
                            throw new Error((eJ && eJ.message ? eJ.message + '\n' : '')
                                + (eR && eR.message ? eR.message : String(eR)));
                        });
                    });
                });
            }).then(function (res) {
                alert('Zmazané na serveri: ' + (res && res.deleted != null ? res.deleted : keys.length)
                    + ' (' + (res && res.method ? res.method : '?') + ').\nStránka sa teraz obnoví.');
                try { win.location.reload(); } catch (eRel) { tsDoc.location.reload(); }
            }).catch(function (err) {
                alert('Mazanie úloh zlyhalo.\n'
                    + (err && err.message ? err.message : String(err))
                    + '\n\nSkús Discard/obnoviť timesheet a znova, alebo ručne Tasks → Remove Task.'
                    + '\n(lineIds: ' + keys.slice(0, 3).join(', ') + (keys.length > 3 ? '…' : '') + ')');
            });
        };

        var pendingCopy = false;
        try { pendingCopy = tsStore.getItem(PENDKEY) === '1'; } catch (ePend) { }
        var srcLabel = src
            ? (src.key === '__last__' ? 'posledné uložené' : src.key.replace('|', ' – '))
            : '';
        var askText = 'Úloh v gride: ' + pairs.length + '.'
            + (src
                ? '\n\nNájdené uložené hodiny: ' + srcLabel
                    + (src.sameWeek ? ' (tento týždeň)' : ' (iný zdroj, zhoda ' + src.score + '/' + pairs.length + ')')
                    + (pendingCopy ? '\n(po prevzatí z iného TS — môžeš Predvyplniť hodiny)' : '')
                    + '\nStaré skúšobné: Vymazať hodiny na timesheete.'
                : '\n\nZatiaľ nie sú uložené hodiny na predvyplnenie.')
            + (currentTsUid
                ? '\n\nPrevziať úlohy otvorí dialóg PWA (Add an Existing Task) — OK sa skúsi kliknúť samo.'
                    + '\nS hodnotami: po pridaní úloh sa doplnia len Actual (Total work počíta PWA).'
                : '')
            + '\n\nVymazať hodiny = Actual na TS + localStorage.'
            + '\nVymazať úlohy = zmazanie na serveri (PWA API) + obnovenie stránky.';
        askChoice(
            'PWA filter — timesheet',
            askText,
            src ? doFill : null,
            pairs.length ? doSave : null,
            pairs.length || src ? doClear : null,
            currentTsUid ? function () { showPrevziatPanel(false); } : null,
            currentTsUid ? function () { showPrevziatPanel(true); } : null,
            pairs.length ? doDeleteTasks : null
        );
        return;
    }

    var picker = doc.getElementById('idDivTreePicker');
    var tree = picker.querySelector('.tree-results');
    var old = doc.getElementById('tsFilterBox');
    if (old) { old.focus(); old.select(); return; }

    // spoločný podfarbený panel pre všetky naše prvky
    var uiPanel = doc.createElement('div');
    uiPanel.style.cssText = 'background:#eef6fc;border:1px solid #d0e4f5;border-radius:6px;padding:6px 8px;margin:0 0 6px';
    picker.insertBefore(uiPanel, picker.firstChild);

    var box = doc.createElement('input');
    box.id = 'tsFilterBox';
    box.type = 'text';
    box.placeholder = 'Hľadať projekt/úlohu… (Esc = zrušiť filter)';
    box.style.cssText = 'display:block;width:100%;box-sizing:border-box;margin:0 0 4px;padding:4px 6px;border:1px solid #0072c6;font:12px Segoe UI,sans-serif;outline:none';
    uiPanel.appendChild(box);

    var nvWrap = doc.createElement('div');
    nvWrap.style.cssText = 'display:block;margin:0 0 4px;font:11px Segoe UI,sans-serif;color:#444';
    // drobné označenie verzie vpravo hore
    var verTag = doc.createElement('span');
    verTag.style.cssText = 'float:right;margin-left:8px;font:10px Segoe UI,sans-serif;color:#8aa';
    verTag.textContent = 'PWA filter v ' + VER;
    nvWrap.appendChild(verTag);
    var nvLab = doc.createElement('label');
    nvLab.style.cssText = 'cursor:pointer';
    var nvBox = doc.createElement('input');
    nvBox.type = 'checkbox';
    nvBox.style.cssText = 'vertical-align:middle;margin:0 4px 0 0';
    nvLab.appendChild(nvBox);
    nvLab.appendChild(doc.createTextNode('zahrnúť aj položky "Nevykazovat"'));
    nvWrap.appendChild(nvLab);
    var hitInfo = doc.createElement('span');
    hitInfo.style.cssText = 'margin-left:10px;color:#0072c6';
    nvWrap.appendChild(hitInfo);
    uiPanel.appendChild(nvWrap);

    // --- uložené množiny zaškrtnutých úloh (localStorage origin-u PWA) ---
    var PKEY = 'tsFilterPresets';
    var store = doc.defaultView.localStorage;
    var loadPresets = function () { try { return JSON.parse(store.getItem(PKEY)) || {}; } catch (e) { return {}; } };
    var savePresets = function (ps) { store.setItem(PKEY, JSON.stringify(ps)); };

    // úlohu identifikuje cesta normalizovaných názvov od projektu po úlohu
    var pathOf = function (item) {
        var parts = [], el = item;
        while (el && el !== tree) {
            if (el.getAttribute && el.getAttribute('role') === 'treeitem'
                && !(el.classList.contains('outer-children-container') || el.classList.contains('inner-children-container'))) {
                var r = rowOf(el);
                if (r) parts.unshift(NORM(r.textContent || ''));
            }
            el = el.parentElement;
        }
        return parts.join('|');
    };
    var dispPathOf = function (item) {
        var parts = [], el = item;
        while (el && el !== tree) {
            if (el.getAttribute && el.getAttribute('role') === 'treeitem'
                && !(el.classList.contains('outer-children-container') || el.classList.contains('inner-children-container'))) {
                var r = rowOf(el);
                if (r) parts.unshift((r.textContent || '').trim());
            }
            el = el.parentElement;
        }
        return parts.join(' → ');
    };
    var checkboxByPath = function () {
        var map = {};
        tree.querySelectorAll('input[type=checkbox]').forEach(function (cb) {
            if (!cb.disabled) {
                var it = cb.closest('[role="treeitem"]');
                if (it) {
                    var path = pathOf(it);
                    var entry = { cb: cb, disp: dispPathOf(it) };
                    map[path] = entry;
                    // voľný kľúč pre množiny z timesheetu: projekt|*|úloha bez [id] prefixu
                    var segs = path.split('|');
                    var loose = segs[0] + '|*|' + segs[segs.length - 1].replace(/^\[\d+\]\s*/, '');
                    if (!map[loose]) map[loose] = entry;
                }
            }
        });
        return map;
    };

    var psWrap = doc.createElement('div');
    psWrap.style.cssText = 'margin:0 0 4px;font:11px Segoe UI,sans-serif;color:#444';
    var psSel = doc.createElement('select');
    psSel.style.cssText = 'font:11px Segoe UI,sans-serif;min-width:140px';
    psWrap.appendChild(psSel);
    var mkBtn = function (txt) {
        var btn = doc.createElement('button');
        btn.type = 'button';
        btn.textContent = txt;
        btn.style.cssText = 'font:11px Segoe UI,sans-serif;margin-left:4px;padding:1px 6px;cursor:pointer';
        psWrap.appendChild(btn);
        return btn;
    };
    var btnUse = mkBtn('Použiť'), btnSave = mkBtn('Uložiť'), btnDel = mkBtn('Zmazať'), btnShow = mkBtn('Prehľad');
    var psInfo = doc.createElement('span');
    psInfo.style.cssText = 'margin-left:6px;color:#666';
    psWrap.appendChild(psInfo);

    // --- modálny prehľad množín: vľavo zoznam, vpravo obsah vybranej ---
    var modal = null, modalList = null, modalItems = null, modalInfo = null, modalSel = '';
    var applyPreset = function (name) {
        var want = loadPresets()[name] || [];
        var map = checkboxByPath();
        var found = 0;
        want.forEach(function (pt) {
            var e = map[pt];
            if (e) { found++; if (!e.cb.checked) e.cb.click(); }
        });
        updateCount();
        return 'Nastavené ' + found + '/' + want.length + (found < want.length ? ' (zvyšok v strome nie je)' : '');
    };
    var renderModal = function () {
        var ps = loadPresets();
        var names = Object.keys(ps).sort();
        modalList.innerHTML = '';
        if (!names.length) modalList.textContent = '(žiadne množiny)';
        names.forEach(function (k) {
            var row = doc.createElement('div');
            row.textContent = k;
            row.style.cssText = 'padding:3px 8px;cursor:pointer' + (k === modalSel ? ';background:#cde6f7;font-weight:bold' : '');
            row.addEventListener('click', function () { modalSel = k; renderModal(); });
            modalList.appendChild(row);
        });
        modalItems.innerHTML = '';
        if (!modalSel || !ps[modalSel]) { modalItems.textContent = 'Vyber množinu vľavo.'; return; }
        var map = checkboxByPath();
        ps[modalSel].forEach(function (pt) {
            var e = map[pt], line = doc.createElement('div');
            // hlavný text = názov úlohy, cesta k nej menším sivo (nekončí mimo okna)
            var parts = e ? e.disp.split(' → ') : pt.split('|');
            var task = parts.pop();
            line.style.cssText = 'margin:1px 0';
            if (e) {
                line.textContent = (e.cb.checked ? '☑ ' : '☐ ') + task;
            } else {
                line.textContent = '✗ ' + task;
                line.style.color = '#a00';
                line.title = 'Už nie je v strome';
            }
            if (parts.length) {
                var path = doc.createElement('span');
                path.style.cssText = 'color:#888;font-size:10px';
                path.textContent = '  (' + parts.join(' → ').replace('*', '…') + ')';
                line.appendChild(path);
            }
            modalItems.appendChild(line);
        });
    };
    var openModal = function (name) {
        if (!modal) {
            modal = doc.createElement('div');
            modal.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:2000;background:rgba(0,0,0,.25)';
            var panel = doc.createElement('div');
            panel.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:96%;height:78%;background:#fff;border:1px solid #0072c6;box-shadow:3px 3px 10px rgba(0,0,0,.4);display:flex;flex-direction:column;font:12px Segoe UI,sans-serif;color:#333';
            var head = doc.createElement('div');
            head.style.cssText = 'padding:5px 10px;background:#0072c6;color:#fff;font-weight:bold';
            head.textContent = 'Uložené množiny';
            var close = doc.createElement('span');
            close.textContent = '✕';
            close.style.cssText = 'float:right;cursor:pointer;padding:0 4px';
            close.addEventListener('click', function () { modal.style.display = 'none'; });
            head.insertBefore(close, head.firstChild);
            var body = doc.createElement('div');
            body.style.cssText = 'flex:1;display:flex;overflow:hidden';
            modalList = doc.createElement('div');
            modalList.style.cssText = 'width:34%;border-right:1px solid #ddd;overflow:auto';
            modalItems = doc.createElement('div');
            modalItems.style.cssText = 'flex:1;overflow:auto;padding:4px 8px';
            body.appendChild(modalList);
            body.appendChild(modalItems);
            var foot = doc.createElement('div');
            foot.style.cssText = 'padding:6px 10px;border-top:1px solid #ddd;text-align:right';
            modalInfo = doc.createElement('span');
            modalInfo.style.cssText = 'float:left;color:#666';
            var bApply = doc.createElement('button');
            bApply.type = 'button';
            bApply.textContent = 'Použiť';
            bApply.style.cssText = 'font:12px Segoe UI,sans-serif;padding:2px 10px;cursor:pointer';
            bApply.addEventListener('click', function () {
                if (!modalSel) return;
                modalInfo.textContent = applyPreset(modalSel);
                psSel.value = modalSel;
                renderModal();
            });
            var bClose = doc.createElement('button');
            bClose.type = 'button';
            bClose.textContent = 'Zavrieť';
            bClose.style.cssText = 'font:12px Segoe UI,sans-serif;padding:2px 10px;cursor:pointer;margin-left:6px';
            bClose.addEventListener('click', function () { modal.style.display = 'none'; });
            foot.appendChild(modalInfo);
            foot.appendChild(bApply);
            foot.appendChild(bClose);
            panel.appendChild(head);
            panel.appendChild(body);
            panel.appendChild(foot);
            modal.appendChild(panel);
            modal.addEventListener('click', function (e) { if (e.target === modal) modal.style.display = 'none'; });
            doc.body.appendChild(modal);
        }
        modalSel = name || modalSel;
        modalInfo.textContent = '';
        modal.style.display = '';
        renderModal();
    };
    btnShow.addEventListener('click', function () { openModal(psSel.value); });
    var refreshPresets = function () {
        var ps = loadPresets();
        psSel.innerHTML = '';
        var o0 = doc.createElement('option');
        o0.value = ''; o0.textContent = '— množiny —';
        psSel.appendChild(o0);
        Object.keys(ps).sort().forEach(function (k) {
            var op = doc.createElement('option');
            op.value = k; op.textContent = k;
            psSel.appendChild(op);
        });
    };
    refreshPresets();
    uiPanel.appendChild(psWrap);

    btnSave.addEventListener('click', function () {
        var name = doc.defaultView.prompt('Názov množiny:');
        if (!name) return;
        var sel = [];
        tree.querySelectorAll('input[type=checkbox]').forEach(function (cb) {
            if (cb.checked && !cb.disabled) {
                var it = cb.closest('[role="treeitem"]');
                if (it) sel.push(pathOf(it));
            }
        });
        if (!sel.length) { psInfo.textContent = 'Nič nie je zaškrtnuté.'; return; }
        var ps = loadPresets();
        ps[name] = sel;
        savePresets(ps);
        refreshPresets();
        psSel.value = name;
        psInfo.textContent = 'Uložené (' + sel.length + ').';
        openModal(name);
    });
    btnUse.addEventListener('click', function () {
        var name = psSel.value;
        if (!name) return;
        psInfo.textContent = applyPreset(name);
    });
    btnDel.addEventListener('click', function () {
        var name = psSel.value;
        if (!name) return;
        if (!doc.defaultView.confirm('Zmazať množinu "' + name + '"?')) return;
        var ps = loadPresets();
        delete ps[name];
        savePresets(ps);
        refreshPresets();
        psInfo.textContent = 'Zmazané.';
    });

    // --- konfigurovateľné ignorované prefixy projektov ---
    var IGKEY = 'tsFilterIgnored', DEFAULT_IGNORED = 'xo,swd';
    var igWrap = doc.createElement('div');
    igWrap.style.cssText = 'margin:0 0 4px;font:11px Segoe UI,sans-serif;color:#444';
    igWrap.appendChild(doc.createTextNode('ignorovať prefixy: '));
    var igBox = doc.createElement('input');
    igBox.type = 'text';
    igBox.value = store.getItem(IGKEY) || DEFAULT_IGNORED;
    igBox.style.cssText = 'font:11px Segoe UI,sans-serif;width:160px;padding:1px 4px';
    igBox.title = 'Čiarkou oddelené prefixy projektov, ktoré sa skryjú a nenačítavajú';
    igWrap.appendChild(igBox);
    var applyIgnored = function () {
        setIgnored(igBox.value);
        store.setItem(IGKEY, igBox.value);
        apply();
        startPump();   // dodatočne rozbalí predtým ignorované (nenačítané) projekty
    };
    var igBtn = doc.createElement('button');
    igBtn.type = 'button';
    igBtn.textContent = 'Použiť';
    igBtn.style.cssText = 'font:11px Segoe UI,sans-serif;margin-left:4px;padding:1px 6px;cursor:pointer';
    igWrap.appendChild(igBtn);
    uiPanel.appendChild(igWrap);
    setIgnored(igBox.value);
    igBtn.addEventListener('click', applyIgnored);
    igBox.addEventListener('keydown', function (e) { if (e.key === 'Enter') { applyIgnored(); e.preventDefault(); } });
    igBox.addEventListener('change', applyIgnored);

    // uzol = <div role=treeitem>: prvý div = riadok s textom, .outer-children-container = deti
    var toExpand = [], hits = 0;

    // zvýrazni zhodu v názve; indexy sedia, lebo NORM zachováva počet znakov
    var highlight = function (row, q) {
        var sp = row && row.querySelector('.entry-text');
        if (!sp) return;
        if (sp.dataset.orig == null) sp.dataset.orig = sp.textContent;
        var orig = sp.dataset.orig;
        var idx = q ? NORM(orig).indexOf(q) : -1;
        if (idx < 0) { if (sp.firstElementChild) sp.textContent = orig; return; }
        sp.textContent = '';
        sp.appendChild(doc.createTextNode(orig.slice(0, idx)));
        var mk = doc.createElement('span');
        mk.style.cssText = 'background:#ffe08a;border-radius:2px';
        mk.textContent = orig.slice(idx, idx + q.length);
        sp.appendChild(mk);
        sp.appendChild(doc.createTextNode(orig.slice(idx + q.length)));
    };

    // vracia bitmask: 1 = zhoda s filtrom, 2 = má čo zaškrtnúť (enabled checkbox v podstrome)
    var filterItem = function (item, q, anc) {
        var row = null, cont = null, c;
        for (c = item.firstElementChild; c; c = c.nextElementSibling) {
            if (c.classList && c.classList.contains('outer-children-container')) cont = c;
            else if (!row) row = c;
        }
        var label = row ? NORM(row.textContent || '') : '';
        if (isIgnored(label)) { item.style.display = 'none'; return 0; }
        if (!nvBox.checked && label.indexOf('nevykazovat') > -1) { item.style.display = 'none'; return 0; }
        var selfMatch = !!q && label.indexOf(q) > -1;
        var cb = row && row.querySelector('input[type=checkbox]');
        var hasCb = !!(cb && !cb.disabled);
        var childMatch = false, childUseful = false, loadedKids = false;
        if (cont && cont.firstElementChild) {
            for (c = cont.firstElementChild.firstElementChild; c; c = c.nextElementSibling) {
                loadedKids = true;
                var rr = filterItem(c, q, anc || selfMatch);
                if (rr & 1) childMatch = true;
                if (rr & 2) childUseful = true;
            }
        }
        // kým deti nie sú načítané (lazy load ešte beží), uzol nechaj viditeľný
        var pending = !loadedKids && item.getAttribute('aria-expanded') === 'false';
        var useful = hasCb || childUseful || pending;
        var vis = useful && (!q || anc || selfMatch || childMatch);
        item.style.display = vis ? '' : 'none';
        highlight(row, selfMatch && vis ? q : '');
        if (q && vis && hasCb) hits++;
        // kandidát na auto-rozbalenie (lazy load detí) — raz na uzol, nehádame sa s ručným zbalením
        if ((selfMatch || childMatch) && item.getAttribute('aria-expanded') === 'false' && !item.dataset.axp) {
            toExpand.push(item);
        }
        return (selfMatch || childMatch ? 1 : 0) | (useful ? 2 : 0);
    };

    var apply = function () {
        var q = NORM(box.value.trim());
        toExpand = []; hits = 0;
        for (var c = tree.firstElementChild; c; c = c.nextElementSibling) filterItem(c, q, false);
        hitInfo.textContent = q ? 'nájdených úloh: ' + hits : '';
        if (q.length >= 2 && toExpand.length <= 10) {
            toExpand.forEach(function (item) {
                item.dataset.axp = '1';
                var icon = item.querySelector('.ms-commentexpand-icon');
                if (icon) icon.click();
            });
        }
        updateCount();
    };

    box.addEventListener('input', apply);
    nvBox.addEventListener('change', apply);
    box.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { box.value = ''; apply(); e.preventDefault(); e.stopPropagation(); }
    });

    // lazy-loadnuté deti po rozbalení projektu prefiltruj tiež; mutácie z vlastného zvýrazňovania (.entry-text) ignoruj, inak vznikne slučka
    new doc.defaultView.MutationObserver(function (ms) {
        for (var i = 0; i < ms.length; i++) {
            var el = ms[i].target.nodeType === 1 ? ms[i].target : ms[i].target.parentElement;
            if (!el || !el.closest('.entry-text')) { apply(); return; }
        }
    }).observe(tree, { childList: true, subtree: true });

    // --- počítadlo zaškrtnutých úloh (v riadku pri "Nevykazovat", aby nezaberalo ďalší riadok) ---
    var countBar = doc.createElement('span');
    countBar.style.cssText = 'margin-left:10px;color:#444;font-weight:bold';
    nvWrap.appendChild(countBar);
    var updateCount = function () {
        countBar.textContent = 'Zaškrtnutých úloh: ' + tree.querySelectorAll('input[type=checkbox]:checked:not([disabled])').length;
    };
    // capture fáza — widget pri kliku na checkbox zastavuje bublanie; setTimeout — stav checkboxu je finálny až po dobehnutí eventu
    var queueCount = function () { doc.defaultView.setTimeout(updateCount, 0); };
    tree.addEventListener('click', queueCount, true);
    tree.addEventListener('change', queueCount, true);
    updateCount();

    // --- auto-rozbalenie celého stromu, aby filter videl aj nenačítané úlohy ---
    var status = doc.createElement('span');
    status.style.cssText = 'display:block;margin:0 0 4px;font:11px Segoe UI,sans-serif;color:#666';
    status.textContent = 'Načítavam celý strom úloh…';
    uiPanel.appendChild(status);

    var rowOf = function (item) {
        for (var c = item.firstElementChild; c; c = c.nextElementSibling) {
            if (!(c.classList && c.classList.contains('outer-children-container'))) return c;
        }
        return null;
    };
    var rowIcon = function (item) {
        var r = rowOf(item);
        return r ? r.querySelector('.ms-commentexpand-icon') : null;
    };

    // každých 150 ms rozklikne všetky zbalené uzly naraz (AJAXy si prehliadač zoradí sám); koniec = 5 tickov bez práce
    var idle = 0, timer = null;
    var startPump = function () {
        if (timer) return;
        idle = 0;
        status.style.display = '';
        timer = doc.defaultView.setInterval(function () {
            var nodes = tree.querySelectorAll('div[aria-expanded="false"]');
            var n = 0;
            for (var i = 0; i < nodes.length; i++) {
                var it = nodes[i];
                if (it.dataset.xall) continue;
                var r = rowOf(it);
                // ignorované bez príznaku — po zmene zoznamu ich ďalší beh pumpu rozbalí
                if (r && isIgnored(NORM(r.textContent || ''))) continue;
                it.dataset.xall = '1';
                var ic = rowIcon(it);
                if (ic) { ic.click(); n++; }
            }
            if (n === 0) {
                if (++idle >= 5) {
                    doc.defaultView.clearInterval(timer);
                    timer = null;
                    status.style.display = 'none';
                    apply();
                    fixOverflow();
                }
            } else { idle = 0; }
        }, 150);
    };
    startPump();

    // --- zväčšenie modálneho okna (náš vložený UI vytláčal OK/Cancel mimo obraz) ---
    var DW = 160, DH = 200;
    try {
        var topDoc = window.top.document;
        var ifr = null, frames = topDoc.querySelectorAll('iframe');
        for (var i = 0; i < frames.length; i++) {
            try { if (frames[i].contentDocument === doc) { ifr = frames[i]; break; } } catch (e) { }
        }
        if (ifr && !ifr.dataset.tsGrown) {
            ifr.dataset.tsGrown = '1';
            // limit podľa viewportu — na malom monitore rastie menej, prípadne sa dialóg až zmenší
            DW = Math.min(DW, window.top.innerWidth - ifr.offsetWidth - 40);
            DH = Math.min(DH, window.top.innerHeight - ifr.offsetHeight - 80);
            ifr.style.height = (ifr.offsetHeight + DH) + 'px';
            ifr.style.width = (ifr.offsetWidth + DW) + 'px';
            // SP modál má inline px rozmery na rodičoch (.ms-dlgContent a spol.) — zväčši
            // a nanovo vycentruj do viewportu (rešpektuje scroll aj zmenšenie)
            var el = ifr.parentNode;
            while (el && el.style) {
                var s = el.style;
                if (/px$/.test(s.height)) s.height = (parseInt(s.height) + DH) + 'px';
                if (/px$/.test(s.width)) s.width = (parseInt(s.width) + DW) + 'px';
                if (/px$/.test(s.top)) s.top = (window.top.pageYOffset + Math.max(10, (window.top.innerHeight - el.offsetHeight) / 2)) + 'px';
                if (/px$/.test(s.left)) s.left = (window.top.pageXOffset + Math.max(10, (window.top.innerWidth - el.offsetWidth) / 2)) + 'px';
                el = el.parentNode;
            }
        }
    } catch (e) { }
    // kontajnery stromu: rezerva −110/−10 px na naše prvky a tlačidlá; strom sa môže aj zmenšiť,
    // ale len po ~10 riadkov, aby boli filtre hore aj tlačidlá dole vždy viditeľné
    var treeDH = Math.max(DH - 110, -40), treeDW = Math.max(DW - 10, -120);
    ['.outer-container', '.results-padder', '.general-results'].forEach(function (sel) {
        var el = picker.querySelector(sel);
        if (el) {
            if (/px$/.test(el.style.height)) el.style.height = (parseInt(el.style.height) + treeDH) + 'px';
            if (/px$/.test(el.style.width)) el.style.width = (parseInt(el.style.width) + treeDW) + 'px';
        }
    });
    // skry nepoužívané polia Line Classification a Comment — uvoľnené miesto dostane strom (fixOverflow)
    var hideField = function (el2) {
        while (el2 && el2 !== doc.body && !(el2.classList && el2.classList.contains('ms-core-form-line'))) el2 = el2.parentElement;
        if (!el2 || el2 === doc.body || el2 === picker) return;
        var lab = el2.previousElementSibling;
        if (lab && /:\s*$/.test(lab.textContent || '')) lab.style.display = 'none';
        el2.style.display = 'none';
    };
    doc.querySelectorAll('select, input[type=text]').forEach(function (fld) {
        if (!uiPanel.contains(fld)) hideField(fld);
    });

    // dorovnaj výšku stromu podľa spodných tlačidiel dialógu: skráti aj natíahne,
    // aby tlačidlá sadli tesne nad spodný okraj (scrollHeight volné miesto nezmeria)
    var fixOverflow = function () {
        var sc = doc.getElementById('s4-workspace') || doc.documentElement;
        sc.scrollTop = 0;
        var limit = Math.min(sc.getBoundingClientRect().bottom, doc.documentElement.clientHeight);
        var bottom = 0;
        doc.querySelectorAll('input[type=button],input[type=submit],button').forEach(function (b2) {
            var r = b2.getBoundingClientRect();
            if (r.height > 0 && r.bottom > bottom) bottom = r.bottom;
        });
        if (!bottom) return;
        var overflow = bottom + 10 - limit;
        if (overflow > -6 && overflow <= 0) return;   // sedí dostatočne tesne
        ['.outer-container', '.results-padder', '.general-results'].forEach(function (sel) {
            var el = picker.querySelector(sel);
            if (el && /px$/.test(el.style.height)) {
                el.style.height = Math.max(120, parseInt(el.style.height) - overflow) + 'px';
            }
        });
    };
    fixOverflow();
    doc.defaultView.setTimeout(fixOverflow, 800);

    box.focus();
})();
