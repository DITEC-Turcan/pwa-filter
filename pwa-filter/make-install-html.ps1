# Vygeneruje jednu inštalačnú stránku index.html (koreň repa) z pwa-task-filter.min.txt.
# Spustenie:  pwsh -File make-install-html.ps1
# Bookmark sa potom inštaluje potiahnutím odkazu z otvorenej stránky na panel obľúbených
# (dialóg "Pridať obľúbenú položku" má limit dĺžky URL, drag & drop nie).
# GitHub Pages: https://ditec-turcan.github.io/pwa-filter/

$ErrorActionPreference = 'Stop'
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Split-Path -Parent $dir
$min = (Get-Content (Join-Path $dir 'pwa-task-filter.min.txt') -Raw).Trim()
$href = [System.Net.WebUtility]::HtmlEncode($min)

$html = @"
<!DOCTYPE html>
<html lang="sk">
<head>
<meta charset="utf-8">
<title>PWA filter — inštalácia bookmarkletu</title>
<style>
  body { font: 14px 'Segoe UI', sans-serif; max-width: 640px; margin: 40px auto; color: #333; }
  a.bm { display: inline-block; padding: 10px 22px; background: #0072c6; color: #fff;
         text-decoration: none; border-radius: 4px; font-weight: bold; cursor: grab; }
  a.bm:active { cursor: grabbing; }
  .warn { background: #fff3cd; border: 1px solid #e0c36a; padding: 8px 10px; margin: 0 0 14px; }
  ol li { margin: 6px 0; }
  .note { color: #666; font-size: 12px; }
</style>
</head>
<body>
<h1>PWA filter</h1>
<p class="warn"><b>Neklikaj</b> na modré tlačidlo — prehliadač klik na <code>javascript:</code> odkaz zablokuje
a „nič sa nestane“. Treba ho <b>potiahnuť</b> myšou na panel obľúbených.</p>
<p><a class="bm" id="bm" href="$href" title="Potiahni na panel obľúbených">PWA filter</a></p>
<ol>
  <li>Zobraz si panel obľúbených (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>B</kbd>).</li>
  <li><b>Potiahni</b> modré tlačidlo na panel (drž tlačidlo myši a pusť na paneeli).</li>
  <li>Starú verziu záložky predtým zmaž, ak existuje.</li>
  <li>Záložku potom spúšťaj na <code>http://pwa</code> (timesheet / dialóg úloh), nie tu.</li>
</ol>
<p class="note">Stránka vygenerovaná skriptom make-install-html.ps1 z pwa-task-filter.min.txt
— po každej zmene skriptu ju treba vygenerovať a záložku pretiahnuť znova.</p>
<script>
(function () {
  var a = document.getElementById('bm');
  if (!a) return;
  a.addEventListener('click', function (e) {
    e.preventDefault();
    alert('Neklikať — nič sa nespustí.\n\nPotiahni toto tlačidlo myšou na panel obľúbených (Ctrl+Shift+B).\nPotom záložku klikni až na stránke PWA (timesheet).');
  });
})();
</script>
</body>
</html>
"@

$idx = Join-Path $root 'index.html'
Set-Content -Path $idx -Value $html -Encoding UTF8
Write-Host "Vygenerované: $idx ($((Get-Item $idx).Length) B)"

# stará duplicitná inštalačka (nie bookmarklet.html — to je historický Prevziať úlohy)
$legacyInstall = Join-Path $dir 'pwa-task-filter.install.html'
if (Test-Path $legacyInstall) {
    Remove-Item -Force $legacyInstall
    Write-Host "Odstránené (duplicita): $legacyInstall"
}
