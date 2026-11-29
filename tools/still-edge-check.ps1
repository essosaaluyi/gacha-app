# Checks generated character stills (transparent PNG) for parts cut off by the
# image edge. Prints the opaque bounding box and which edges it touches.
# Usage: powershell -File tools/still-edge-check.ps1 <png or folder> [-Margin 4]
param(
  [Parameter(Mandatory = $true)][string]$Path,
  [int]$Margin = 4
)

$files = if (Test-Path $Path -PathType Container) {
  Get-ChildItem $Path -Filter *.png | Sort-Object Name
} else {
  Get-Item $Path
}

foreach ($f in $files) {
  $size = (& ffprobe -v error -select_streams v -show_entries stream=width,height -of csv=p=0 $f.FullName).Trim().Split(',')
  # PowerShell variable names are case-insensitive: keep image and box names distinct.
  $imgW = [int]$size[0]; $imgH = [int]$size[1]
  # cropdetect on the alpha channel = bounding box of the visible character.
  $log = & ffmpeg -hide_banner -i $f.FullName -vf "alphaextract,cropdetect=limit=2:round=1:reset=0:skip=0" -f null - 2>&1 | Out-String
  $m = [regex]::Matches($log, 'crop=(\d+):(\d+):(\d+):(\d+)')
  if ($m.Count -eq 0) { "{0}`tNO-ALPHA-BBOX" -f $f.Name; continue }
  $g = $m[$m.Count - 1].Groups
  $w = [int]$g[1].Value; $h = [int]$g[2].Value; $x = [int]$g[3].Value; $y = [int]$g[4].Value
  $cut = @()
  if ($x -le $Margin) { $cut += 'left' }
  if ($y -le $Margin) { $cut += 'top' }
  if ($x + $w -ge $imgW - $Margin) { $cut += 'right' }
  if ($y + $h -ge $imgH - $Margin) { $cut += 'bottom' }
  $status = if ($cut.Count) { 'CUT:' + ($cut -join ',') } else { 'OK' }
  "{0}`t{1}`tbbox={2}x{3}+{4}+{5}`timage={6}x{7}" -f $f.Name, $status, $w, $h, $x, $y, $imgW, $imgH
}

