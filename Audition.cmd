@echo off
cd /d "%~dp0"
node tools\audition\server.mjs --open
if errorlevel 1 pause
