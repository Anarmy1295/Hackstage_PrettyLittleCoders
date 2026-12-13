@echo off
rem Drag a performance video onto this file: it plays on the screens of the 360 arena in the app.
rem Use only footage you have permission for. Double-click it to bring the generated concert back.
title SONA concert clip
cd /d "%~dp0"
set "PY=backend\.venv\Scripts\python.exe"
if not exist "%PY%" (
  echo Run "Start Aftermovie.bat" once first: it installs what is needed.
  pause
  exit /b 1
)
if "%~1"=="" (
  echo No video given. Drag a video file onto this icon to use it.
  choice /m "Put the generated concert back in the app"
  if errorlevel 2 exit /b 0
  "%PY%" backend\scripts\make_demo_concert.py --restore
) else (
  echo Only use footage you have permission for.
  set "START=0"
  set /p "START=Where should the 2 minutes start? For example 1:30, or Enter for the beginning: "
  call :render "%~1"
)
echo.
echo If it says Done above, press Run in Android Studio to update the app.
pause
exit /b

:render
"%PY%" backend\scripts\make_demo_concert.py --clip "%~1" --start "%START%"
exit /b
