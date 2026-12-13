import { execFile } from 'child_process';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';

const PORT = 4789;
const HOST = '127.0.0.1';

/**
 * Strict OS application, system settings, and power command allowlists.
 * Arbitrary shell strings are NEVER executed; shell: false is enforced on every execFile call.
 */
export const ALLOWLIST_IDS = [
  'chrome',
  'notepad',
  'calculator',
  'whatsapp',
  'explorer',
  'vscode',
  'spotify',
];

export const ALLOWLIST_SETTINGS = ['main', 'bluetooth', 'wifi', 'sound', 'display'];

export function resolveAllowlistedLaunch(appId) {
  const platform = os.platform();

  if (platform === 'win32') {
    const winMap = {
      notepad: { bin: 'notepad.exe', args: [] },
      calculator: { bin: 'calc.exe', args: [] },
      chrome: { bin: 'cmd.exe', args: ['/c', 'start', '', 'chrome'] },
      whatsapp: { bin: 'explorer.exe', args: ['whatsapp:'] },
      explorer: { bin: 'explorer.exe', args: [] },
      vscode: { bin: 'code.cmd', args: [] },
      spotify: { bin: 'cmd.exe', args: ['/c', 'start', '', 'spotify:'] },
    };
    return winMap[appId] || null;
  }

  if (platform === 'darwin') {
    const macMap = {
      notepad: { bin: 'open', args: ['-a', 'TextEdit'] },
      calculator: { bin: 'open', args: ['-a', 'Calculator'] },
      chrome: { bin: 'open', args: ['-a', 'Google Chrome'] },
      whatsapp: { bin: 'open', args: ['-a', 'WhatsApp'] },
      explorer: { bin: 'open', args: ['-a', 'Finder'] },
      vscode: { bin: 'open', args: ['-a', 'Visual Studio Code'] },
      spotify: { bin: 'open', args: ['-a', 'Spotify'] },
    };
    return macMap[appId] || null;
  }

  const linuxMap = {
    notepad: { bin: 'gedit', args: [] },
    calculator: { bin: 'gnome-calculator', args: [] },
    chrome: { bin: 'google-chrome', args: [] },
    whatsapp: { bin: 'xdg-open', args: ['https://web.whatsapp.com'] },
    explorer: { bin: 'xdg-open', args: [os.homedir()] },
    vscode: { bin: 'code', args: [] },
    spotify: { bin: 'spotify', args: [] },
  };
  return linuxMap[appId] || null;
}

export function resolveAllowlistedClose(appId) {
  const platform = os.platform();
  if (platform === 'win32') {
    const procNames = {
      notepad: 'notepad.exe',
      calculator: 'CalculatorApp.exe',
      chrome: 'chrome.exe',
      whatsapp: 'WhatsApp.exe',
      vscode: 'Code.exe',
      spotify: 'Spotify.exe',
    };
    const proc = procNames[appId];
    return proc ? { bin: 'taskkill', args: ['/IM', proc, '/F'] } : null;
  }

  const unixNames = {
    notepad: platform === 'darwin' ? 'TextEdit' : 'gedit',
    calculator: platform === 'darwin' ? 'Calculator' : 'gnome-calculator',
    chrome: platform === 'darwin' ? 'Google Chrome' : 'chrome',
    whatsapp: 'WhatsApp',
    vscode: platform === 'darwin' ? 'Visual Studio Code' : 'code',
    spotify: platform === 'darwin' ? 'Spotify' : 'spotify',
  };
  const name = unixNames[appId];
  return name ? { bin: 'pkill', args: ['-x', name] } : null;
}

export function resolveSystemSettingsCommand(settingId) {
  if (!ALLOWLIST_SETTINGS.includes(settingId)) return null;
  const platform = os.platform();

  if (platform === 'win32') {
    const uriMap = {
      main: 'ms-settings:',
      bluetooth: 'ms-settings:bluetooth',
      wifi: 'ms-settings:network-wifi',
      sound: 'ms-settings:sound',
      display: 'ms-settings:display',
    };
    return { bin: 'explorer.exe', args: [uriMap[settingId]] };
  }

  if (platform === 'darwin') {
    const paneMap = {
      main: 'x-apple.systempreferences:',
      bluetooth: 'x-apple.systempreferences:com.apple.BluetoothSettings',
      wifi: 'x-apple.systempreferences:com.apple.NetworkSettings',
      sound: 'x-apple.systempreferences:com.apple.Sound-Settings.extension',
      display: 'x-apple.systempreferences:com.apple.Displays-Settings.extension',
    };
    return { bin: 'open', args: [paneMap[settingId]] };
  }

  return { bin: 'gnome-control-center', args: settingId === 'main' ? [] : [settingId] };
}

export function resolvePowerShutdownCommand() {
  const platform = os.platform();
  if (platform === 'win32') {
    return { bin: 'shutdown', args: ['/s', '/t', '5'] };
  }
  if (platform === 'darwin') {
    return { bin: 'osascript', args: ['-e', 'tell app "System Events" to shut down'] };
  }
  return { bin: 'systemctl', args: ['poweroff'] };
}

function readHostTelemetry() {
  const cpus = os.cpus();
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = Math.max(0, totalMem - freeMem);
  const ramPercent = totalMem > 0 ? Math.round((usedMem / totalMem) * 1000) / 10 : 0;
  const load = os.loadavg()[0] ?? 0;
  const cpuPercent = cpus.length > 0 ? Math.min(100, Math.round((load / cpus.length) * 1000) / 10) : null;

  let diskTotal = null;
  let diskUsed = null;
  let diskPercent = null;
  try {
    if (typeof fs.statfsSync === 'function') {
      const s = fs.statfsSync(process.cwd());
      const bs = Number(s.bsize) || 4096;
      diskTotal = Number(s.blocks) * bs;
      const free = Number(s.bavail ?? s.bfree) * bs;
      diskUsed = Math.max(0, diskTotal - free);
      diskPercent = diskTotal > 0 ? Math.round((diskUsed / diskTotal) * 1000) / 10 : null;
    }
  } catch {
    // Disk stat unavailable
  }

  let cpuTempC = null;
  try {
    if (os.platform() === 'linux' && fs.existsSync('/sys/class/thermal/thermal_zone0/temp')) {
      const val = Number(fs.readFileSync('/sys/class/thermal/thermal_zone0/temp', 'utf8').trim());
      if (Number.isFinite(val) && val > 0) {
        cpuTempC = Math.round((val > 1000 ? val / 1000 : val) * 10) / 10;
      }
    }
  } catch {
    // Temp unavailable
  }

  let batteryPercent = null;
  let batteryCharging = null;
  try {
    if (os.platform() === 'linux' && fs.existsSync('/sys/class/power_supply')) {
      for (const e of fs.readdirSync('/sys/class/power_supply')) {
        if (!e.startsWith('BAT')) continue;
        const cPath = path.join('/sys/class/power_supply', e, 'capacity');
        const sPath = path.join('/sys/class/power_supply', e, 'status');
        if (fs.existsSync(cPath)) {
          const pct = Number(fs.readFileSync(cPath, 'utf8').trim());
          if (Number.isFinite(pct)) batteryPercent = pct;
        }
        if (fs.existsSync(sPath)) {
          const st = fs.readFileSync(sPath, 'utf8').trim().toLowerCase();
          batteryCharging = st === 'charging' || st === 'full';
        }
        break;
      }
    }
  } catch {
    // Battery unavailable
  }

  const alerts = [];
  if (ramPercent >= 85) alerts.push('Your RAM usage is unusually high.');
  if (diskPercent !== null && diskPercent >= 90) alerts.push('Your disk storage is running low.');
  if (cpuPercent !== null && cpuPercent >= 85) alerts.push('Your system is experiencing high CPU usage.');

  return {
    serverCpuLoadPercent: cpuPercent,
    serverRamUsedBytes: usedMem,
    serverRamTotalBytes: totalMem,
    serverRamPercent: ramPercent,
    diskTotalBytes: diskTotal,
    diskUsedBytes: diskUsed,
    diskPercent,
    networkRxKbps: null,
    networkTxKbps: null,
    batteryPercent,
    batteryCharging,
    cpuTempC,
    runningProcesses: null,
    alerts,
    serverUptimeSec: Math.round(os.uptime()),
    cpuModel: cpus[0]?.model ?? 'Unknown CPU',
    cpuCores: cpus.length,
    platform: `${os.platform()} ${os.arch()}`,
    nodeVersion: process.version,
    source: 'desktop-companion',
    timestamp: new Date().toISOString(),
  };
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(payload));
}

export function startCompanionServer(port = PORT) {
  const server = http.createServer((req, res) => {
    if (req.method === 'OPTIONS') {
      sendJson(res, 204, {});
      return;
    }

    if (req.method === 'GET' && req.url === '/health') {
      sendJson(res, 200, {
        ok: true,
        app: 'J.A.R.V.I.S. CLASSIC Desktop Companion',
        platform: os.platform(),
        allowlist: ALLOWLIST_IDS,
        settingsAllowlist: ALLOWLIST_SETTINGS,
      });
      return;
    }

    if (req.method === 'GET' && req.url === '/telemetry') {
      sendJson(res, 200, readHostTelemetry());
      return;
    }

    if (req.method === 'POST' && req.url === '/command') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
        if (body.length > 16 * 1024) {
          req.destroy();
        }
      });

      req.on('end', () => {
        try {
          const parsed = JSON.parse(body || '{}');
          const action = String(parsed.action || '');
          const target = String(parsed.target || '').toLowerCase();

          if (action === 'open-app') {
            if (!ALLOWLIST_IDS.includes(target)) {
              sendJson(res, 403, { error: `Application "${target}" is not in the security allowlist.` });
              return;
            }
            const cmd = resolveAllowlistedLaunch(target);
            if (!cmd) {
              sendJson(res, 400, { error: `No launcher configured for ${target} on ${os.platform()}.` });
              return;
            }
            execFile(cmd.bin, cmd.args, { shell: false }, (err) => {
              if (err) {
                sendJson(res, 500, { error: `Failed to launch ${target}: ${err.message}` });
                return;
              }
              sendJson(res, 200, { ok: true, message: `Launched ${target} via Desktop Companion.` });
            });
            return;
          }

          if (action === 'close-app') {
            if (!ALLOWLIST_IDS.includes(target)) {
              sendJson(res, 403, { error: `Application "${target}" is not in the security allowlist.` });
              return;
            }
            const cmd = resolveAllowlistedClose(target);
            if (!cmd) {
              sendJson(res, 400, { error: `Close operation is not permitted for ${target}.` });
              return;
            }
            execFile(cmd.bin, cmd.args, { shell: false }, (err) => {
              if (err) {
                sendJson(res, 500, { error: `Could not close ${target}: ${err.message}` });
                return;
              }
              sendJson(res, 200, { ok: true, message: `Closed ${target} via Desktop Companion.` });
            });
            return;
          }

          if (action === 'windows-settings') {
            if (!ALLOWLIST_SETTINGS.includes(target)) {
              sendJson(res, 403, { error: `Settings pane "${target}" is not in the allowlist.` });
              return;
            }
            const cmd = resolveSystemSettingsCommand(target);
            if (!cmd) {
              sendJson(res, 400, { error: 'Unsupported platform settings URI.' });
              return;
            }
            execFile(cmd.bin, cmd.args, { shell: false }, (err) => {
              if (err) {
                sendJson(res, 500, { error: `Failed to open ${target} settings: ${err.message}` });
                return;
              }
              sendJson(res, 200, { ok: true, message: `Opened ${target} system settings.` });
            });
            return;
          }

          if (action === 'minimize-window' || action === 'maximize-window' || action === 'switch-app') {
            if (os.platform() === 'win32') {
              const psScript =
                action === 'minimize-window'
                  ? '$w = New-Object -ComObject Shell.Application; $w.MinimizeAll()'
                  : action === 'maximize-window'
                    ? '$w = New-Object -ComObject WScript.Shell; $w.SendKeys("% x")'
                    : '$w = New-Object -ComObject WScript.Shell; $w.SendKeys("%{TAB}")';
              execFile('powershell.exe', ['-NoProfile', '-Command', psScript], { shell: false }, (err) => {
                if (err) {
                  sendJson(res, 500, { error: `Window control failed: ${err.message}` });
                  return;
                }
                sendJson(res, 200, { ok: true, message: `Executed ${action} via Desktop Companion.` });
              });
              return;
            }
            sendJson(res, 200, {
              ok: true,
              message: `Desktop Companion received ${action}. OS window focus automation is natively active on Windows hosts.`,
            });
            return;
          }

          if (action === 'browser-settings') {
            const cmd = resolveAllowlistedLaunch('chrome');
            if (!cmd) {
              sendJson(res, 400, { error: 'Browser launch unavailable on this platform.' });
              return;
            }
            execFile(cmd.bin, [...cmd.args, 'chrome://settings'], { shell: false }, (err) => {
              if (err) {
                sendJson(res, 500, { error: err.message });
                return;
              }
              sendJson(res, 200, { ok: true, message: 'Opened browser settings via Desktop Companion.' });
            });
            return;
          }

          if (action === 'switch-tab') {
            sendJson(res, 200, {
              ok: true,
              message:
                'Desktop Companion received tab-switch request. Focus your browser window or enable OS accessibility shortcut bridge for active tab cycling.',
            });
            return;
          }

          if (action === 'shutdown') {
            if (parsed.confirmed !== true) {
              sendJson(res, 403, {
                error: 'Shutdown blocked: explicit confirmed=true confirmation is required.',
              });
              return;
            }
            const cmd = resolvePowerShutdownCommand();
            execFile(cmd.bin, cmd.args, { shell: false }, (err) => {
              if (err) {
                sendJson(res, 500, { error: `Shutdown command failed: ${err.message}` });
                return;
              }
              sendJson(res, 200, { ok: true, message: 'Confirmed system shutdown initiated.' });
            });
            return;
          }

          sendJson(res, 400, { error: 'Unsupported companion action.' });
        } catch {
          sendJson(res, 400, { error: 'Invalid JSON request payload.' });
        }
      });
      return;
    }

    sendJson(res, 404, { error: 'Not found' });
  });

  server.listen(port, HOST, () => {
    console.log(`J.A.R.V.I.S. CLASSIC Desktop Companion listening on http://${HOST}:${port}`);
  });
  return server;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('companion-server.mjs')) {
  startCompanionServer();
}
