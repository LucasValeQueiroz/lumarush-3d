import path from 'node:path';
import { app, BrowserWindow, Menu, shell } from 'electron';
import { createLanServer } from '../server/lanServer.mjs';

let mainWindow = null;
let lanServer = null;

// Ensure smooth WebGL / Three.js rendering on Windows x64 GPUs
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-webgl');

function startEmbeddedServer(rootDir) {
  return new Promise((resolve, reject) => {
    const { server } = createLanServer({ rootDir });

    const listenOnPort = (port) => {
      server.once('error', (err) => {
        if (err && err.code === 'EADDRINUSE' && port !== 0) {
          listenOnPort(0);
        } else {
          reject(err);
        }
      });

      server.listen(port, '0.0.0.0', () => {
        const addr = server.address();
        const activePort = typeof addr === 'object' && addr ? addr.port : port;
        resolve({ server, port: activePort });
      });
    };

    listenOnPort(4173);
  });
}

async function createMainWindow() {
  const rootDir = app.getAppPath();
  const started = await startEmbeddedServer(rootDir);
  lanServer = started.server;

  Menu.setApplicationMenu(null);

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 760,
    minWidth: 960,
    minHeight: 540,
    title: 'LumaRush 3D — LUMAIRAM',
    backgroundColor: '#0f172a',
    icon: path.join(rootDir, 'build', 'icon.png'),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Allow F11 fullscreen toggle
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
      event.preventDefault();
    }
  });

  await mainWindow.loadURL(`http://127.0.0.1:${started.port}/index.html`);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(createMainWindow).catch((err) => {
    console.error('Failed to start LumaRush 3D desktop:', err);
    app.quit();
  });

  app.on('window-all-closed', () => {
    if (lanServer) {
      lanServer.close();
      lanServer = null;
    }
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
