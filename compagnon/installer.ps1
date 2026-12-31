# Installe le compagnon de Lola pour l'utilisateur actuel, sans droits d'administrateur.
# Usage : double-clic sur installer.cmd. L'identifiant de l'extension est calculé à partir de son dossier.
param([string]$Identifiant = '', [string]$Dossier = (Join-Path $env:LOCALAPPDATA 'Lola\compagnon'), [switch]$Retirer)
$ErrorActionPreference = 'Stop'
$NOM = 'org.gemula.lola'
$cles = @{
  chromium = 'HKCU:\Software\Microsoft\Edge\NativeMessagingHosts', 'HKCU:\Software\Google\Chrome\NativeMessagingHosts'
  firefox  = @('HKCU:\Software\Mozilla\NativeMessagingHosts')
}
if ($Retirer) {
  foreach ($c in $cles.chromium + $cles.firefox) { if (Test-Path "$c\$NOM") { Remove-Item "$c\$NOM" } }
  if (Test-Path -LiteralPath (Join-Path $Dossier 'hote.ps1')) { try { Remove-Item -LiteralPath $Dossier -Recurse -Force } catch { Write-Host "Le compagnon est débranché, mais son dossier est encore utilisé. Ferme le navigateur, puis supprime : $Dossier"; exit } }
  Write-Host 'Compagnon retiré. Tes vidéos sont toujours dans Téléchargements.'; exit
}
# Edge et Chrome donnent à une extension chargée depuis un dossier un identifiant tiré de son chemin.
function Get-Identifiant([string]$chemin) {
  $h = [Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::Unicode.GetBytes($chemin))
  -join ($h[0..15] | ForEach-Object { [char](97 + ($_ -shr 4)); [char](97 + ($_ -band 15)) })
}
$ids = @()
if ($Identifiant) { if ($Identifiant -cnotmatch '^[a-p]{32}$') { Write-Host 'Identifiant incorrect : il compte 32 lettres, de a à p.'; exit 1 }; $ids += $Identifiant }
$racine = (Get-Item -LiteralPath (Split-Path $PSScriptRoot)).FullName
if (Test-Path -LiteralPath (Join-Path $racine 'manifest.json')) { $ids += Get-Identifiant ($racine.Substring(0, 1).ToUpper() + $racine.Substring(1)) }

New-Item -ItemType Directory -Force -Path $Dossier | Out-Null
foreach ($f in 'hote.ps1', 'hote.cmd', 'video.py') { Copy-Item -LiteralPath (Join-Path $PSScriptRoot $f) -Destination $Dossier -Force }
$fc = Join-Path $Dossier 'chromium.json'; $origines = @($ids | ForEach-Object { "chrome-extension://$_/" })
if (Test-Path -LiteralPath $fc) { $origines += @((Get-Content -LiteralPath $fc -Raw | ConvertFrom-Json).allowed_origins) }
$commun = [ordered]@{ name = $NOM; description = 'Compagnon de Lola'; path = (Join-Path $Dossier 'hote.cmd'); type = 'stdio' }
$utf8 = New-Object Text.UTF8Encoding $false
[IO.File]::WriteAllText($fc, (($commun + @{ allowed_origins = @($origines | Select-Object -Unique) }) | ConvertTo-Json), $utf8)
$ff = Join-Path $Dossier 'firefox.json'
[IO.File]::WriteAllText($ff, (($commun + @{ allowed_extensions = @('lola@gemula.org') }) | ConvertTo-Json), $utf8)
foreach ($c in $cles.chromium) { New-Item -Path "$c\$NOM" -Force -Value $fc | Out-Null }
foreach ($c in $cles.firefox) { New-Item -Path "$c\$NOM" -Force -Value $ff | Out-Null }
Write-Host "Compagnon installé dans $Dossier"
Write-Host 'Retourne sur la vidéo et clique sur « Télécharger ». La première fois, Lola prépare Python si besoin.'
