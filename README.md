# BMW Cars Models Management System

A full-stack luxury automotive showroom web application built with **Angular**, **Node.js**, **Express.js**, **MongoDB**, and **Three.js**. Designed with a **Stealth Dark Luxury Glassmorphism** aesthetic, it delivers an interactive 3D car configurator, smart AI features, and a complete real-world admin management system.

### Key Features
- **Interactive 3D BMW Studio:** Customize exterior paint, wheels, brake calipers, window tint, lighting environments, headlights, and engine sound in real time.
- **AI Lifestyle Matchmaker ("Find My BMW"):** Recommends the best-matching BMW models based on budget, fuel preference, and driving lifestyle with estimated EMI.
- **Per-Car Booking Token & Pre-Order Flow:** Dynamic token amounts per model, test drive scheduling, workshop services, and downloadable PDF receipts with QR codes.
- **Smart Admin Panel:** Manage cars, inline stock updates with a live total-inventory KPI, 3D `.glb` & image uploads, real-world request status workflows, and automatic 24-hour cleanup for rejected requests.
- **AI-Powered Admin Tools:** Review Sentiment Filter (`Positive`, `Neutral`, `Negative`) and live **AI Demand & Restock Predictor** with automatic inventory alerts.

---

## Project Structure

- **Frontend (`Frontend/`):** Angular `^22.3.0` (`@angular/core` `22.3.4`, `@angular/cli` `^22.3.2`) — runs on `http://localhost:4200`
- **Backend (`Backend/`):** Node.js + Express + MongoDB (Mongoose) — runs on `http://localhost:5000`
- **3D Models (`Frontend/public/models/`):** `.glb` / `.gltf` assets tracked with **Git LFS**

---

## First-Time Setup & Getting Started

### Prerequisites
- **Node.js** (LTS recommended) and **npm**
- **MongoDB** running locally on `mongodb://127.0.0.1:27017` (or a MongoDB Atlas URI)
- **Git LFS** (to download the full `.glb` 3D models)

### 1. Clone & Download 3D Models

```bash
git clone https://github.com/jenishkumbhani07/BMW-Cars-Angular.git
cd BMW-Cars-Angular
git lfs pull
```

> **Note:** 3D `.glb` models in `Frontend/public/models/` are stored using **Git LFS**. Run `git lfs pull` after cloning so all 3D models load properly in the 3D Studio.

### 2. Backend Setup (`http://localhost:5000`)

```bash
cd Backend
npm install
```

Create your environment file by copying `Backend/.env.example` to `Backend/.env`:

- **Windows (PowerShell):** `Copy-Item .env.example .env`
- **macOS / Linux / Git Bash:** `cp .env.example .env`

Then update `Backend/.env` if needed:

```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/bmw_angular_db
JWT_SECRET=your_super_secret_jwt_key
CLIENT_URL=http://localhost:4200
```

*(Optional, first time only)* Seed sample BMW models and the default admin account:

```bash
npm run seed
```

Start the backend server:

```bash
# Development mode (auto-reloads on file changes)
npm run dev

# Or standard start
npm start
```

### 3. Frontend Setup (`http://localhost:4200`)

Open a second terminal from the repository root:

```bash
cd Frontend
npm install
npm start
```

Open `http://localhost:4200` in your browser.

---

## Optional Note: Running the Backend with PM2

If your local environment manages the backend as a single shared process on port `5000` with PM2 (`bmw-backend`), avoid starting a second `node server.js` instance:

```bash
# Check status (should show 1 'bmw-backend' process online)
pm2 list

# Restart after backend code changes
pm2 restart bmw-backend
```
