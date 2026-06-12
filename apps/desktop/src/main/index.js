const {
  app,
  BrowserWindow,
  shell,
  ipcMain,
  Menu,
  dialog,
} = require("electron");
const path = require("path");

const isDev = !app.isPackaged;
const WEB_URL = process.env.CINE_WEB_URL || "http://localhost:3000";
const API_URL = process.env.CINE_API_URL || "http://localhost:4000";

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    title: "Cine Studio",
    backgroundColor: "#0a0a0a",
    icon: path.join(__dirname, "..", "..", "resources", "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "..", "preload", "index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
    show: false,
    titleBarStyle: "default",
    autoHideMenuBar: false,
  });

  Menu.setApplicationMenu(buildMenu());
  mainWindow.loadURL(WEB_URL);

  mainWindow.once("ready-to-show", () => {
    mainWindow.show();
    if (isDev) mainWindow.webContents.openDevTools({ mode: "detach" });
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("http")) shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

function buildMenu() {
  const navigate = (path) => mainWindow?.webContents.send("navigate", path);

  return Menu.buildFromTemplate([
    {
      label: "File",
      submenu: [
        {
          label: "New Project",
          accelerator: "CmdOrCtrl+N",
          click: () => navigate("/projects/new"),
        },
        { type: "separator" },
        { role: "quit" },
      ],
    },
    {
      label: "View",
      submenu: [
        {
          label: "Home",
          accelerator: "CmdOrCtrl+H",
          click: () => navigate("/"),
        },
        {
          label: "Projects",
          accelerator: "CmdOrCtrl+P",
          click: () => navigate("/projects"),
        },
        {
          label: "Tasks",
          accelerator: "CmdOrCtrl+T",
          click: () => navigate("/tasks"),
        },
        {
          label: "Settings",
          accelerator: "CmdOrCtrl+,",
          click: () => navigate("/settings"),
        },
        { type: "separator" },
        { role: "reload" },
        { role: "forceReload" },
        { role: "toggleDevTools" },
        { type: "separator" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { role: "resetZoom" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
    {
      label: "Help",
      submenu: [
        {
          label: "API Documentation",
          click: () => shell.openExternal(`${API_URL}/api/docs`),
        },
        { type: "separator" },
        {
          label: `About Cine Studio v${app.getVersion()}`,
          click: () =>
            dialog.showMessageBox(mainWindow, {
              type: "info",
              title: "About Cine Studio",
              message: `Cine Studio Desktop v${app.getVersion()}`,
              detail: "AI-native film & video pre-production",
            }),
        },
      ],
    },
  ]);
}

ipcMain.handle("get-app-info", () => ({
  version: app.getVersion(),
  platform: process.platform,
  apiUrl: API_URL,
  isDev,
}));
ipcMain.handle("get-api-url", () => API_URL);

app.whenReady().then(createWindow);
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

app.on("web-contents-created", (_, contents) => {
  contents.on("will-navigate", (event, url) => {
    const parsed = new URL(url);
    const allowed = [new URL(WEB_URL).host, "localhost"];
    if (!allowed.includes(parsed.host)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });
});
