@echo off
echo ========================================================
echo Starting NetSec InfoTech Platform (Development Mode)...
echo ========================================================

echo Starting Backend Server on port 5000...
start "NetSec Backend (Node.js)" cmd /k "cd server && npm start"

echo Starting Frontend on port 3000...
start "NetSec Frontend (Next.js)" cmd /k "cd client && npm run dev"

echo.
echo Application started!
echo Frontend: http://localhost:3000
echo Backend:  http://localhost:5000/api/health
echo ========================================================
