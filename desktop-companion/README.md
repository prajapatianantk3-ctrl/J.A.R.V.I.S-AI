# J.A.R.V.I.S. Desktop Companion (Anant Media Creative)

Web browsers intentionally sandbox web applications so websites cannot arbitrarily launch or terminate local OS applications or switch external browser tabs.

This optional **Desktop Companion** runs locally on `127.0.0.1:4789` and executes **strictly allowlisted** OS actions when explicitly permitted in JARVIS Settings -> Desktop Companion.

## Security Guarantees

- Binds exclusively to `127.0.0.1:4789` (localhost only).
- Enforces an explicit allowlist: `chrome`, `notepad`, `calculator`, `whatsapp`, `explorer`, `vscode`.
- Uses Node `child_process.execFile` with `shell: false` — never executes arbitrary shell strings.
- Respects granular permission toggles configured in the JARVIS web interface.

## Quick Start

### Node Mode (Zero Electron install required)
```bash
cd desktop-companion
node companion-server.mjs
```

### Electron Desktop Window Mode
```bash
cd desktop-companion
npm install
npm run electron
```
