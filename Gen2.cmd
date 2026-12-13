@echo off
cd /d "%~dp0"
if exist "dist\Guitar-AG-Gen2.html" (
  start "" "dist\Guitar-AG-Gen2.html"
) else (
  echo Build the Gen 2 control preview first. See tools\audition\README.md.
  pause
)
