param([Parameter(Mandatory)][string]$Python)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$cli = Join-Path $env:LOCALAPPDATA 'GachaBattle/Rigby2D/v0.6.2/source/bin/rigby.js'
$build = Join-Path $repo 'outputs/rigby2d/r1-build'
$project = Join-Path $build 'r1-idle.v1.rigby'
$runtime = Join-Path $build 'r1-idle.v1.json'
if (-not (Test-Path -LiteralPath $cli)) { throw 'Run tools/rigby2d/setup.ps1 first.' }

Push-Location $repo
try {
    & $Python (Join-Path $PSScriptRoot 'build_r1.py') $build
    if ($LASTEXITCODE) { throw 'R1 art preparation failed.' }
    node $cli convert (Join-Path $build 'r1-import.json') $project --force
    if ($LASTEXITCODE) { throw 'Rigby2D project conversion failed.' }
    node $cli validate $project
    if ($LASTEXITCODE) { throw 'Rigby2D project validation failed.' }
    node $cli export $project --format json --version 4.2 --out $runtime --force
    if ($LASTEXITCODE) { throw 'Rigby2D Web export failed.' }
    node -e 'const fs = require("node:fs"); const file = process.argv[1]; fs.writeFileSync(file, JSON.stringify(JSON.parse(fs.readFileSync(file, "utf8"))));' $runtime
    if ($LASTEXITCODE) { throw 'Runtime JSON compaction failed.' }
} finally {
    Pop-Location
}
