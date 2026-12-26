# BMW Cars Models Management System

A full-stack luxury automotive showroom web application built with **Angular**, **Node.js**, **Express.js**, **MongoDB**, and **Three.js**. Designed with a minimal white & ice-grey architectural aesthetic, it delivers an interactive 3D car configurator, smart AI features, and a complete real-world admin management system.

### Key Features
- **Interactive 3D BMW Studio:** Customize exterior paint, wheels, brake calipers, lighting environments, headlights, and engine sound in real time.
- **AI Lifestyle Matchmaker ("Find My BMW"):** Recommends the best-matching BMW models based on budget, fuel preference, and driving lifestyle with estimated EMI.
- **Per-Car Booking Token & Pre-Order Flow:** Dynamic token amounts per model, test drive scheduling, workshop services, and downloadable PDF receipts.
- **Smart Admin Panel:** Manage cars, inline stock updates with a live total-inventory KPI, 3D `.glb` & image uploads, real-world request status workflows, and automatic 24-hour cleanup for rejected requests.
- **AI-Powered Admin Tools:** Review Sentiment Filter (`Positive`, `Neutral`, `Negative`) and live **AI Demand & Restock Predictor** with automatic inventory alerts.

---

## Local Architecture & Startup

- **Frontend (Angular 22):** `Frontend/` — runs on `http://localhost:4200`
- **Backend (Express + MongoDB):** `Backend/` included in this repository; local development setup can also point to a shared port `5000` PM2 instance (`bmw-backend`) connected to MongoDB (`mongodb://127.0.0.1:27017/bmw_db`).

### Backend Rule — Run Exactly ONE Instance on Port 5000
Never spawn duplicate background `node server.js` tasks. Check or restart the single existing backend instance:

```powershell
# Check status (should show exactly 1 'bmw-backend' process online)
pm2 list

# Reload after backend code changes (reuses the single instance cleanly)
pm2 restart bmw-backend
```

For local auto-reload during development without PM2:

```powershell
Set-Location ".\Backend"
npm run dev
```

### Frontend Startup

```powershell
Set-Location ".\Frontend"
npm start
```

> **Note:** 3D `.glb` models in `Frontend/public/models/` and `Frontend/public/assets/models/` are stored using **Git LFS**. Run `git lfs pull` after cloning to download the full 3D assets.
