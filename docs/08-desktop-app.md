# 08 — Desktop app

The desktop app is an **Electron wrapper** around the web app. It does NOT have a separate UI — `loadURL('http://localhost:3000')` and let Next.js do the rest.

## Why a wrapper, not a rebuild

Two reasons:

1. **One UI codebase**. Bugs fixed once, features shipped once.
2. **Desktop-native niceties without rewriting**. Menu bar, keyboard shortcuts, OS-level file dialogs (when we wire them), system tray, native window controls.

The downside: no offline mode (the API and web server must be reachable). That's acceptable because the AI providers require network anyway.

## File structure

```
apps/desktop/
  package.json              "main": "src/main/index.js"
  project.json              Nx serve/build targets
  electron-builder.yml      Packaging config for Win/Mac/Linux
  src/
    main/
      index.js              The main process (the Node side)
    preload/
      index.js              Sandboxed bridge between main and renderer
  resources/
    icon.ico                Windows
    icon.icns               macOS
    icon.png                Linux
    README.md               (you must add the actual icons)
```

## The main process

[`apps/desktop/src/main/index.js`](../apps/desktop/src/main/index.js) is the Node-running-Electron process. It:

1. Creates a `BrowserWindow` at 1440×900 (min 1100×700), black background (matches dark theme so no flash on load).
2. Loads `process.env.CINE_WEB_URL` (default `http://localhost:3000`).
3. Installs an app menu with `File`, `View`, `Help` sections.
4. Wires `Cmd/Ctrl+H/P/T/,` to send IPC `navigate` events to the renderer.
5. Handles security:
   - `contextIsolation: true` + `sandbox: true` + `nodeIntegration: false`
   - External links open in the system browser via `shell.openExternal`
   - `will-navigate` is gated to known hosts; anything else opens externally

## The preload

[`apps/desktop/src/preload/index.js`](../apps/desktop/src/preload/index.js) uses `contextBridge.exposeInMainWorld` to expose a small, audited surface:

```ts
window.cineStudio = {
  getAppInfo: () => Promise<{ version, platform, apiUrl, isDev }>,
  getApiUrl: () => Promise<string>,
  onNavigate: (handler: (path: string) => void) => () => void,  // returns disposer
};
```

The web app can check `typeof window.cineStudio !== 'undefined'` to detect desktop and enable desktop-only features. Today it doesn't — the desktop is just a window onto the web. Future additions:

- Auto-deeplink: the web app's `onNavigate` handler calls `router.push(path)` when the menu fires
- Native file picker for screenplay upload (PDF/FDX)
- Drag-and-drop screenplay files onto the window → upload via IPC

## Running it

```bash
# Terminal 1
yarn start:api

# Terminal 2
yarn start:web    # Next.js dev server on :3000

# Terminal 3 (after web is up)
yarn start:desktop
```

The Electron app spawns, loads `http://localhost:3000`, opens DevTools (only in dev), and shows the same UI you'd get in Chrome.

## Packaging for distribution

[`electron-builder.yml`](../apps/desktop/electron-builder.yml) is the source of truth for installer creation:

- **Windows**: NSIS installer (`Cine Studio Setup.exe`) — user can choose install location, gets a desktop shortcut + Start menu entry.
- **macOS**: `.dmg` (drag-to-Applications). Category: `public.app-category.video`.
- **Linux**: AppImage + `.deb`. Category: `AudioVideo`.

```bash
yarn build:desktop
```

Outputs to `dist/packages/desktop/`.

**For prod distribution**, you should:

1. Replace the `loadURL` with `electron-serve` pointing to a bundled Next.js export so the app works without a running web server (already a dev dep — just wire it). Or, ship the API + web server as side-by-side child processes spawned by Electron.
2. Generate real icons (the `resources/` dir has a README pointing to that).
3. Code-sign:
   - Windows: EV cert (~$300/yr), set in env or `electron-builder.yml`
   - macOS: Apple Developer cert + notarization (`afterSign` hook)
   - Linux: no signing needed for AppImage
4. Set up auto-updates with `electron-updater` (it's in the electron-builder family). Host the latest releases on GitHub Releases or your own server.

## IPC patterns

When you do need a desktop-only feature:

### Renderer → Main (request/response)

Main:

```js
ipcMain.handle("open-file-dialog", async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
    properties: ["openFile"],
    filters: [
      { name: "Screenplays", extensions: ["fountain", "fdx", "pdf", "txt"] },
    ],
  });
  if (canceled) return null;
  const buffer = await fs.promises.readFile(filePaths[0]);
  return {
    name: path.basename(filePaths[0]),
    content: buffer.toString("utf-8"),
  };
});
```

Preload:

```js
contextBridge.exposeInMainWorld('cineStudio', {
  ...,
  openFileDialog: () => ipcRenderer.invoke('open-file-dialog'),
});
```

Renderer:

```ts
const result = await window.cineStudio?.openFileDialog();
if (result) setScreenplayText(result.content);
```

### Main → Renderer (push)

Main:

```js
mainWindow.webContents.send("navigate", "/projects/new");
```

Renderer (via preload bridge):

```ts
const off = window.cineStudio?.onNavigate((path) => router.push(path));
useEffect(() => () => off?.(), []);
```

## Security checklist

- ✅ `contextIsolation: true` (default in Electron 12+, explicit here)
- ✅ `nodeIntegration: false`
- ✅ `sandbox: true`
- ✅ `setWindowOpenHandler` denies new windows by default, opens externally instead
- ✅ `will-navigate` blocks navigation to non-allowlisted hosts
- ✅ No remote module usage
- ✅ Preload only exposes audited functions, no raw IPC

What's not done:

- ❌ No CSP enforced in `BrowserWindow.webContents.session.webRequest.onHeadersReceived` — relies on Next.js to send a good CSP. Tighten this for prod.
- ❌ No certificate pinning for the API URL — fine in dev, consider for prod if you serve over a self-signed cert.

## Cross-platform gotchas

| Issue                        | Notes                                                                                                      |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Window controls position     | Default `titleBarStyle: 'default'` — different on each OS, but native. Customize per-platform if needed.   |
| Accelerators (`CmdOrCtrl+X`) | `CmdOrCtrl` resolves correctly. Avoid `Cmd+W` (system close) and `Cmd+Q` (system quit) for custom actions. |
| Path separators              | Use `path.join`, never literal `\\` or `/`.                                                                |
| Auto-launch on boot          | `app.setLoginItemSettings({ openAtLogin: true })` works on Win/Mac. Linux varies — use systemd user unit.  |

## Why no `apps/desktop/tsconfig.json`

The desktop app is plain JS (CommonJS) — it doesn't need TypeScript compilation. The main process and preload are simple enough that TS just adds build steps without much value. If you grow the desktop logic (custom file dialogs, child-process API spawning), migrate to TS then.
