"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadProxyConfig = loadProxyConfig;
exports.saveProxyConfig = saveProxyConfig;
exports.applyProxyAtStartup = applyProxyAtStartup;
exports.applyProxyRuntime = applyProxyRuntime;
exports.autoDetectProxyPort = autoDetectProxyPort;
exports.setSystemEnvProxy = setSystemEnvProxy;
exports.clearSystemEnvProxy = clearSystemEnvProxy;
exports.handleSetProxyMode = handleSetProxyMode;
exports.handleSetProxyPort = handleSetProxyPort;
exports.handleAutoDetectProxy = handleAutoDetectProxy;
exports.handlePromptCustomPort = handlePromptCustomPort;
exports.buildProxyMenuTemplate = buildProxyMenuTemplate;

const electron_1 = require("electron");
const fs = __importDefault(require("fs"));
const path = __importDefault(require("path"));
const net = __importDefault(require("net"));
const child_process = __importDefault(require("child_process"));

const CANDIDATE_PORTS = [10808, 12334, 7890, 10809, 2334, 7897, 2080, 2081, 1080, 8080];

function getConfigPath() {
    const candidates = [
        path.default.join(process.resourcesPath || '', 'proxy-config.json'),
        path.default.join(__dirname, '..', 'proxy-config.json'),
        path.default.join(__dirname, '..', '..', 'proxy-config.json'),
        path.default.join(process.env.LOCALAPPDATA || '', 'Programs', 'antigravity', 'resources', 'proxy-config.json')
    ];
    for (const p of candidates) {
        if (p && fs.default.existsSync(p)) return p;
    }
    // Default target for write
    return path.default.join(process.resourcesPath || path.default.join(process.env.LOCALAPPDATA || '', 'Programs', 'antigravity', 'resources'), 'proxy-config.json');
}

function loadProxyConfig() {
    const defaults = {
        enabled: true,
        mode: 'app_only', // 'app_only' | 'full_dev' | 'disabled'
        port: 10808,
        host: '127.0.0.1',
        language: 'fa', // 'fa' | 'en' | 'ar'
        mirrorLayout: true,
        autoRtl: true,
        fontFamily: 'Cairo'
    };
    try {
        const p = getConfigPath();
        if (fs.default.existsSync(p)) {
            const raw = fs.default.readFileSync(p, 'utf8');
            const parsed = JSON.parse(raw);
            return { ...defaults, ...parsed };
        }
    } catch (e) {
        console.error('Failed to load proxy-config.json:', e);
    }
    return defaults;
}

function saveProxyConfig(config) {
    try {
        const p = getConfigPath();
        const dir = path.default.dirname(p);
        if (!fs.default.existsSync(dir)) {
            fs.default.mkdirSync(dir, { recursive: true });
        }
        fs.default.writeFileSync(p, JSON.stringify(config, null, 2), 'utf8');
        return true;
    } catch (e) {
        console.error('Failed to save proxy-config.json:', e);
        return false;
    }
}

/**
 * Applies proxy settings dynamically to the running Electron session and process.env
 */
async function applyProxyRuntime(config) {
    const cfg = config || loadProxyConfig();
    const isEnabled = cfg.enabled && cfg.mode !== 'disabled';

    if (!isEnabled) {
        delete process.env.HTTP_PROXY;
        delete process.env.HTTPS_PROXY;
        delete process.env.ALL_PROXY;
        delete process.env.http_proxy;
        delete process.env.https_proxy;
        delete process.env.all_proxy;
        delete process.env.NO_PROXY;
        delete process.env.no_proxy;
        clearSystemEnvProxy();

        try {
            if (electron_1.session && electron_1.session.defaultSession) {
                await electron_1.session.defaultSession.setProxy({ mode: 'direct' });
            }
        } catch (e) {
            console.error('Failed to set direct session proxy:', e);
        }
        return;
    }

    const host = cfg.host || '127.0.0.1';
    const port = Number(cfg.port) || 10808;
    const bypassList = '<-loopback>;127.0.0.1;localhost;[::1]';
    const isSocks = (port === 10808 || port === 2080 || port === 1080);
    const proxyUrl = isSocks ? `socks5://${host}:${port}` : `http://${host}:${port}`;

    let proxyRuleString;
    if (isSocks) {
        proxyRuleString = `socks5://${host}:${port}`;
    } else {
        proxyRuleString = `http://${host}:${port};https://${host}:${port}`;
    }

    process.env.HTTP_PROXY = `http://${host}:${port}`;
    process.env.HTTPS_PROXY = `http://${host}:${port}`;
    process.env.ALL_PROXY = proxyUrl;
    process.env.http_proxy = `http://${host}:${port}`;
    process.env.https_proxy = `http://${host}:${port}`;
    process.env.all_proxy = proxyUrl;
    process.env.NO_PROXY = 'localhost,127.0.0.1,::1';
    process.env.no_proxy = 'localhost,127.0.0.1,::1';

    if (cfg.mode === 'full_dev') {
        setSystemEnvProxy(proxyUrl);
    } else {
        clearSystemEnvProxy();
    }

    try {
        if (electron_1.session && electron_1.session.defaultSession) {
            await electron_1.session.defaultSession.setProxy({
                proxyRules: proxyRuleString,
                proxyBypassRules: bypassList
            });
        }
    } catch (e) {
        console.error('Failed to set session proxy:', e);
    }
}

/**
 * Executes early at Electron startup (before app.whenReady)
 */
function applyProxyAtStartup() {
    const config = loadProxyConfig();
    const isEnabled = config.enabled && config.mode !== 'disabled';

    if (isEnabled) {
        const host = config.host || '127.0.0.1';
        const port = Number(config.port) || 10808;
        const bypassList = '<-loopback>;127.0.0.1;localhost;[::1]';

        const isSocks = (port === 10808 || port === 2080 || port === 1080);
        const proxyRule = isSocks ? `socks5://${host}:${port}` : `http://${host}:${port}`;

        electron_1.app.commandLine.appendSwitch('proxy-server', proxyRule);
        electron_1.app.commandLine.appendSwitch('proxy-bypass-list', bypassList);

        process.env.HTTP_PROXY = `http://${host}:${port}`;
        process.env.HTTPS_PROXY = `http://${host}:${port}`;
        process.env.ALL_PROXY = proxyRule;
        process.env.http_proxy = `http://${host}:${port}`;
        process.env.https_proxy = `http://${host}:${port}`;
        process.env.all_proxy = proxyRule;
        process.env.NO_PROXY = 'localhost,127.0.0.1,::1';
        process.env.no_proxy = 'localhost,127.0.0.1,::1';
    } else {
        delete process.env.HTTP_PROXY;
        delete process.env.HTTPS_PROXY;
        delete process.env.ALL_PROXY;
        delete process.env.http_proxy;
        delete process.env.https_proxy;
        delete process.env.all_proxy;
        delete process.env.NO_PROXY;
        delete process.env.no_proxy;
        clearSystemEnvProxy();
        electron_1.app.commandLine.appendSwitch('no-proxy-server');
    }

    electron_1.app.whenReady().then(() => {
        applyProxyRuntime(config);
    });
}

function checkPort(port) {
    return new Promise((resolve) => {
        const socket = new net.default.Socket();
        socket.setTimeout(400);
        socket.on('connect', () => {
            socket.destroy();
            resolve(port);
        });
        socket.on('timeout', () => {
            socket.destroy();
            resolve(null);
        });
        socket.on('error', () => {
            socket.destroy();
            resolve(null);
        });
        socket.connect(port, '127.0.0.1');
    });
}

async function autoDetectProxyPort() {
    try {
        const results = await Promise.all(CANDIDATE_PORTS.map(checkPort));
        const active = results.filter(Boolean);
        return active.length > 0 ? active[0] : null;
    } catch (e) {
        return null;
    }
}

function setSystemEnvProxy(proxyUrl) {
    if (process.platform !== 'win32') return;
    try {
        child_process.default.execSync(`reg add "HKCU\\Environment" /v HTTP_PROXY /t REG_SZ /d "${proxyUrl}" /f`, { windowsHide: true });
        child_process.default.execSync(`reg add "HKCU\\Environment" /v HTTPS_PROXY /t REG_SZ /d "${proxyUrl}" /f`, { windowsHide: true });
    } catch (e) {
        console.error('Failed to set Windows user proxy env:', e);
    }
}

function clearSystemEnvProxy() {
    if (process.platform !== 'win32') return;
    try {
        child_process.default.execSync(`reg delete "HKCU\\Environment" /v HTTP_PROXY /f`, { windowsHide: true, stdio: 'ignore' });
    } catch (e) {}
    try {
        child_process.default.execSync(`reg delete "HKCU\\Environment" /v HTTPS_PROXY /f`, { windowsHide: true, stdio: 'ignore' });
    } catch (e) {}
}

async function promptRelaunch(title, message) {
    const res = await electron_1.dialog.showMessageBox({
        type: 'question',
        buttons: ['راه‌اندازی مجدد اکنون (Relaunch Now)', 'بعداً (Later)'],
        defaultId: 0,
        cancelId: 1,
        title: title || 'Antigravity Proxy Settings',
        message: message + '\n\nبرای اعمال کامل تنظیمات، برنامه باید مجدداً باز شود.'
    });
    if (res.response === 0) {
        electron_1.app.relaunch();
        electron_1.app.quit();
    }
}

async function handleSetProxyMode(newMode, port) {
    const config = loadProxyConfig();
    config.mode = newMode;
    config.port = port || config.port || 10808;
    config.enabled = (newMode !== 'disabled');
    saveProxyConfig(config);

    const proxyUrl = `http://${config.host || '127.0.0.1'}:${config.port}`;
    if (newMode === 'full_dev') {
        setSystemEnvProxy(proxyUrl);
    } else {
        clearSystemEnvProxy();
    }

    const modeLabels = {
        app_only: 'فقط آنتی‌گرویتی (Isolated / App Only)',
        full_dev: 'آنتی‌گرویتی + ابزارهای خط فرمان و سیستم (Full Dev)',
        disabled: 'اتصال مستقیم (پروکسی غیرفعال)'
    };

    await promptRelaunch(
        'تغییر وضعیت پروکسی',
        `حالت پروکسی به «${modeLabels[newMode]}» تغییر یافت.`
    );
}

async function handleSetProxyPort(newPort) {
    const config = loadProxyConfig();
    config.port = Number(newPort);
    saveProxyConfig(config);

    if (config.mode === 'full_dev') {
        const proxyUrl = `http://${config.host || '127.0.0.1'}:${config.port}`;
        setSystemEnvProxy(proxyUrl);
    }

    await promptRelaunch(
        'تغییر پورت پروکسی',
        `پورت پروکسی به ${newPort} تغییر یافت.`
    );
}

async function handleAutoDetectProxy() {
    const detected = await autoDetectProxyPort();
    if (detected) {
        await handleSetProxyPort(detected);
    } else {
        await electron_1.dialog.showMessageBox({
            type: 'warning',
            buttons: ['باشه (OK)'],
            title: 'شناسایی خودکار پروکسی',
            message: 'هیچ پروکسی فعالی روی پورت‌های متداول (10808, 10809, 7890, 2080 و...) شناسایی نشد.\nلطفاً مطمئن شوید فیلترشکن شما (v2rayN، Clash یا Hiddify) روشن است.'
        });
    }
}

async function handlePromptCustomPort(currentPort) {
    const res = await electron_1.dialog.showMessageBox({
        type: 'question',
        buttons: ['10808 (v2rayN)', '12334 (Hiddify)', '7890 (Clash)', '10809 (v2ray Alt)', 'انصراف (Cancel)'],
        title: 'انتخاب سریع پورت پروکسی',
        message: `پورت فعال فعلی: ${currentPort}\nیک پورت را انتخاب کنید یا در صورت تمایل در فایل proxy-config.json پورت دستی وارد کنید:`
    });
    const portMap = [10808, 12334, 7890, 10809];
    if (res.response >= 0 && res.response < portMap.length) {
        await handleSetProxyPort(portMap[res.response]);
    }
}

function buildProxyMenuTemplate(currentConfig) {
    const cfg = currentConfig || loadProxyConfig();
    const isEnabled = cfg.enabled && cfg.mode !== 'disabled';
    const activePort = cfg.port || 10808;
    const mode = cfg.mode || 'app_only';

    const statusLabel = isEnabled
        ? `● وضعیت: فعال (${mode === 'full_dev' ? 'سراسری + خط فرمان' : 'اختصاصی آنتی‌گرویتی'} : ${activePort})`
        : `○ وضعیت: غیرفعال (اتصال مستقیم)`;

    return {
        label: 'Proxy 🌐',
        submenu: [
            {
                label: statusLabel,
                enabled: false,
            },
            { type: 'separator' },
            {
                label: 'حالت پروکسی / Proxy Mode:',
                enabled: false,
            },
            {
                label: `  ${isEnabled && mode === 'app_only' ? '✓ ' : ''}فقط آنتی‌گرویتی (Isolated / App Only)`,
                type: 'normal',
                click: () => handleSetProxyMode('app_only', activePort),
            },
            {
                label: `  ${isEnabled && mode === 'full_dev' ? '✓ ' : ''}آنتی‌گرویتی + ابزارهای خط فرمان (Git, Python, CLI)`,
                type: 'normal',
                click: () => handleSetProxyMode('full_dev', activePort),
            },
            {
                label: `  ${!isEnabled || mode === 'disabled' ? '✓ ' : ''}غیرفعال / اتصال مستقیم (Direct Connection)`,
                type: 'normal',
                click: () => handleSetProxyMode('disabled', activePort),
            },
            { type: 'separator' },
            {
                label: 'انتخاب پورت / Proxy Port:',
                enabled: false,
            },
            {
                label: `  پورت 10808 (v2rayN / Xray)${activePort === 10808 ? ' ✓' : ''}`,
                type: 'normal',
                click: () => handleSetProxyPort(10808),
            },
            {
                label: `  پورت 10809 (v2rayN Alt)${activePort === 10809 ? ' ✓' : ''}`,
                type: 'normal',
                click: () => handleSetProxyPort(10809),
            },
            {
                label: `  پورت 7890 (Clash / Verge)${activePort === 7890 ? ' ✓' : ''}`,
                type: 'normal',
                click: () => handleSetProxyPort(7890),
            },
            {
                label: `  پورت 12334 (Hiddify / Sing-box)${activePort === 12334 ? ' ✓' : ''}`,
                type: 'normal',
                click: () => handleSetProxyPort(12334),
            },
            {
                label: '  تنظیم پورت دلخواه... (Custom Port)',
                type: 'normal',
                click: () => handlePromptCustomPort(activePort),
            },
            { type: 'separator' },
            {
                label: '🔍 شناسایی خودکار پورت فعال (Auto-Detect)',
                click: () => handleAutoDetectProxy(),
            },
            {
                label: '🔄 راه‌اندازی مجدد برای اعمال (Restart App)',
                click: () => {
                    electron_1.app.relaunch();
                    electron_1.app.quit();
                },
            },
        ],
    };
}
