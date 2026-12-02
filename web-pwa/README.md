# UserHub Web & PWA (Vercel Deployment)

This folder (`web-pwa/`) is the browser-installable Progressive Web App (PWA) companion to the native Android app. Both apps share the **exact same Firebase project**, **Google Sign-In**, and **Cloud Firestore database**, so users added or updated in either app sync in real time.

## 1. Register a Firebase Web App (One-Time Setup)
1. Open the [Firebase Console](https://console.firebase.google.com/project/gen-lang-client-0279361612/settings/general).
2. Under **Your apps**, click **Add app** -> **Web (`</>`)**, give it a nickname (e.g., `UserHub Web`), and copy the `apiKey` and `appId`.
3. Under **Authentication -> Settings -> Authorized domains**, add your Vercel domain (e.g., `your-app.vercel.app`).

## 2. Deploy to Vercel via GitHub
1. Push this repository to GitHub.
2. In Vercel, click **Add New Project** and import your GitHub repository.
3. Set **Root Directory** to `web-pwa`.
4. Add the Environment Variables from `web-pwa/.env.example`:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN` (`gen-lang-client-0279361612.firebaseapp.com`)
   - `VITE_FIREBASE_PROJECT_ID` (`gen-lang-client-0279361612`)
   - `VITE_FIREBASE_STORAGE_BUCKET` (`gen-lang-client-0279361612.firebasestorage.app`)
   - `VITE_FIREBASE_MESSAGING_SENDER_ID` (`894811271239`)
   - `VITE_FIREBASE_APP_ID`
   - `VITE_FIREBASE_DATABASE_ID` (`ai-studio-android-userhub-c6f69c2e-e562-4b35-a58a-bbbc909c325f`)
5. Deploy! On Android Chrome, open your Vercel URL and tap **Install App** (or Chrome Menu -> **Install app**).
