# Vector mark shared with the desktop header.
Add-Type -AssemblyName System.Drawing
$img=New-Object System.Drawing.Bitmap 128,128
$gr=[System.Drawing.Graphics]::FromImage($img)
$gr.SmoothingMode=[System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$gr.Clear([System.Drawing.Color]::Transparent)
$gr.FillEllipse([System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(12,18,21)),0,0,128,128)
$gr.TranslateTransform(12,20)
$gr.ScaleTransform(2.25,2.25)
$gr.FillPolygon([System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(255,204,132)),[System.Drawing.Point[]]@('3,34','3,4','32,21','22,27','13,22','13,28'))
$gr.FillPolygon([System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(255,152,87)),[System.Drawing.Point[]]@('43,6','43,34','14,17','24,11','33,16','33,11'))
$gr.Dispose()
$buffer=[System.IO.MemoryStream]::new()
$img.Save($buffer,[System.Drawing.Imaging.ImageFormat]::Png)
$img.Dispose()
$out=[IO.BinaryWriter]::new([IO.File]::Create("$PSScriptRoot\nocturne.ico"))
$out.Write([byte[]]@(0,0,1,0,1,0,128,128,0,0,1,0,32,0))
$out.Write([int]$buffer.Length)
$out.Write([int]22)
$out.Write($buffer.ToArray())
$out.Dispose()
$buffer.Dispose()
