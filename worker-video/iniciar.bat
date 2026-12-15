@echo off
title Farol PIER7 - Editor de videos
cd /d "%~dp0"
:loop
node src\worker.mjs
echo O editor parou. Reiniciando em 15 segundos...
timeout /t 15 /nobreak >nul
goto loop
