@echo off
cd /d "%~dp0"
if exist "dist\Guitar-AG-Physics.html" (
  start "" "dist\Guitar-AG-Physics.html"
) else (
  echo Build the local listening copy first. See tools\audition\README.md.
  pause
)
