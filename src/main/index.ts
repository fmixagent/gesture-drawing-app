import { app, shell, BrowserWindow, ipcMain, dialog, net } from 'electron';
import { join } from 'path';
import { electronApp, optimizer, is } from '@electron-toolkit/utils';
import icon from '../../resources/icon.png?asset';
import { protocol } from 'electron/main';
import url from 'url';

import Store from 'electron-store';
import { autoUpdater } from 'electron-updater';
import { registerWebImageSearchHandlers } from './web-image-search';

autoUpdater.checkForUpdatesAndNotify();

function createWindow(): void {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 900,
    height: 670,
    show: false,
    autoHideMenuBar: true,
    alwaysOnTop: false,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
    },
  });

  // Open Chrome DevTools automatically in development
  if (process.env.NODE_ENV === 'development') {
    mainWindow.webContents.openDevTools();
  }

  mainWindow.on('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('enter-full-screen', () => {
    mainWindow.webContents.send('enter-full-screen');
  });

  mainWindow.on('leave-full-screen', () => {
    mainWindow.webContents.send('leave-full-screen');
  });

  // Ctrl/Cmd + R is the redo shortcut of the reference board, but Electron uses it to reload the
  // window (and the toolkit blocks it in production), so it's forwarded to the renderer instead
  mainWindow.webContents.on('before-input-event', (event, input) => {
    const isRedoShortcut =
      input.type === 'keyDown' &&
      input.code === 'KeyR' &&
      (input.control || input.meta) &&
      !input.shift &&
      !input.alt;
    if (!isRedoShortcut) return;
    event.preventDefault();
    mainWindow.webContents.send('shortcut:redo');
  });

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url);
    return { action: 'deny' };
  });

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL']);
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'));
  }
}

protocol.registerSchemesAsPrivileged([{ scheme: 'atom', privileges: { bypassCSP: true } }]);

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  protocol.handle('atom', (request) => {
    console.log('Handling atom protocol request:', request.url);
    const filePath = request.url.slice('atom:'.length);
    console.log('File path:', filePath);
    // const filePathClean = url.pathToFileURL(path.join(__dirname, filePath)).toString();
    const filePathClean = url.pathToFileURL(filePath).toString();
    console.log('Path file clean:', filePathClean);
    return net.fetch(filePathClean);
  });

  // Set app user model id for windows
  electronApp.setAppUserModelId('com.electron');

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window);
  });

  // IPC test
  ipcMain.on('ping', () => console.log('pong'));

  ipcMain.on('goFullscreen', () => {
    BrowserWindow.getFocusedWindow()?.setFullScreen(true);
  });

  ipcMain.on('exitFullscreen', () => {
    BrowserWindow.getFocusedWindow()?.setFullScreen(false);
  });

  ipcMain.handle('selectDirectory', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory'],
    });
    return result.filePaths.length > 0 ? result.filePaths[0] : null;
  });

  const store = new Store();
  // Store
  ipcMain.handle('electron-store:get', (_event, key) => {
    const storedKeyValue = store.get(key);
    return storedKeyValue;
  });
  ipcMain.handle('electron-store:set', (_event, key, value) => {
    store.set(key, value);
  });
  ipcMain.handle('electron-store:delete', (_event, key) => {
    store.delete(key);
  });

  ipcMain.handle('electron-store:getCategoryValue', (_event, category, key) => {
    const storedKeyValue = store.get(`${category}_${key}`);
    return storedKeyValue;
  });
  ipcMain.handle('electron-store:setCategoryValue', (_event, category, key, value) => {
    store.set(`${category}_${key}`, value);
  });
  ipcMain.handle('electron-store:deleteCategoryValue', (_event, category, key) => {
    store.delete(`${category}_${key}`);
  });
  ipcMain.handle('electron-store:getCategoryValues', (_event, category) => {
    const storedKeys = Object.keys(store.store);
    const categoryValues: string[] = [];
    for (let index = 0; index < storedKeys.length; index++) {
      const key = storedKeys[index];
      if (key.startsWith(`${category}_`)) {
        const storedKeyValue = store.get(key);
        categoryValues.push(storedKeyValue as string);
      }
    }
    return categoryValues;
  });

  // Reference board web image search
  registerWebImageSearchHandlers();

  // App
  createWindow();

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
