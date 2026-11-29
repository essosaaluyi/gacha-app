# Builds a labeled review sheet from transparent character stills.
# Each still is trimmed to its visible bounding box, fitted into a tile on a
# neutral backdrop, and laid out in rows.
# Usage:
#   powershell -File tools/still-contact-sheet.ps1 -Out sheet.png -Columns 10 `
#     -Items "SR2=path\SR2.png","SR3=path\SR3.png"
param(
  [Parameter(Mandatory = $true)][string[]]$Items,
  [Parameter(Mandatory = $true)][string]$Out,
  [int]$Columns = 10,
  [int]$TileW = 320,
  [int]$TileH = 460
)

$tmp = Join-Path ([IO.Path]::GetTempPath()) ("still-sheet-" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force $tmp | Out-Null
$font = 'C\:/Windows/Fonts/arialbd.ttf'
$tiles = @()
$i = 0
foreach ($item in $Items) {
  $label, $path = $item.Split('=', 2)
  $log = & ffmpeg -hide_banner -i $path -vf "alphaextract,cropdetect=limit=2:round=1:reset=0:skip=0" -f null - 2>&1 | Out-String
  $m = [regex]::Matches($log, 'crop=(\d+):(\d+):(\d+):(\d+)')
  $g = $m[$m.Count - 1].Groups
  $crop = "crop=$($g[1].Value):$($g[2].Value):$($g[3].Value):$($g[4].Value)"
  $innerW = $TileW - 20; $innerH = $TileH - 56
  $tile = Join-Path $tmp ("t{0:D3}.png" -f $i)
  $fc = "color=c=0x30343c:s=${TileW}x${TileH}[bg];" +
        "[0:v]$crop,scale=w=${innerW}:h=${innerH}:force_original_aspect_ratio=decrease[c];" +
        "[bg][c]overlay=x=(W-w)/2:y=44+(H-44-h)/2:format=auto," +
        "drawtext=fontfile='$font':text='$label':x=10:y=10:fontsize=26:fontcolor=yellow"
  & ffmpeg -y -loglevel error -i $path -filter_complex $fc -frames:v 1 $tile
  $tiles += $tile
  $i++
}

# Pad the last row with blank tiles so every row has the same width.
while ($tiles.Count % $Columns -ne 0) {
  $blank = Join-Path $tmp ("t{0:D3}.png" -f $i)
  & ffmpeg -y -loglevel error -f lavfi -i "color=c=0x30343c:s=${TileW}x${TileH}" -frames:v 1 $blank
  $tiles += $blank
  $i++
}

$rows = @()
for ($r = 0; $r -lt $tiles.Count / $Columns; $r++) {
  $rowTiles = $tiles[($r * $Columns)..(($r + 1) * $Columns - 1)]
  $args = @(); foreach ($t in $rowTiles) { $args += '-i'; $args += $t }
  $row = Join-Path $tmp ("row{0}.png" -f $r)
  & ffmpeg -y -loglevel error @args -filter_complex "hstack=inputs=$Columns" $row
  $rows += $row
}
if ($rows.Count -eq 1) {
  Copy-Item $rows[0] $Out -Force
} else {
  $args = @(); foreach ($row in $rows) { $args += '-i'; $args += $row }
  & ffmpeg -y -loglevel error @args -filter_complex "vstack=inputs=$($rows.Count)" $Out
}
Remove-Item -Recurse -Force $tmp
"wrote $Out"

