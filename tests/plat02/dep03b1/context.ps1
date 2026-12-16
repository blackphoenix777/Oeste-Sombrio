$ErrorActionPreference='Stop'
$env:PLAT02_ROOT=$PWD.Path
$lab='F:\plat02db1-74d9a1'
$tag=Split-Path $lab -Leaf
$src=Join-Path $PWD tests/plat02/dep03b1
if((git branch --show-current) -ne 'feature/plat02-stash-backend' -or (git rev-parse HEAD:supabase/migrations) -ne '58cebb071ae983dd8aec703192e025487041c472' -or (git rev-parse HEAD:database/plat02-stash/migracoes-candidatas) -ne '3a50daf684b994be7cfd83fc19da56db7e91eb3c'){throw 'base'}
Get-ChildItem Env: | Where-Object Name -Match '^(SUPABASE|PG|DATABASE_URL|DOCKER_|HTTP_PROXY|HTTPS_PROXY|ALL_PROXY|TAURI_|NODE_OPTIONS)' | ForEach-Object {Remove-Item -LiteralPath "Env:$($_.Name)"}
$env:NO_PROXY='127.0.0.1,localhost'
$env:SUPABASE_TELEMETRY_DISABLED='true'
$env:SUPABASE_DISABLE_UPDATE_CHECK='true'
$env:NODE_PATH="$HOME\Desktop\ficha dark westy\node_modules;$HOME\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\node_modules"
node -e "require('assert').equal(require('pg/package.json').version,'8.16.3')"
if($LASTEXITCODE){throw 'pg'}
if((docker context inspect desktop-linux --format '{{.Endpoints.docker.Host}}') -ne 'npipe:////./pipe/dockerDesktopLinuxEngine'){throw 'pipe'}
if(Test-Path -LiteralPath $lab){
 if((Get-Item $lab).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'link'}
 $env:TEMP=$env:TMP="$lab\tmp"
}
