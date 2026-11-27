# Vygeneruje pwa-task-filter.min.txt z pwa-task-filter.js (Google Closure Compiler).
# Spustenie:  pwsh -File make-min.ps1
# Vyžaduje: java na PATH + closure.jar z pip balíka "closure" (pip install closure).
# Po vygenerovaní spusti make-install-html.ps1 (tiež cez pwsh), nech sa obnoví index.html.

$ErrorActionPreference = 'Stop'
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path

# closure.jar hľadaj v bežných pip umiestneniach
$jar = @(
    Get-ChildItem "$env:APPDATA\Python\*\site-packages\closure\closure.jar" -ErrorAction SilentlyContinue
    Get-ChildItem "$env:LOCALAPPDATA\Programs\Python\*\Lib\site-packages\closure\closure.jar" -ErrorAction SilentlyContinue
    Get-ChildItem "C:\Python*\Lib\site-packages\closure\closure.jar" -ErrorAction SilentlyContinue
) | Select-Object -First 1 -ExpandProperty FullName
if (-not $jar) { throw 'closure.jar nenájdený — nainštaluj: pip install closure' }

$srcPath = Join-Path $dir 'pwa-task-filter.js'
$src = Get-Content $srcPath -Raw
# odstráň label "javascript:" pred IIFE (Closure by ho zahodil, prefix pridáme späť na koniec)
$body = [regex]::new('(?m)^javascript:\s*').Replace($src, '', 1)

$tmpIn = Join-Path $dir '_min_input.tmp.js'
$tmpOut = Join-Path $dir '_min_output.tmp.js'
[IO.File]::WriteAllText($tmpIn, $body)
try {
    & java -jar $jar --compilation_level SIMPLE_OPTIMIZATIONS `
        --language_in ECMASCRIPT5 --language_out ECMASCRIPT5 `
        --charset UTF-8 --warning_level QUIET `
        --js $tmpIn --js_output_file $tmpOut
    if ($LASTEXITCODE) { throw "Closure Compiler zlyhal (exit $LASTEXITCODE)" }
    $out = [IO.File]::ReadAllText($tmpOut).Trim()
}
finally {
    Remove-Item $tmpIn, $tmpOut -ErrorAction SilentlyContinue
}

# Closure láme výstup na riadky ~500 znakov, vždy po operátore/oddeľovači — zlepenie je
# bezpečné; len +/+ a -/- by zlepením vytvorili ++/--, tam treba vložiť medzeru.
$lines = [regex]::Split($out, '\r?\n')
$sb = [Text.StringBuilder]::new()
[void]$sb.Append($lines[0])
for ($i = 1; $i -lt $lines.Count; $i++) {
    $a = $lines[$i - 1][-1]
    $b = $lines[$i][0]
    if (($a -eq '+' -and $b -eq '+') -or ($a -eq '-' -and $b -eq '-')) { [void]$sb.Append(' ') }
    [void]$sb.Append($lines[$i])
}
$min = 'javascript:' + $sb.ToString()

$minPath = Join-Path $dir 'pwa-task-filter.min.txt'
[IO.File]::WriteAllText($minPath, $min)
Write-Host "Vygenerované: $minPath ($($min.Length) zn.)"
Write-Host 'Teraz spusti: pwsh -File make-install-html.ps1'
