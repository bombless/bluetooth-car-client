const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const runOneSecond = require('./ping');   // 直接引入

function createWindow() {
  const win = new BrowserWindow({
    width: 300,
    height: 200,
    webPreferences: {
      preload: path.join(__dirname, 'renderer.js'), // 预加载脚本
      contextIsolation: true,
      nodeIntegration: false // 为安全起见关闭
    }
  });
  win.loadFile('index.html');
}

app.whenReady().then(createWindow);

// 监听渲染进程发来的 'run-ping' 事件
ipcMain.handle('run-ping', async () => {
  runOneSecond();          // 直接调用你的函数
});
