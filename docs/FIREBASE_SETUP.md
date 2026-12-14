# Firebase Setup & Deployment Guide

This guide walks through creating a Firebase project, enabling Cloud Firestore and Firebase Hosting, deploying security rules, configuring your local `.env`, and enabling automatic GitHub Actions deploys.

---

## 1. Create a Firebase Project

1. Open the [Firebase Console](https://console.firebase.google.com/) and click **Add project**.
2. Give your project a descriptive name (for example, `my-hri-face-study`) and note the **Project ID** (for example, `my-hri-face-study-12345`).
3. Google Analytics is optional—you can disable it to keep setup simple.
4. Click **Create project**.

---

## 2. Register a Web App & Copy Credentials

1. In your Firebase project overview, click the **Web (`</>`)** icon to register a web app.
2. Enter an app nickname (for example, `study-web-app`) and click **Register app**.
3. Copy the `firebaseConfig` values shown on screen (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`).
4. Copy `.env.example` to `.env` in your repository root and paste those values:

```bash
cp .env.example .env
```

```env
VITE_FIREBASE_API_KEY=AIza...
VITE_FIREBASE_AUTH_DOMAIN=my-hri-face-study.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=my-hri-face-study
VITE_FIREBASE_STORAGE_BUCKET=my-hri-face-study.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=123456789012
VITE_FIREBASE_APP_ID=1:123456789012:web:abcdef123456
```

> **Local fallback:** If you leave `.env` unconfigured while prototyping locally, the app still runs normally and prints all database writes to the browser console instead of Cloud Firestore.

---

## 3. Enable Cloud Firestore & Deploy Security Rules

1. In the Firebase Console, go to **Build → Firestore Database** and click **Create database**.
2. Choose a region close to your participant pool and start in **Production mode**.
3. Update `.firebaserc` in the repository root with your Firebase Project ID:

```json
{
  "projects": {
    "default": "my-hri-face-study"
  }
}
```

4. Install the Firebase CLI (if you do not have it yet), log in, and deploy `firestore.rules`:

```bash
npm install -g firebase-tools
firebase login
firebase deploy --only firestore:rules
```

### What `firestore.rules` Allows

The included [`firestore.rules`](../firestore.rules) follows a **write-only participant** model so participants can submit their own data without being able to read or delete anyone else's responses:

| Collection | Participant Access | Purpose |
| :--- | :--- | :--- |
| `sessions` | `create`, `update` | Session metadata, Prolific IDs, Latin Square sequence index, timing metrics, final comments, and completion/disqualification status. |
| `demographics` | `create` | One document per participant (`session_id`) storing demographic responses. |
| `trial_logs` | `create` | One document per evaluated stimulus containing all Likert ratings, open-ended answers, response time, and hover count. |

> **Admin access:** Researchers read and export data using the Firebase Console or a Firebase Admin SDK service account (see [`analysis/README.md`](../analysis/README.md)), which bypasses client-side security rules.

---

## 4. Deploy to Firebase Hosting

### Option A: Manual Deploy from Your Computer

```bash
npm run build
firebase deploy --only hosting
```

Your study will be live at `https://<your-firebase-project-id>.web.app`.

### Option B: Automatic Deploys with GitHub Actions (Recommended)

This template includes two pre-configured workflows in `.github/workflows/`:

- `firebase-hosting-merge.yml` — deploys to the live site on every push to `main`.
- `firebase-hosting-pull-request.yml` — deploys a temporary preview URL on every pull request.

Both workflows **skip deployment gracefully** until you add your Firebase credentials, so your repository's CI stays green right after clicking **Use this template**.

To enable automatic deploys:

1. **Create a Firebase deploy service account** (either via `firebase init hosting:github` or in Google Cloud Console → **IAM & Admin → Service Accounts** with the **Firebase Hosting Admin** role) and download its JSON key.
2. In your GitHub repository, open **Settings → Secrets and variables → Actions**.
3. Under **Secrets**, add:
   - `FIREBASE_SERVICE_ACCOUNT` — the full JSON contents of the service account key.
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
4. Under **Variables** (or **Secrets**), add:
   - `FIREBASE_PROJECT_ID` — your Firebase Project ID (for example, `my-hri-face-study`).
   - `VITE_PROLIFIC_COMPLETION_CODE` — your Prolific completion code (for example, `C1234567`).
   - `VITE_PROLIFIC_FAILED_COMPLETION_CODE` — optional Prolific code for disqualified / failed attention-check participants.

Push to `main` (or open a pull request) to trigger your first automated deploy.
