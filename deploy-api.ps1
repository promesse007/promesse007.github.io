# deploy-api.ps1 — charge .env dans l'environnement puis déploie l'API.
# (le --env du CLI neon 8.10.3 ne résout pas process.env dans neon.ts)
Get-Content "$PSScriptRoot\.env" | ForEach-Object {
  $ligne = $_.Trim()
  if ($ligne -match '^([^#=]+)=(.*)$') {
    $cle = $Matches[1].Trim()
    $valeur = $Matches[2].Trim().Trim('"').Trim("'")
    Set-Item -Path "env:$cle" -Value $valeur
  }
}
Set-Location $PSScriptRoot
neon deploy --no-env-pull
exit $LASTEXITCODE
