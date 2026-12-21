#!/usr/bin/env bash
# Gera public/downloads/farol-worker.zip (editor do PC). O desenho da capa é copiado do Farol para sair idêntico ao editor de capa.
set -euo pipefail
cd "$(dirname "$0")/.."
cp src/lib/esteira/capa-desenho.ts worker-video/remotion/capa-desenho.ts
cd worker-video
rm -f ../public/downloads/farol-worker.zip
zip -qr ../public/downloads/farol-worker.zip src .env.exemplo transcrever.py LEIA-ME.txt .gitignore package-lock.json package.json iniciar.bat instalar.ps1 remotion
unzip -l ../public/downloads/farol-worker.zip | tail -1
