# KAIROS TEST &mdash; Online Examination & Assessment Platform

A responsive, full-stack online examination and coding assessment platform for **Kairos Club**, built with React, Vite, Tailwind CSS, Node.js, Express, and MongoDB.

---

## Key Features

### Role-Based Access Control
- **Admin:** Create, schedule, edit, publish, and delete tests; create and manage teacher accounts; manage student accounts; review activity/violation logs; release results and export CSV reports.
- **Teacher:** Manage assigned tests, add 5–20 MCQ or coding questions with independent marks, configure starter boilerplate, execution limits, and public/hidden test cases, preview tests, review coding submissions, and award partial marks.
- **Student:** Register via `/register`, view upcoming/available/completed assessments, take proctored MCQ & coding exams with Monaco Editor, and view released scorecards.

### Coding Environment & Security
- Monaco Editor + Plain Text mode supporting Python, C++, Java, and C.
- Isolated sandbox execution (or Judge0 API via `JUDGE0_API_URL` / `JUDGE0_API_KEY`).
- Student responses omit MCQ answer keys, hidden test cases, and private explanations prior to result release.
- Server-enforced deadlines, autosave, and JWT authentication with bcrypt password hashing.

### Proctoring & Integrity Controls
- Mandatory pre-exam webcam verification and fullscreen entry.
- Real-time eye-gaze and head-movement tracking (`±17%` eye / `±23%` head allowance): issues 2 warnings and disqualifies on the 3rd violation with `0` marks.
- Immediate zero-tolerance disqualification (`0` marks) on exiting fullscreen, switching tabs, losing window focus, or disconnecting the camera.

---

## Tech Stack
- **Frontend:** React 19, Vite, Tailwind CSS, Lucide React, Monaco Editor
- **Backend:** Node.js, Express, Mongoose, JWT, BcryptJS, Helmet, Express Rate Limit
- **Database:** MongoDB / MongoDB Atlas

---

## Local Setup

```bash
# Install dependencies for backend and frontend
npm run install:all
```

Create `backend/.env` based on `backend/.env.example`:
```env
PORT=5000
MONGODB_URI=mongodb://localhost:27017/kairos_test_platform
JWT_SECRET=replace_with_a_long_random_secret_string
JWT_EXPIRE=24h
CLIENT_URL=http://localhost:5173
NODE_ENV=development
ADMIN_EMAIL=testadmin@edu.in
ADMIN_PASSWORD=your_secure_admin_password
```

Run locally:
```bash
# Backend (http://localhost:5000)
npm run dev:backend

# Frontend (http://localhost:5173)
npm run dev:frontend

# Business-rule tests
npm test
```

---

## Deploying to Render

This repository includes [render.yaml](render.yaml) and root `build` / `start` scripts so it deploys directly as a single **Render Web Service** (Express serves the built React `frontend/dist` bundle alongside `/api/*`):

1. Connect your GitHub repository (`MohdJasimAli/Quizzerapp`) in the Render Dashboard (**New +** &rarr; **Web Service** or **Blueprint**).
2. Set **Build Command:** `npm run build`
3. Set **Start Command:** `npm start`
4. Add Environment Variables on Render:
   - `NODE_ENV=production`
   - `MONGODB_URI=<your MongoDB Atlas connection string>`
   - `JWT_SECRET=<random secret string>`
   - `ADMIN_EMAIL=testadmin@edu.in`
   - `ADMIN_PASSWORD=<your admin password>`
   - Optional: `JUDGE0_API_URL`, `JUDGE0_API_KEY`, `JUDGE0_HOST`
5. Deploy — on first startup, `bootstrapAdmin` ensures the administrator account is provisioned automatically.
