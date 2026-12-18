const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const targetAsar = process.argv[2];
const repoRoot = process.argv[3] || path.join(__dirname, '..');

if (!targetAsar || !fs.existsSync(targetAsar)) {
    console.error('Target app.asar not found:', targetAsar);
    process.exit(1);
}

const tempDir = path.join(process.env.TEMP || 'C:\\Windows\\Temp', 'antigravity_dynamic_patch_' + Date.now());
if (fs.existsSync(tempDir)) {
    fs.rmSync(tempDir, { recursive: true, force: true });
}
fs.mkdirSync(tempDir, { recursive: true });

try {
    console.log('[1/4] Extracting installed app.asar...');
    execSync(`npx asar extract "${targetAsar}" "${tempDir}"`, { stdio: 'inherit' });

    let version = 'unknown';
    const pkgPath = path.join(tempDir, 'package.json');
    if (fs.existsSync(pkgPath)) {
        try {
            const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
            version = pkg.version || 'unknown';
        } catch (e) {}
    }
    console.log(`[2/4] Patching Antigravity v${version}...`);

    // A. Copy proxyManager.js
    const srcProxyManager = path.join(repoRoot, 'scripts', 'proxyManager.js');
    const dstProxyManager = path.join(tempDir, 'dist', 'proxyManager.js');
    if (fs.existsSync(srcProxyManager)) {
        fs.copyFileSync(srcProxyManager, dstProxyManager);
    }

    // B. Copy fonts
    const srcFonts = path.join(repoRoot, 'fonts');
    const dstFonts = path.join(tempDir, 'fonts');
    if (fs.existsSync(srcFonts)) {
        fs.cpSync(srcFonts, dstFonts, { recursive: true });
    }

    // C. Patch main.js
    const mainPath = path.join(tempDir, 'dist', 'main.js');
    if (fs.existsSync(mainPath)) {
        let mainContent = fs.readFileSync(mainPath, 'utf8');

        // Check if early startup is already injected
        if (!mainContent.includes('applyProxyAtStartup')) {
            const marker = 'Object.defineProperty(exports, "__esModule", { value: true });';
            const injection = 'Object.defineProperty(exports, "__esModule", { value: true });\nconst proxyManager_1 = require("./proxyManager");\n// Apply proxy switches and environment variables early\nproxyManager_1.applyProxyAtStartup();';
            mainContent = mainContent.replace(marker, injection);
        }

        // Check if IPC handlers are already injected
        if (!mainContent.includes('proxy:get-config')) {
            const deepLinkMarker = "electron_1.ipcMain.handle('deep-link:get-stored'";
            const legacyIpcMarker = '(0, ipcHandlers_1.registerIpcHandlers)(storageManager);';
            const ipcCode = `    electron_1.ipcMain.on('get-custom-rtl-css', (event) => {
        try {
            const fs = require('fs');
            const path = require('path');
            const candidates = [
                path.join(process.resourcesPath || '', 'custom-rtl.css'),
                path.join(__dirname, '..', 'custom-rtl.css'),
                path.join(__dirname, '..', '..', 'custom-rtl.css'),
                path.join(process.env.LOCALAPPDATA || '', 'Programs', 'antigravity', 'resources', 'custom-rtl.css')
            ];
            for (const p of candidates) {
                if (fs.existsSync(p)) {
                    event.returnValue = fs.readFileSync(p, 'utf8');
                    return;
                }
            }
        } catch (err) {}
        event.returnValue = '';
    });
    electron_1.ipcMain.handle('save-custom-rtl-css', (_event, cssContent) => {
        try {
            const fs = require('fs');
            const path = require('path');
            const target = path.join(process.resourcesPath || path.join(process.env.LOCALAPPDATA || '', 'Programs', 'antigravity', 'resources'), 'custom-rtl.css');
            fs.writeFileSync(target, cssContent, 'utf8');
            return true;
        } catch (e) {
            console.error('Failed to write custom-rtl.css:', e);
            return false;
        }
    });
    electron_1.ipcMain.on('proxy:get-config-sync', (event) => {
        try {
            event.returnValue = (0, proxyManager_1.loadProxyConfig)();
        } catch (e) {
            event.returnValue = null;
        }
    });
    electron_1.ipcMain.handle('proxy:get-config', () => {
        return (0, proxyManager_1.loadProxyConfig)();
    });
    electron_1.ipcMain.handle('proxy:set-config', async (_event, cfg) => {
        (0, proxyManager_1.saveProxyConfig)(cfg);
        await (0, proxyManager_1.applyProxyRuntime)(cfg);
        return true;
    });
    electron_1.ipcMain.handle('proxy:auto-detect', async () => {
        return await (0, proxyManager_1.autoDetectProxyPort)();
    });
    electron_1.ipcMain.handle('proxy:relaunch', () => {
        electron_1.app.relaunch();
        electron_1.app.exit(0);
    });
    electron_1.ipcMain.handle('get-font-base64', (_event, fontName) => {
        try {
            const fs = require('fs');
            const path = require('path');
            const cleanName = String(fontName).replace(/[^a-zA-Z0-9_-]/g, '');
            const candidates = [
                path.join(__dirname, '..', 'fonts', \`\${cleanName}.ttf\`),
                path.join(process.resourcesPath || '', 'fonts', \`\${cleanName}.ttf\`),
                path.join(process.env.LOCALAPPDATA || '', 'Programs', 'antigravity', 'resources', 'fonts', \`\${cleanName}.ttf\`),
                path.join('${repoRoot.replace(/\\/g, '\\\\')}', 'fonts', \`\${cleanName}.ttf\`)
            ];
            for (const p of candidates) {
                if (fs.existsSync(p)) {
                    return fs.readFileSync(p).toString('base64');
                }
            }
        } catch (e) {
            console.error('get-font-base64 error:', e);
        }
        return null;
    });
`;
            if (mainContent.includes(deepLinkMarker)) {
                mainContent = mainContent.replace(deepLinkMarker, ipcCode + '    ' + deepLinkMarker);
            } else if (mainContent.includes(legacyIpcMarker)) {
                mainContent = mainContent.replace(legacyIpcMarker, legacyIpcMarker + '\n' + ipcCode);
            } else {
                throw new Error('Could not find IPC registration anchor in main.js');
            }
        }
        fs.writeFileSync(mainPath, mainContent, 'utf8');
    }

    // D. Patch preload.js
    const preloadPath = path.join(tempDir, 'dist', 'preload.js');
    const rtlBlockPath = path.join(repoRoot, 'scripts', 'rtl-patch-block.js');
    if (fs.existsSync(preloadPath) && fs.existsSync(rtlBlockPath)) {
        let preloadContent = fs.readFileSync(preloadPath, 'utf8');
        if (!preloadContent.includes('initAntigravityRtlPatch')) {
            const rtlBlock = fs.readFileSync(rtlBlockPath, 'utf8');
            preloadContent += '\n\n' + rtlBlock;
            fs.writeFileSync(preloadPath, preloadContent, 'utf8');
        }
    }

    console.log('[3/4] Repacking app.asar with native unpack support...');
    execSync(`npx asar pack "${tempDir}" "${targetAsar}" --unpack "{icon.ico,**/node_modules/chrome-devtools-mcp/**}"`, { stdio: 'inherit' });

    console.log('[4/4] Dynamic patch applied cleanly!');
    process.exit(0);
} catch (err) {
    console.error('[ERROR] Dynamic patching failed:', err.message);
    process.exit(1);
} finally {
    try {
        fs.rmSync(tempDir, { recursive: true, force: true });
    } catch (e) {}
}
