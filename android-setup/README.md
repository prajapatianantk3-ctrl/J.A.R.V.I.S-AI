# J.A.R.V.I.S. Android APK Packaging Guide (Capacitor)

POWERED BY ANANT MEDIA CREATIVE — Created by Anant Prajapati

## 1. Prerequisites
- Node.js 22+
- Android Studio + Android SDK (API 34+)
- JDK 17+

## 2. Build & Sync Capacitor Project
```bash
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/app @capacitor/splash-screen @capacitor/status-bar
npx cap add android
```

Copy `android-setup/AndroidManifest.xml` permissions (`RECORD_AUDIO`, `CAMERA`, `INTERNET`) into `android/app/src/main/AndroidManifest.xml`, then run:

```bash
npx cap sync android
npx cap open android
```

## 3. Production Backend Connection
Because J.A.R.V.I.S. encrypts and stores your Gemini API key securely on the backend server (never in browser localStorage or frontend JS), point the Capacitor WebView or API client to your deployed HTTPS backend URL, or bundle the Node server alongside a secure desktop/mobile companion.

## 4. Hardware & OS Boundaries
- Camera (MediaPipe Hand Landmarker) and Microphone (Live Voice) work inside the Capacitor Android WebView with user-granted `CAMERA` and `RECORD_AUDIO` permissions.
- Browser/WebView gestures control the J.A.R.V.I.S. interface itself; controlling external OS apps or Windows desktop mouse cursor requires the separately installed Desktop Companion.
