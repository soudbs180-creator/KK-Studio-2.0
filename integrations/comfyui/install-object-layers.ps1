param([Parameter(Mandatory)][string]$ComfyDirectory, [string]$ModelsDirectory)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath $ComfyDirectory).Path
if (!(Test-Path -LiteralPath (Join-Path $root 'main.py'))) { throw 'Choose the ComfyUI directory containing main.py' }
if (!$ModelsDirectory) { $ModelsDirectory = Join-Path $root 'models' }
$dir = Join-Path $ModelsDirectory 'kk-design'
$null = New-Item -ItemType Directory -Path $dir -Force
$name = 'maskrcnn_resnet50_fpn_coco-bf2d0c1e.pth'
$model = Join-Path $dir $name
$digest = 'BF2D0C1EFBC936EEEE2BC95A48E80EBC86B891F61B0106485937FC29F9315FC0'
if (Test-Path -LiteralPath $model) {
  if ((Get-FileHash -LiteralPath $model).Hash -ne $digest) { throw 'An existing model has a different hash' }
} else {
  $temp = Join-Path $dir ([guid]::NewGuid().ToString() + '.pth')
  try {
    Invoke-WebRequest -UseBasicParsing "https://download.pytorch.org/models/$name" -OutFile $temp
    if ((Get-FileHash -LiteralPath $temp).Hash -ne $digest) { throw 'Unexpected model hash' }
    Move-Item -LiteralPath $temp -Destination $model
  } finally {
    if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp }
  }
}
$target = Join-Path $root 'custom_nodes/kk_object_layers'
$null = New-Item -ItemType Directory -Force -Path $target
$module = Join-Path $PSScriptRoot 'kk_object_layers/__init__.py'
$installed = Join-Path $target '__init__.py'
if (Test-Path -LiteralPath $installed) {
  if ((Get-FileHash -LiteralPath $installed).Hash -ne (Get-FileHash -LiteralPath $module).Hash) { throw "Existing node differs: $installed" }
} else { Copy-Item -LiteralPath $module -Destination $installed }
Write-Output "Restart ComfyUI, then import object-layers.json through the KK Design canvas."
