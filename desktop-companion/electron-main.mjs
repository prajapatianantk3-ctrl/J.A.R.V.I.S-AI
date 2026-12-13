import { app, BrowserWindow } from 'electron';
import { startCompanionServer } from './companion-server.mjs';

let mainWindow = null;
let companionServer = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 460,
    height: 360,
    title: 'J.A.R.V.I.S. Desktop Companion',
    backgroundColor: '#030816',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  const html = `<!doctype html>
  <html>
    <body style="margin:0;background:#030816;color:#e2e8f0;font-family:system-ui,sans-serif;padding:24px;">
      <h2 style="margin:0 0 6px;color:#22d3ee;letter-spacing:0.12em;">J.A.R.V.I.S. DESKTOP COMPANION</h2>
      <p style="margin:0 0 16px;font-size:12px;color:#94a3b8;">POWERED BY ANANT MEDIA CREATIVE</p>
      <div style="padding:14px;border:1px solid rgba(34,211,238,0.3);border-radius:12px;background:#07122d;font-size:13px;line-height:1.6;">
        <div><strong>Bridge Endpoint:</strong> http://127.0.0.1:4789</div>
        <div><strong>Security Mode:</strong> Strict Application Allowlist (No arbitrary shell)</div>
        <div><strong>Allowed Apps:</strong> Chrome, Notepad, Calculator, WhatsApp, Explorer, VS Code</div>
      </div>
    </body>
  </html>`;

  void mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
}

app.whenReady().then(() => {
  companionServer = startCompanionServer();
  createWindow();
});

app.on('window-all-closed', () => {
  if (companionServer) {
    companionServer.close();
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
