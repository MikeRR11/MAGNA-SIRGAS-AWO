const { app, BrowserWindow, ipcMain, nativeImage, Menu, shell, dialog, clipboard } = require("electron");
const url = require("url");
const path = require("path");
const fs = require("fs");
const ejse = require("ejs-electron");

// Log de errores no capturados — útil para diagnosticar fallos reportados
// por usuarios sin acceso a DevTools. Se guarda junto a los datos de la app.
const errorLogPath = path.join(app.getPath("userData"), "errores.log");
function logError(label, err) {
  try {
    fs.appendFileSync(errorLogPath, `[${new Date().toISOString()}] ${label}: ${(err && err.stack) || err}\n`);
  } catch (e) {}
}
process.on("uncaughtException", (err) => logError("uncaughtException", err));
process.on("unhandledRejection", (err) => logError("unhandledRejection", err));

// Portapapeles: desde Electron 40 el módulo clipboard ya no está disponible en
// el proceso de la ventana; la copia limpia para Excel pasa por aquí.
ipcMain.handle("portapapeles-escribir", (event, texto) => {
  clipboard.writeText(String(texto == null ? "" : texto));
  return true;
});

ipcMain.handle("guardar-xlsx", async (event, payload) => {
  try {
    const XLSX = require("xlsx");
    const rows = payload && payload.rows;
    const filename = (payload && payload.filename) || "plantilla.xlsx";
    const sheetName = (payload && payload.sheetName) || "Hoja1";
    const autoSave = !!(payload && payload.autoSave);
    if (!Array.isArray(rows) || rows.length === 0) {
      return { ok: false, error: "No hay datos para guardar." };
    }

    const downloadsDir = app.getPath("downloads");
    const safeName = path.basename(filename).replace(/[<>:"/\\|?*]/g, "_");
    let target;
    if (autoSave) {
      const parsed = path.parse(safeName);
      target = path.join(downloadsDir, safeName);
      let i = 1;
      while (fs.existsSync(target)) {
        target = path.join(downloadsDir, `${parsed.name}_${i}${parsed.ext}`);
        i += 1;
      }
    } else {
      const parent = BrowserWindow.fromWebContents(event.sender);
      const dialogTitle = /^resultados/i.test(safeName)
        ? "Guardar resultados XLSX"
        : "Guardar plantilla XLSX";
      const selected = await dialog.showSaveDialog(parent, {
        title: dialogTitle,
        defaultPath: path.join(downloadsDir, safeName),
        filters: [
          { name: "Excel", extensions: ["xlsx"] },
          { name: "Todos los archivos", extensions: ["*"] },
        ],
      });

      if (selected.canceled || !selected.filePath) {
        return { ok: false, canceled: true };
      }

      target = selected.filePath.toLowerCase().endsWith(".xlsx")
        ? selected.filePath
        : `${selected.filePath}.xlsx`;
    }

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    const buffer = XLSX.write(wb, { bookType: "xlsx", type: "buffer" });
    fs.writeFileSync(target, buffer);
    if (!autoSave) shell.showItemInFolder(target);
    return { ok: true, path: target, autoSaved: autoSave };
  } catch (err) {
    logError("guardar-xlsx", err);
    return { ok: false, error: (err && err.message) || String(err) };
  }
});

if (!app.isPackaged && process.env.NODE_ENV !== "production") {
  require("electron-reload")(__dirname, {});
}

// Identificador propio de esta versión derivada (no usa el espacio de nombres del IGAC, para
// no confundirse con la versión oficial, que usa co.gov.igac.magnasirgas7).
app.setAppUserModelId("io.github.mikerr11.magnasirgasawo");

ejse.data({ titulo: "Bienvenido" });

const appIcon = nativeImage.createFromPath(path.join(__dirname, "src/img/favicon.ico"));

const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https:",
  "style-src 'self' 'unsafe-inline' https:",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob:",
  "connect-src 'self' https:",
  "font-src 'self' data: https:",
].join("; ");

let splashWindow = null;
let mainWindow = null;
let introDone = false;
let mainReady = false;

function showMain() {
  if (!introDone || !mainReady) return;
  mainWindow.show();
  if (splashWindow && !splashWindow.isDestroyed()) splashWindow.close();
}

ipcMain.on("intro-done", () => {
  introDone = true;
  showMain();
});

const createWindows = () => {
  // ── Ventana splash (intro video) ──────────────────────────
  Menu.setApplicationMenu(null);

  splashWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    backgroundColor: "#000000",
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
    },
    icon: appIcon,
  });

  splashWindow.webContents.on("did-fail-load", (e, code, desc, failedUrl) =>
    logError("splash did-fail-load", `${code} ${desc} ${failedUrl}`)
  );
  splashWindow.loadFile(path.join(__dirname, "src/view/intro.html"));

  splashWindow.webContents.session.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        "Content-Security-Policy": [
          contentSecurityPolicy,
        ],
      },
    });
  });

  // ── Ventana principal (carga en background) ───────────────
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    backgroundColor: "#000000",
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
    },
    icon: appIcon,
  });

  mainWindow.webContents.session.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        "Content-Security-Policy": [
          contentSecurityPolicy,
        ],
      },
    });
  });

  mainWindow.webContents.on("did-fail-load", (e, code, desc, failedUrl) =>
    logError("main did-fail-load", `${code} ${desc} ${failedUrl}`)
  );

  mainWindow.loadURL(
    url.format({
      pathname: path.join(__dirname, "src/view/index.ejs"),
      protocol: "file",
      slashes: true,
    })
  );

  mainWindow.once("ready-to-show", () => {
    mainWindow.setIcon(appIcon);
    mainReady = true;
    showMain();
  });

  if (process.env.NODE_ENV === "development") {
    mainWindow.webContents.openDevTools();
  }
};

app.whenReady().then(() => {
  ejse.listen();
  createWindows();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindows();
  });
}).catch((err) => logError("app.whenReady chain error", err));

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
