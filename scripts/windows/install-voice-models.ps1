param(
  [ValidateSet('separation','clone','design')][string[]]$Models = @('separation','clone','design'),
  [ValidateSet('cpu','cu128')][string]$Device = 'cpu'
)
$ErrorActionPreference = 'Stop'
$pack = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'KK Design/voice-model'
$venv = Join-Path $pack 'python'
$runtime = Join-Path $venv 'Scripts/python.exe'
function Run-Native($program, [string[]]$arguments) {
  & $program @arguments
  if ($LASTEXITCODE -ne 0) { throw "$program failed with exit code $LASTEXITCODE" }
}
if (!(Test-Path -LiteralPath $runtime)) {
  if (Get-Command uv -ErrorAction SilentlyContinue) {
    Run-Native 'uv' @('venv','--seed','--python','3.12',$venv)
  } else {
    Run-Native 'py' @('-3.12','-m','venv',$venv)
  }
}
Run-Native $runtime @('-m','ensurepip','--upgrade')
Run-Native $runtime @('-m','pip','install','--index-url',"https://download.pytorch.org/whl/$Device",'torch==2.8.0','torchaudio==2.8.0')
if ($Models -contains 'clone' -or $Models -contains 'design') {
  Run-Native $runtime @('-m','pip','install','qwen-tts==0.1.1')
  $snapshot = "from huggingface_hub import snapshot_download; import sys; snapshot_download(sys.argv[1], revision=sys.argv[2], local_dir=sys.argv[3], allow_patterns=['*.json','*.txt','*.safetensors','README.md'])"
  if ($Models -contains 'clone') {
    Run-Native $runtime @('-I','-c',$snapshot,'Qwen/Qwen3-TTS-12Hz-0.6B-Base','5d83992436eae1d760afd27aff78a71d676296fc',(Join-Path $pack 'qwen-clone'))
  }
  if ($Models -contains 'design') {
    Run-Native $runtime @('-I','-c',$snapshot,'Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign','5ecdb67327fd37bb2e042aab12ff7391903235d3',(Join-Path $pack 'qwen-design'))
  }
}
if ($Models -contains 'separation') {
  Run-Native $runtime @('-m','pip','install','numpy<3')
  $model = Join-Path $pack 'hdemucs_high_trained.pt'
  $digest = 'A004B2790D73FFEAA535DB458A1A79B539DFDBAFBCCC31F275D07E632EBD7816'
  if (!(Test-Path -LiteralPath $model) -or (Get-FileHash -LiteralPath $model).Hash -ne $digest) {
    $temp = Join-Path $pack ([guid]::NewGuid().ToString() + '.pt')
    try {
      Invoke-WebRequest -UseBasicParsing 'https://download.pytorch.org/torchaudio/models/hdemucs_high_trained.pt' -OutFile $temp
      if ((Get-FileHash -LiteralPath $temp).Hash -ne $digest) { throw 'Unexpected TorchAudio model hash' }
      Move-Item -Force -LiteralPath $temp -Destination $model
    } finally {
      if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp }
    }
  }
}
Write-Output "Voice models ready in $pack"
