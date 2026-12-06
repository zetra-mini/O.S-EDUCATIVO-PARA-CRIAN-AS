@echo off
rem Atalho para o script de construcao no Windows. Exemplos:
rem   construir.bat              -^> verifica tudo
rem   construir.bat apk          -^> gera o APK
rem   construir.bat versao 4.3.1 -^> muda a versao
chcp 65001 >nul
cd /d "%~dp0"
where py >nul 2>nul
if %errorlevel%==0 (
  py -3 construir.py %*
) else (
  python construir.py %*
)
exit /b %errorlevel%
