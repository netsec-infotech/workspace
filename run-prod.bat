@echo off
echo ========================================================
echo Starting NetSec InfoTech Platform (Production Mode)...
echo ========================================================

echo 1. Building Frontend (Next.js)...
cd client
call npm.cmd run build
if %errorlevel% neq 0 (
    echo Build failed!
    pause
    exit /b %errorlevel%
)
cd ..

echo 2. Starting Backend Server on port 5000...
start "NetSec Backend (Node.js)" cmd /k "cd server && npm start"

echo 3. Starting Frontend Server on port 3000...
start "NetSec Frontend (Next.js)" cmd /k "cd client && npm run start"

echo.
echo Application started in production mode!
echo Frontend: http://localhost:3000
echo Backend:  http://localhost:5000/api/health
echo ========================================================
