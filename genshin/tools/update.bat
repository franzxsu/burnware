@echo off
rem Genshin Companion without Claude: newest game data, or let another AI go on.
title Genshin Companion
cd /d "%~dp0"
where git >nul 2>nul
if errorlevel 1 echo Git is missing. Install it from https://git-scm.com/download/win and open this file again.& pause & exit /b 1
where node >nul 2>nul
if errorlevel 1 echo Node is missing. Install the LTS version from https://nodejs.org and open this file again.& pause & exit /b 1
set "TOOL=%~dp0update.mjs"
if not exist "%TOOL%" set "TOOL=%~dp0burnware\genshin\tools\update.mjs"
if not exist "%TOOL%" echo Downloading the project into "%~dp0burnware" ...& git -c core.autocrlf=false clone -q https://github.com/franzxsu/burnware.git burnware
if not exist "%TOOL%" echo That did not work. Check the internet connection and open this file again.& pause & exit /b 1
rem One line, because this file may be renewed while it runs
node "%TOOL%" %* & echo.& pause & exit /b
