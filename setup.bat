@echo off
cd /d "%~dp0"
where node >nul 2>nul && goto deps
echo Installing Node.js...
winget install -e --id OpenJS.NodeJS.LTS
set "PATH=%PATH%;%ProgramFiles%\nodejs"
where node >nul 2>nul || goto nonode
:deps
echo Installing project packages...
call npm ci || goto fail
findstr /b "VITE_SUPABASE_URL=https" .env >nul 2>nul && goto run
echo.
echo Find these in Supabase under Project Settings, API.
set /p SURL=Paste your Project URL: 
set /p SKEY=Paste your anon public key: 
>.env echo VITE_SUPABASE_URL=%SURL%
>>.env echo VITE_SUPABASE_ANON_KEY=%SKEY%
:run
echo Starting. Keep this window open. Press Ctrl+C to stop.
call npm run dev -- --open --port 5173 --strictPort
pause
exit /b
:nonode
echo Install Node.js from https://nodejs.org, then run setup.bat again.
pause
exit /b 1
:fail
echo Setup failed. Read the error above.
pause
exit /b 1
