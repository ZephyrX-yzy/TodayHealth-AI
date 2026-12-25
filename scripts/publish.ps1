param([Parameter(Mandatory)][string]$Owner,[string]$Gh='gh',[switch]$PublishPublic)
$ErrorActionPreference='Stop'
if(!$PublishPublic){throw 'Public release not approved'}
$login=& $Gh api user --jq .login
if($LASTEXITCODE -or $login -ne $Owner){throw 'Wrong GitHub login'}
if((git status --porcelain) -or (git branch --show-current) -ne 'main'){throw 'Expected clean main branch'}
if(git remote){throw 'This command is only for the first publish'}
node scripts/audit.js
if($LASTEXITCODE){throw 'Audit failed'}
$repo="$Owner/TodayHealth-AI"
& $Gh repo create $repo --public --description "TodayHealth AI | Local-first personal health journal"
if($LASTEXITCODE){throw 'New repository required. Stopped without modifying existing repositories.'}
git remote add origin "https://github.com/$repo.git"
if($LASTEXITCODE){throw 'Could not set project remote'}
$helper='!"'+$Gh.Replace('\','/')+'" auth git-credential'
git -c credential.helper= -c "credential.helper=$helper" push -u origin main
if($LASTEXITCODE){throw 'Push failed'}
& $Gh api --method POST "repos/$repo/pages" -f build_type=workflow --silent
if($LASTEXITCODE){throw 'Pages setup failed'}
& $Gh workflow run pages.yml --repo $repo --ref main

