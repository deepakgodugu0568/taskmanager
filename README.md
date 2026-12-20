# TaskFlow

TaskFlow is a student-focused task manager for organizing coursework, tracking deadlines, and seeing study progress in one place. It includes a responsive web frontend and a Node.js/Express API backed by MongoDB.

**Vercel project dashboard:** [Open TaskFlow on Vercel](https://vercel.com/dashboard?projectId=prj_EuHQ7Vne1cSWmUWQk7L0lLZaSw3S)

## Features

- Register and sign in to a personal account
- Create, update, filter, and search tasks by subject, priority, status, and due date
- Track work as pending, in progress, or completed
- Upload and download task attachments
- Export tasks as CSV
- Receive optional due-date push reminders
- Manage user accounts with administrator tools
- Reset passwords by email when email delivery is configured

## Run locally

Requirements: Node.js 20.19 or newer and a MongoDB database.

1. Install dependencies from the project root:

   ```sh
   npm install
   ```

2. Copy `backend/.env.example` to `backend/.env` and set `MONGO_URI` to your MongoDB connection string and `JWT_SECRET` to a long, unique secret.
3. Start the API:

   ```sh
   npm --workspace backend run dev
   ```

The API runs at `http://localhost:5000`. To use the frontend locally, serve the `frontend/` directory with a static web server; its default API configuration targets the local backend.

## Deployment

The project is configured for Vercel. Set `MONGO_URI` and `JWT_SECRET` in the Vercel project environment variables before deploying. Configure `RESEND_API_KEY` and `RESEND_FROM_EMAIL` for password-reset email, and the `VAPID_*` variables plus `CRON_SECRET` for push reminders. Optional integrations can be left unset if they are not needed.

## Project layout

- `frontend/` — browser application
- `backend/` — Express API, MongoDB models, authentication, and task services
- `scripts/` — deployment build helper
