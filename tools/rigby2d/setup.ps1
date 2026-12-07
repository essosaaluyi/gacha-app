param([switch]$RegisterMcp)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$version = '0.6.2'
$tag = "v$version"
$commit = '5ff59363a6d85ee125d3dd7f94b84fcc2280ad45'
$install = Join-Path $env:LOCALAPPDATA "GachaBattle/Rigby2D/$tag"
$source = Join-Path $install 'source'
$work = Join-Path $repo 'outputs/rigby2d'
New-Item -ItemType Directory -Force -Path $install,$work | Out-Null

$node = (Get-Command node.exe).Source
$nodeMajor = (& $node -p 'process.versions.node.split(".")[0]')
if ([int]$nodeMajor -lt 20) { throw 'Rigby2D requires Node.js 20 or later.' }

if (-not (Test-Path -LiteralPath $source)) {
    git clone --depth 1 --branch $tag https://github.com/jaisurya-dev-art/rigby2d.git $source
    if ($LASTEXITCODE) { throw 'Rigby2D clone failed.' }
}
$head = git -C $source rev-parse HEAD
if ($LASTEXITCODE -or $head -ne $commit) { throw "Unexpected Rigby2D revision in $source." }

if (-not (Test-Path -LiteralPath (Join-Path $source 'node_modules/pyodide/package.json'))) {
    npm ci --prefix $source --no-audit --no-fund
    if ($LASTEXITCODE) { throw 'Rigby2D dependency installation failed.' }
}

$file = "Rigby2D_${version}_x64_portable.exe"
$editor = Join-Path $install $file
$hash = '24EC81604EAFA3445A97D70574083E62BC7005F58A05A3A1153961F1F6AA5082'
if (-not (Test-Path -LiteralPath $editor)) {
    $download = "$editor.download"
    Invoke-WebRequest -Uri "https://github.com/jaisurya-dev-art/rigby2d/releases/download/$tag/$file" -OutFile $download
    if ((Get-FileHash -LiteralPath $download).Hash -ne $hash) { throw 'Rigby2D release SHA-256 mismatch.' }
    Move-Item -LiteralPath $download -Destination $editor
}
if ((Get-FileHash -LiteralPath $editor).Hash -ne $hash) { throw 'Rigby2D editor SHA-256 mismatch.' }

if ($RegisterMcp) {
    codex mcp add rigby2d -- $node (Join-Path $source 'src/mcp/server.js') --root $work
    if ($LASTEXITCODE) { throw 'Codex MCP registration failed.' }
}

Write-Output $editor
Write-Output (Join-Path $source 'bin/rigby.js')
