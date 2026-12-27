# Universal EXE & APK Builder (`exe-apk-installer`)

Drop any Vite/React web app `.zip` from your browser dashboard to build **Windows `.exe` (Installer + Portable)** and **Android `.apk`** via GitHub Actions — and download both directly from the same page.

## Included Files
- `index.html`, `styles.css`, `app.js` — Web dashboard (host on GitHub Pages)
- `.github/workflows/build.yml` — Universal Windows `.exe` builder
- `.github/workflows/build-android-apk.yml` — Universal Android `.apk` builder (auto Capacitor + auto app icon)

## 1-Time Setup
1. Upload/push all files from this ZIP to `https://github.com/bramhalab1809/exe-apk-installer` (`main` branch).
2. Open **Settings -> Pages** -> Source: **Deploy from a branch** -> Branch: **`main`** / **`/ (root)`** -> **Save**.
3. Open `https://bramhalab1809.github.io/exe-apk-installer/`, paste a GitHub Personal Access Token (`repo` + `workflow` scopes), click **Save & Test**, and drop any app `.zip`!
