# Genera el icono de MAGNA-SIRGAS AWO (un "7" geométrico cortado en franjas con degradado blanco->cian)
# en 256, 128, 64, 48, 32, 24 y 16 px.
#
#   powershell -File instalador\generar_icono_siete.ps1 [-Salida <carpeta>]
#
# Escribe magna-pro-7.ico, vista-previa-256.png y logo-512.png en la carpeta de salida.
param([string]$Salida = '', [switch]$Claro)
Add-Type -AssemblyName System.Drawing
if (-not $Salida) { $Salida = Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) 'icono' }
New-Item -ItemType Directory -Force -Path $Salida | Out-Null

# -Claro: variante para temas claros (baldosa clara, franjas de azul marino a azul). Solo escribe logo-512-claro.png.
if ($Claro) {
  $fondo = [System.Drawing.Color]::FromArgb(255, 226, 234, 246)
  $blanco = @(8, 38, 92); $cian = @(29, 111, 224)
} else {
  $fondo = [System.Drawing.Color]::FromArgb(255, 4, 18, 43)
  $blanco = @(234, 246, 255); $cian = @(55, 212, 245)
}

# Dibuja el logo en un lienzo de 1024 px (coordenadas de diseno 512) para reducirlo despues sin dientes de sierra
function Dibujar-Logo([bool]$simple) {
  $S = 1024; $k = $S / 512.0
  $bmp = New-Object System.Drawing.Bitmap($S, $S, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.Clear([System.Drawing.Color]::Transparent)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  # Fondo: cuadrado redondeado
  $r = 88 * $k * 2; $ruta = New-Object System.Drawing.Drawing2D.GraphicsPath
  $ruta.AddArc(0, 0, $r, $r, 180, 90); $ruta.AddArc($S - $r, 0, $r, $r, 270, 90)
  $ruta.AddArc($S - $r, $S - $r, $r, $r, 0, 90); $ruta.AddArc(0, $S - $r, $r, $r, 90, 90); $ruta.CloseFigure()
  $g.FillPath((New-Object System.Drawing.SolidBrush($fondo)), $ruta)
  # Silueta del 7
  $pts = @(@(104,108), @(408,108), @(408,172), @(242,404), @(160,404), @(322,172), @(104,172)) | ForEach-Object { New-Object System.Drawing.PointF(($_[0] * $k), ($_[1] * $k)) }
  $siete = New-Object System.Drawing.Drawing2D.GraphicsPath
  $siete.AddPolygon([System.Drawing.PointF[]]$pts)
  # Franjas: huecos horizontales (tamanos pequenos: menos franjas y cortes mas anchos)
  if ($simple) { $huecos = @(190, 266, 342); $alto = 22 } else { $huecos = @(158, 212, 266, 320, 374); $alto = 10 }
  $bordes = @(108) + ($huecos | ForEach-Object { $_ + $alto }); $fines = @($huecos) + @(404)
  $g.SetClip($siete)
  for ($i = 0; $i -lt $bordes.Count; $i++) {
    $t = if ($bordes.Count -gt 1) { $i / ($bordes.Count - 1.0) } else { 0 }
    $c = [System.Drawing.Color]::FromArgb(255, [int]($blanco[0] + ($cian[0] - $blanco[0]) * $t), [int]($blanco[1] + ($cian[1] - $blanco[1]) * $t), [int]($blanco[2] + ($cian[2] - $blanco[2]) * $t))
    $g.FillRectangle((New-Object System.Drawing.SolidBrush($c)), 0, $bordes[$i] * $k, $S, ($fines[$i] - $bordes[$i]) * $k)
  }
  $g.Dispose()
  return $bmp
}

function Reducir($origen, [int]$n) {
  $bmp = New-Object System.Drawing.Bitmap($n, $n, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.Clear([System.Drawing.Color]::Transparent)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.DrawImage($origen, 0, 0, $n, $n); $g.Dispose()
  return $bmp
}

$detalle = Dibujar-Logo $false
$simple = Dibujar-Logo $true
if ($Claro) {
  (Reducir $detalle 512).Save((Join-Path $Salida 'logo-512-claro.png'), [System.Drawing.Imaging.ImageFormat]::Png)
  Write-Output 'Variante clara escrita'; return
}
(Reducir $detalle 512).Save((Join-Path $Salida 'logo-512.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$detalle.Save((Join-Path $Salida 'logo-1024.png'), [System.Drawing.Imaging.ImageFormat]::Png)   # alta calidad

$entradas = @()
foreach ($n in 256, 128, 64, 48, 32, 24, 16) {
  $bmp = if ($n -le 32) { Reducir $simple $n } else { Reducir $detalle $n }
  if ($n -eq 256) {
    $ms = New-Object System.IO.MemoryStream
    $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png); $datos = $ms.ToArray(); $ms.Dispose()
    $bmp.Save((Join-Path $Salida 'vista-previa-256.png'), [System.Drawing.Imaging.ImageFormat]::Png)
  } else {
    $rect = New-Object System.Drawing.Rectangle(0, 0, $n, $n)
    $bloque = $bmp.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $pix = New-Object byte[] ($n * $n * 4)
    [System.Runtime.InteropServices.Marshal]::Copy($bloque.Scan0, $pix, 0, $pix.Length)
    $bmp.UnlockBits($bloque)
    $filaMascara = [int]([Math]::Ceiling($n / 32.0) * 4)
    $ms = New-Object System.IO.MemoryStream; $w = New-Object System.IO.BinaryWriter($ms)
    $w.Write([int]40); $w.Write([int]$n); $w.Write([int]($n * 2)); $w.Write([int16]1); $w.Write([int16]32)
    $w.Write([int]0); $w.Write([int]($n * $n * 4 + $filaMascara * $n)); $w.Write([int]0); $w.Write([int]0); $w.Write([int]0); $w.Write([int]0)
    for ($fila = $n - 1; $fila -ge 0; $fila--) { $w.Write($pix, $fila * $n * 4, $n * 4) }
    $w.Write((New-Object byte[] ($filaMascara * $n)))
    $w.Flush(); $datos = $ms.ToArray(); $w.Dispose(); $ms.Dispose()
  }
  $entradas += , @($n, $datos); $bmp.Dispose()
}
$detalle.Dispose(); $simple.Dispose()

$destino = Join-Path $Salida 'magna-pro-7.ico'
$fs = [System.IO.File]::Create($destino); $w = New-Object System.IO.BinaryWriter($fs)
$w.Write([int16]0); $w.Write([int16]1); $w.Write([int16]$entradas.Count)
$desp = 6 + 16 * $entradas.Count
foreach ($e in $entradas) {
  $n = $e[0]; $d = $e[1]; $b = if ($n -eq 256) { 0 } else { $n }
  $w.Write([byte]$b); $w.Write([byte]$b); $w.Write([byte]0); $w.Write([byte]0)
  $w.Write([int16]1); $w.Write([int16]32); $w.Write([int]$d.Length); $w.Write([int]$desp); $desp += $d.Length
}
foreach ($e in $entradas) { $w.Write($e[1]) }
$w.Dispose(); $fs.Dispose()
Write-Output "Icono escrito en $destino"
