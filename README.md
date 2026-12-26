# BMW Cars Models Management System (Angular + Shared MERN Backend)

## Architecture
- **Frontend (Angular 22):** `C:\834\BMW in Angular\Frontend` — runs on `http://localhost:4200`
- **Shared Backend (Express + MongoDB):** `C:\BMW Cars Models Management System\backend` — runs on `http://localhost:5000` (managed by **PM2** as `bmw-backend`)
- **Database:** MongoDB at `mongodb://127.0.0.1:27017/bmw_db`

## Backend Rule — Run Exactly ONE Instance on Port 5000
Never spawn duplicate background `node server.js` tasks. Check or restart the single existing backend instance:

```powershell
# Check status (should show exactly 1 'bmw-backend' process online)
pm2 list

# Reload after backend code changes (reuses the single instance cleanly)
pm2 restart bmw-backend
```

If PM2 is not running and you want local auto-reload during development:

```powershell
Set-Location "C:\BMW Cars Models Management System\backend"
npm run dev
```

*(Note: `server.js` now exits cleanly with code `0` on `EADDRINUSE` so accidental double-starts never pile up as zombie background processes.)*

## Frontend Startup

```powershell
Set-Location "C:\834\BMW in Angular\Frontend"
npm start
```
