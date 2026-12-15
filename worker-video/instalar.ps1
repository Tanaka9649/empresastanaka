# Instalador do Worker de vídeo do Farol PIER7
# Clique com o botão direito neste arquivo > "Executar com o PowerShell"
$ErrorActionPreference = "Stop"
Set-Location -Path $PSScriptRoot
Write-Host ""
Write-Host "=== Farol PIER7 - instalando o editor de vídeos no seu PC ===" -ForegroundColor Green
Write-Host ""

function Tem($cmd) { return [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }
function AtualizaPath {
  $env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")
}

if (-not (Tem "winget")) {
  Write-Host "O winget (instalador do Windows) não foi encontrado. Atualize o 'Instalador de Aplicativo' na Microsoft Store e rode de novo." -ForegroundColor Red
  Read-Host "Enter para sair"; exit 1
}

if (-not (Tem "node")) {
  Write-Host "1/4 Instalando Node.js..." -ForegroundColor Cyan
  winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
  AtualizaPath
} else { Write-Host "1/4 Node.js já instalado" }

if (-not (Tem "python")) {
  Write-Host "2/4 Instalando Python..." -ForegroundColor Cyan
  winget install -e --id Python.Python.3.11 --accept-source-agreements --accept-package-agreements
  AtualizaPath
} else { Write-Host "2/4 Python já instalado" }

if (-not (Tem "ffmpeg")) {
  Write-Host "3/4 Instalando FFmpeg..." -ForegroundColor Cyan
  winget install -e --id Gyan.FFmpeg --accept-source-agreements --accept-package-agreements
  AtualizaPath
} else { Write-Host "3/4 FFmpeg já instalado" }

Write-Host "4/4 Instalando as bibliotecas (pode levar alguns minutos)..." -ForegroundColor Cyan
python -m pip install --upgrade pip | Out-Null
python -m pip install "av<19" faster-whisper
npm install --no-audit --no-fund

if (-not (Test-Path ".env")) {
  Copy-Item ".env.exemplo" ".env"
  Write-Host ""
  Write-Host "Abra o Farol > Estúdio de vídeo > 'Conectar PC', copie o token e cole aqui." -ForegroundColor Yellow
  $token = Read-Host "Token do PC"
  (Get-Content ".env") -replace "^WORKER_TOKEN=.*", "WORKER_TOKEN=$token" | Set-Content ".env"
}

Write-Host "Baixando o modelo de transcrição (só na primeira vez)..." -ForegroundColor Cyan
python -c "from faster_whisper import WhisperModel; WhisperModel('small', device='cpu', compute_type='int8')"

# Inicia junto com o Windows
$startup = [Environment]::GetFolderPath("Startup")
$atalho = Join-Path $startup "Farol Worker.lnk"
$ws = New-Object -ComObject WScript.Shell
$sc = $ws.CreateShortcut($atalho)
$sc.TargetPath = Join-Path $PSScriptRoot "iniciar.bat"
$sc.WorkingDirectory = $PSScriptRoot
$sc.WindowStyle = 7
$sc.Save()

Write-Host ""
Write-Host "Pronto! O editor vai abrir sozinho sempre que o Windows ligar." -ForegroundColor Green
Write-Host "Abrindo agora..." -ForegroundColor Green
Start-Process -FilePath (Join-Path $PSScriptRoot "iniciar.bat") -WorkingDirectory $PSScriptRoot -WindowStyle Minimized
Read-Host "Enter para fechar"
