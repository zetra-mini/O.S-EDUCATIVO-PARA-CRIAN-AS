@echo off
cd /d "%~dp0"
where pythonw >nul 2>&1
if %errorlevel%==0 (
    start "" pythonw jarvis_pais_pc.py %*
) else (
    python jarvis_pais_pc.py %*
)
