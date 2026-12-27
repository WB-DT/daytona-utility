@echo off
setlocal
set "LAUNCHER=%~dp0tools\launch-roundtable.mjs"
if not exist "%LAUNCHER%" (
  echo Could not find "%LAUNCHER%".
  echo Keep this file in the project root.
  pause
  exit /b 1
)
where node >nul 2>nul
if not errorlevel 1 goto :use_node
where bun >nul 2>nul
if not errorlevel 1 goto :use_bun
if defined FREEBUFF_BUN if exist "%FREEBUFF_BUN%" goto :use_freebuff
echo Node.js was not found. Install Node.js or Bun, then run this file again.
pause
exit /b 1

:use_node
node "%LAUNCHER%" %*
set "RC=%ERRORLEVEL%"
goto :done

:use_bun
bun "%LAUNCHER%" %*
set "RC=%ERRORLEVEL%"
goto :done

:use_freebuff
"%FREEBUFF_BUN%" "%LAUNCHER%" %*
set "RC=%ERRORLEVEL%"

:done
if not "%RC%"=="0" (
  echo.
  echo Could not start the round table.
  pause
)
exit /b %RC%
