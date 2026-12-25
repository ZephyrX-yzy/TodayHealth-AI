param([Parameter(Mandatory)][string]$DatabaseId,[Parameter(Mandatory)][string]$Origin,[switch]$VerifiedFreePlan)
$ErrorActionPreference='Stop'
if(!$VerifiedFreePlan){throw 'Verify Workers Free and D1 Free in your dashboard before deployment.'}
$env:WRANGLER_SEND_METRICS='false'
$wrangler='node_modules/wrangler/bin/wrangler.js'
if(!(Test-Path -LiteralPath 'wrangler.live.jsonc')){
  node scripts/configure.js live $DatabaseId $Origin
  if($LASTEXITCODE){throw 'Configuration failed'}
}
$cfg=Get-Content -Raw -LiteralPath 'wrangler.live.jsonc' | ConvertFrom-Json
if($cfg.vars.ORIGIN -ne $Origin -or $cfg.d1_databases[0].database_id -ne $DatabaseId -or $cfg.vars.FREE_PROVIDER -ne 'off'){throw 'Configuration mismatch'}
node scripts/isolated.js
if($LASTEXITCODE){throw 'Static package preparation failed'}
node $wrangler d1 migrations apply DB --remote --config wrangler.live.jsonc
if($LASTEXITCODE){throw 'Migration failed'}
node $wrangler deploy --config wrangler.live.jsonc --no-autoconfig
if($LASTEXITCODE){throw 'Deployment failed'}
Get-Content -Raw -LiteralPath 'private/owners.local' | node $wrangler secret put OWNER_HASHES --config wrangler.live.jsonc
if($LASTEXITCODE){throw 'Secret setup failed'}
Write-Host 'Open private/live.key locally. Store securely and keep it out of logs.'

