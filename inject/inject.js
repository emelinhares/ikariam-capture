// inject.js — Ikariam Capture (standalone)
// Intercepta XHR/fetch SINCRONAMENTE antes dos imports.

// ═══ Logger nativo ═══════════════════════════════════════════════════════════
let _log, _warn, _error;
try {
    _log   = console.log.bind(console);
    _warn  = console.warn.bind(console);
    _error = console.error.bind(console);
} catch(_) {
    _log = _warn = _error = () => {};
}
window.__erpLog   = _log;
window.__erpWarn  = _warn;
window.__erpError = _error;

// ═══ INTERCEPTOR XHR/fetch (síncrono — antes de tudo) ════════════════════════
window.__erpInterceptCallback = null;
window.__erpRecCallback       = null;

const _OrigXHR = window.XMLHttpRequest;
window.XMLHttpRequest = function () {
    const xhr   = new _OrigXHR();
    const _open = xhr.open.bind(xhr);
    const _send = xhr.send.bind(xhr);

    xhr.open = function (method, url, ...rest) {
        this.__erpUrl    = url;
        this.__erpMethod = method;
        return _open(method, url, ...rest);
    };

    xhr.send = function (body) {
        const url    = this.__erpUrl;
        const method = this.__erpMethod ?? 'GET';
        this.addEventListener('load', function () {
            window.__erpInterceptCallback?.(url, this.responseText);
            window.__erpRecCallback?.(method, url, body ?? '', this.responseText);
        });
        return _send(body);
    };

    return xhr;
};

const _origFetch = window.fetch;
window.fetch = async function (...args) {
    const method  = args[1]?.method ?? 'GET';
    const reqBody = args[1]?.body ?? '';
    const url     = args[0]?.toString?.() ?? '';
    const response = await _origFetch(...args);
    response.clone().text().then(text => {
        window.__erpInterceptCallback?.(url, text);
        window.__erpRecCallback?.(method, url, reqBody, text);
    }).catch(() => {});
    return response;
};

// ═══ HOOKS de captura expandida (síncronos) ══════════════════════════════════
window.__erpClickCallback = null;
document.addEventListener('click', e => { window.__erpClickCallback?.(e); }, true);

window.__erpConsoleCallback = null;
;(function () {
    const levels = ['log', 'warn', 'error', 'info', 'debug'];
    for (const lvl of levels) {
        const orig = console[lvl]?.bind?.(console) ?? (() => {});
        console[lvl] = function (...args) {
            orig(...args);
            try { window.__erpConsoleCallback?.(lvl, args); } catch (_) {}
        };
    }
})();

window.__erpErrorCallback = null;
window.addEventListener('error', e => { window.__erpErrorCallback?.(e); });
window.addEventListener('unhandledrejection', e => { window.__erpErrorCallback?.(e); });

// ═══ Guarda de re-inicialização ═══════════════════════════════════════════════
if (window.__IKACAP_INIT__) { throw new Error('[CAP] Already initialized'); }
window.__IKACAP_INIT__ = true;

// ═══ Imports ES modules (após interceptor) ════════════════════════════════════
import { Events }        from '../modules/Events.js';
import { Storage }       from '../modules/Storage.js';
import { Audit }         from '../modules/Audit.js';
import { DataCollector } from '../modules/DataCollector.js';
import { initRecPanel }  from '../ui/rec-panel.js';

async function boot() {
    const storage = new Storage();
    await storage.init();

    const audit = new Audit({ storage, events: Events });
    await audit.init();

    const dc = new DataCollector({ events: Events, audit });
    dc.init();
    dc.setRecMode(true);
    dc.initFullCapture();

    await initRecPanel({ events: Events, dc });

    window.__IKACAP = { Events, storage, audit, dc };
    _log('[CAP] Ikariam Capture ativo. window.__IKACAP disponível.');
}

boot().catch(err => {
    window.__IKACAP_BOOT_ERROR = { message: err.message, stack: err.stack };
    _error('[CAP] Boot falhou:', err.message, err.stack);
});
