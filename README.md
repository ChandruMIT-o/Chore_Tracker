# FlatSync — Chore Tracker

## Running on Mobile (over Wi-Fi)

Make sure your PC and mobile device are connected to the **same Wi-Fi network**.

1. **Install dependencies** (first time only):
   ```powershell
   npm install
   ```

2. **Start the dev server** (already configured with `--host` and port `5173` in `package.json` / `vite.config.ts`):
   ```powershell
   npm run dev
   ```
   Vite will print a **Network** URL in the terminal, e.g.:
   ```text
   ➜  Network: http://192.168.1.10:5173/
   ```

3. *(Optional)* **Find your PC's Wi-Fi IPv4 address** manually in PowerShell/CMD if needed:
   ```powershell
   ipconfig
   ```
   Look for **IPv4 Address** under **Wireless LAN adapter Wi-Fi**.

4. **Open on your mobile browser**:
   Navigate to `http://<your-pc-ipv4>:5173` (e.g., `http://192.168.1.10:5173`).

5. **Production preview over Wi-Fi** (optional, serves the built `dist/` bundle on port `4173`):
   ```powershell
   npm run build
   npm run preview
   ```

> **Troubleshooting (Windows Firewall):** If your phone cannot reach the page, make sure your Wi-Fi network profile in Windows is set to **Private** (not Public), or allow Node.js / port `5173` through Windows Defender Firewall.

## Deploying to Firebase (Hosting, Firestore & Functions)

1. *(One-time, in Firebase Console for `crypto-quest-01`)*:
   - Enable **Authentication → Sign-in method → Anonymous** (silent zero-login auth for Firestore rules).
   - *(Optional, for closed-app Android background push)*: copy your Web Push **VAPID key** from **Project Settings → Cloud Messaging → Web Push certificates** into `.env.local` as `VITE_FIREBASE_VAPID_KEY=<key>`.

2. **Build & deploy everything (isolated from CryptoQuest):**
   ```powershell
   npm run build
   firebase deploy --only hosting:flatsync-csm,firestore:rules,functions:flatsync
   ```

3. **Install on Android / iOS:** Open `https://flatsync-csm.web.app` in Chrome (Android) → `⋮` → **Install app** (or Safari Share → **Add to Home Screen** on iOS).

---

# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `tsrs` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
