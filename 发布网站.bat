@echo off
cd /d "%~dp0"
where git >nul 2>&1
if errorlevel 1 (
  echo [ERROR] git not found. Please tell your assistant.
  pause
  exit /b 1
)
git add -A
git diff --cached --quiet
if errorlevel 1 (
  git commit -m "update site"
  git push origin main
) else (
  echo No changes to publish.
)
echo.
echo Done. Website updates in 1-2 minutes.
pause
