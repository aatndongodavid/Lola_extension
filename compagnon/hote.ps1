# Compagnon de Lola : reçoit un lien de l'extension, prépare Python si besoin, puis lance video.py.
# Le navigateur le démarre lui-même (« native messaging ») : chaque message est un JSON précédé de sa taille sur 4 octets.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$base = $PSScriptRoot
$envLola = Join-Path $base 'env'
$pyEnv = Join-Path $envLola 'Scripts\python.exe'
$entree = [Console]::OpenStandardInput()
$sortie = [Console]::OpenStandardOutput()
$utf8 = New-Object Text.UTF8Encoding $false

function Send-Texte([string]$json) {
  $o = $utf8.GetBytes($json)
  $sortie.Write([BitConverter]::GetBytes([int]$o.Length), 0, 4); $sortie.Write($o, 0, $o.Length); $sortie.Flush()
}
function Send-Message($m) { Send-Texte ($m | ConvertTo-Json -Compress) }
function Read-Octets([int]$n) {
  $b = New-Object byte[] $n; $i = 0
  while ($i -lt $n) { $k = $entree.Read($b, $i, $n - $i); if ($k -le 0) { return $null }; $i += $k }
  return ,$b
}
# Lance un programme sans passer par un interpréteur de commandes. Rend le code de sortie ; chaque ligne va à $surLigne.
function Invoke-Programme([string]$exe, [string]$arguments, [scriptblock]$surLigne = $null) {
  $i = New-Object Diagnostics.ProcessStartInfo $exe, $arguments
  $i.UseShellExecute = $false; $i.CreateNoWindow = $true; $i.RedirectStandardInput = $true
  $i.RedirectStandardOutput = $true; $i.RedirectStandardError = $true; $i.StandardOutputEncoding = $utf8; $i.StandardErrorEncoding = $utf8
  $i.EnvironmentVariables['PYTHONUTF8'] = '1'; $i.EnvironmentVariables['PYTHONIOENCODING'] = 'utf-8'
  $i.EnvironmentVariables['UV_HTTP_TIMEOUT'] = '300'; $i.EnvironmentVariables['PIP_DEFAULT_TIMEOUT'] = '120'; $i.EnvironmentVariables['PIP_RETRIES'] = '10'
  $i.EnvironmentVariables['PATH'] = (Join-Path $envLola 'Scripts') + ';' + $i.EnvironmentVariables['PATH']
  $p = [Diagnostics.Process]::Start($i); $p.StandardInput.Close(); $err = $p.StandardError.ReadToEndAsync()
  while ($null -ne ($l = $p.StandardOutput.ReadLine())) { if ($surLigne) { & $surLigne $l } }
  $p.WaitForExit(); $script:derniereErreur = (($err.Result -split "\r?\n") | Where-Object { $_.Trim() } | Select-Object -Last 1)
  return $p.ExitCode
}
function Test-Python([string]$exe, [string]$code) { try { return (Invoke-Programme $exe ('-c "' + $code + '"')) -eq 0 } catch { return $false } }
$VERSION = 'import sys; sys.exit(sys.version_info < (3, 10))'

# Python déjà présent sur l'ordinateur. Le raccourci du Microsoft Store n'est pas un vrai Python : il échoue au test.
function Find-Python {
  foreach ($c in @(Get-Command python.exe, python3.exe -All -CommandType Application -ErrorAction SilentlyContinue)) { if (Test-Python $c.Source $VERSION) { return $c.Source } }
  $py = Get-Command py.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($py) { $script:trouve = $null; $null = Invoke-Programme $py.Source '-3 -c "import sys; print(sys.executable)"' { param($l) $script:trouve = $l }; if ($script:trouve -and (Test-Python $script:trouve $VERSION)) { return $script:trouve } }
  return $null
}
function Install-Uv {
  $u = Get-Command uv.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($u) { return $u.Source }
  $uv = Join-Path $base 'uv\uv.exe'; if (Test-Path -LiteralPath $uv) { return $uv }
  $nom = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'uv-aarch64-pc-windows-msvc.zip' } else { 'uv-x86_64-pc-windows-msvc.zip' }
  $src = "https://github.com/astral-sh/uv/releases/latest/download/$nom"; $zip = Join-Path $base $nom
  # curl est fourni avec Windows 10 et 11. Chaque tour reprend le fichier où il s'était arrêté, jusqu'à ce que l'empreinte soit bonne.
  $curl = Join-Path $env:SystemRoot 'System32\curl.exe'; $commun = '-fsSL --ssl-revoke-best-effort --connect-timeout 30 --speed-limit 1 --speed-time 30'
  $script:somme = ''; $null = Invoke-Programme $curl "$commun --retry 5 --retry-all-errors $src.sha256" { param($l) $script:somme += "$l " }
  $somme = ($script:somme.Trim() -split '\s+')[0]; if ($somme -notmatch '^[0-9a-fA-F]{64}$') { throw 'Connexion trop faible pour installer Python. Réessaie plus tard.' }
  $bon = $false; $vides = 0; $taille = 0
  while (-not $bon -and $vides -lt 6) {
    $code = Invoke-Programme $curl "$commun -C - -o `"$zip`" $src"
    $avant = $taille; $taille = if (Test-Path -LiteralPath $zip) { (Get-Item -LiteralPath $zip).Length } else { 0 }
    if ($taille -gt 0) { $bon = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -eq $somme }
    if (-not $bon -and $taille -gt 0 -and $code -in 0, 22, 33) { Remove-Item -LiteralPath $zip; $taille = 0; $vides++ } # fichier complet mais faux : on recommence
    elseif ($taille -le $avant) { $vides++; Start-Sleep -Seconds 3 } else { $vides = 0 }
  }
  if (-not $bon) { throw "Connexion trop faible pour installer Python. Réessaie : le téléchargement reprendra où il s'est arrêté." }
  Expand-Archive -LiteralPath $zip -DestinationPath (Join-Path $base 'uv') -Force; Remove-Item -LiteralPath $zip
  return $uv
}
# Rend un Python prêt à l'emploi. N'ajoute jamais rien au Python de l'utilisateur : la bibliothèque va dans un dossier à part.
function Get-PythonPret {
  if ((Test-Path -LiteralPath $pyEnv) -and (Test-Python $pyEnv 'import yt_dlp')) { return $pyEnv }
  $python = Find-Python
  if ($python -and (Test-Python $python 'import yt_dlp')) { return $python }
  $paquets = '"yt-dlp[default]"'
  if (-not (Get-Command ffmpeg.exe -ErrorAction SilentlyContinue)) { $paquets += ' imageio-ffmpeg' }
  if (-not (Get-Command node.exe, deno.exe -ErrorAction SilentlyContinue)) { $paquets += ' deno' }
  if ($python) {
    Send-Message @{ etape = 'bibliotheque' }
    if (-not (Test-Path -LiteralPath $pyEnv) -and (Invoke-Programme $python "-m venv `"$envLola`"") -ne 0) { throw "Environnement Python impossible à créer : $derniereErreur" }
    $code = Invoke-Programme $pyEnv "-m pip install --disable-pip-version-check --upgrade $paquets"
  } else {
    Send-Message @{ etape = 'python' }
    $uv = Install-Uv
    if ((Invoke-Programme $uv "venv --allow-existing --python 3.12 `"$envLola`"") -ne 0) { throw "Python n'a pas pu être installé : $derniereErreur" }
    Send-Message @{ etape = 'bibliotheque' }
    $code = Invoke-Programme $uv "pip install --python `"$pyEnv`" --upgrade $paquets"
  }
  if ($code -ne 0 -or -not (Test-Python $pyEnv 'import yt_dlp')) { throw "La bibliothèque n'a pas pu être installée : $derniereErreur" }
  return $pyEnv
}

try {
  $t = Read-Octets 4; if (-not $t) { exit }
  $n = [BitConverter]::ToInt32($t, 0); if ($n -le 0 -or $n -gt 20000) { throw 'Message refusé.' }
  $m = $utf8.GetString((Read-Octets $n)) | ConvertFrom-Json
  if ($m.action -eq 'etat') { Send-Message @{ ok = $true; version = 1 }; exit }
  if ($m.action -ne 'telecharger') { throw 'Demande inconnue.' }
  $u = $null; if (-not [Uri]::TryCreate([string]$m.lien, [UriKind]::Absolute, [ref]$u) -or $u.Scheme -notin 'http', 'https') { throw 'Adresse refusée.' }
  $lien = $u.AbsoluteUri; if ($lien -match '["\s\\]' -or $lien.Length -gt 4000) { throw 'Adresse refusée.' }

  # Un seul téléchargement prépare l'environnement ; les autres attendent.
  $verrou = New-Object Threading.Mutex $false, 'LolaCompagnon'
  try { if (-not $verrou.WaitOne(0)) { Send-Message @{ etape = 'attente' }; $null = $verrou.WaitOne() } } catch [Threading.AbandonedMutexException] { }
  try { $python = Get-PythonPret } finally { $verrou.ReleaseMutex() }

  Send-Message @{ etape = 'video'; pct = 0 }
  $script:fini = $false; $suite = if ($m.dossier) { ' --dossier "' + ([string]$m.dossier -replace '["\r\n]') + '"' } else { '' }
  $null = Invoke-Programme $python ('"' + (Join-Path $base 'video.py') + '" --json "' + $lien + '"' + $suite) { param($l) if ($l.StartsWith('LOLA ')) { $j = $l.Substring(5); if ($j -match '^\{"(ok|erreur)"') { $script:fini = $true }; Send-Texte $j } }
  if (-not $script:fini) { throw "Le téléchargement s'est arrêté. $derniereErreur" }
} catch { Send-Message @{ erreur = [string]$_.Exception.Message } }
