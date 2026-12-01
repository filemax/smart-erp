/* Smart ERP v8: Offline-First Firebase Realtime Database Sync (REST API, zero external SDK dependency) */
(function() {
    'use strict';

    const CFG_KEY = 'erp_fb_config_v1';
    const META_KEY = 'erp_fb_meta_v1';

    // Explicit list of business data keys to sync (never syncs passwords or login credentials)
    const SYNC_KEYS = [
        'watalappan_shop_directory',
        'watalappan_products_map',
        'watalappan_sales',
        'watalappan_expenses',
        'watalappan_stock_history',
        'watalappan_credit_payments',
        'watalappan_return_damage',
        'watalappan_orders',
        'watalappan_vehicle_loads',
        'watalappan_raw_materials',
        'watalappan_supplier_bills',
        'watalappan_supplier_payments',
        'erp_last_inv_seq',
        'erp4_dues',
        'erp4_costs',
        'erp4_threshold'
    ];

    const SYNC_KEY_SET = new Set(SYNC_KEYS);
    let pushTimer = null;
    let isPulling = false;
    let isPushing = false;

    function getConfig() {
        try {
            const raw = JSON.parse(localStorage.getItem(CFG_KEY));
            if (!raw || typeof raw !== 'object') return null;
            return {
                dbUrl: String(raw.dbUrl || '').trim().replace(/\/+$/, ''),
                nodePath: sanitizeNodePath(raw.nodePath || 'smart_erp_data'),
                authToken: String(raw.authToken || '').trim(),
                autoPush: raw.autoPush !== false,
                autoPull: raw.autoPull !== false
            };
        } catch (_) {
            return null;
        }
    }

    function getMeta() {
        try {
            return JSON.parse(localStorage.getItem(META_KEY)) || {};
        } catch (_) {
            return {};
        }
    }

    function setMeta(patch) {
        const next = Object.assign(getMeta(), patch);
        try {
            origSetItem.call(localStorage, META_KEY, JSON.stringify(next));
        } catch (_) {}
        return next;
    }

    function sanitizeNodePath(path) {
        const clean = String(path || 'smart_erp_data').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
        return clean || 'smart_erp_data';
    }

    function buildEndpoint(cfg, suffix = '') {
        if (!cfg || !cfg.dbUrl) return '';
        let base = cfg.dbUrl.replace(/\/+$/, '');
        if (!/^https:\/\//i.test(base)) return '';
        let url = `${base}/${cfg.nodePath}${suffix}.json`;
        if (cfg.authToken) {
            url += `?auth=${encodeURIComponent(cfg.authToken)}`;
        }
        return url;
    }

    function setStatusUI(text, color = 'var(--primary-color)', headerIcon = '☁️') {
        const st = document.getElementById('fb-sync-status');
        if (st) {
            st.textContent = text;
            st.style.color = color;
        }
        const dot = document.getElementById('fb-header-dot');
        const cfg = getConfig();
        if (dot) {
            if (cfg && cfg.dbUrl) {
                dot.classList.remove('hidden');
                dot.textContent = headerIcon;
                dot.title = text;
            } else {
                dot.classList.add('hidden');
            }
        }
    }

    function loadFormFromConfig() {
        const cfg = getConfig();
        const urlEl = document.getElementById('fb-db-url');
        const nodeEl = document.getElementById('fb-node-path');
        const tokEl = document.getElementById('fb-auth-token');
        const apEl = document.getElementById('fb-auto-push');
        const alEl = document.getElementById('fb-auto-pull');
        if (!urlEl) return;

        if (cfg) {
            urlEl.value = cfg.dbUrl || '';
            if (nodeEl) nodeEl.value = cfg.nodePath || 'smart_erp_data';
            if (tokEl) tokEl.value = cfg.authToken || '';
            if (apEl) apEl.checked = cfg.autoPush;
            if (alEl) alEl.checked = cfg.autoPull;
            refreshIdleStatus();
        } else {
            urlEl.value = '';
            if (nodeEl) nodeEl.value = 'smart_erp_data';
            if (tokEl) tokEl.value = '';
            if (apEl) apEl.checked = true;
            if (alEl) alEl.checked = true;
            setStatusUI('☁️ Firebase තවම සම්බන්ධ කර නැත (Offline Mode).', 'var(--muted-color)', '☁️');
        }
    }

    function refreshIdleStatus() {
        const cfg = getConfig();
        if (!cfg || !cfg.dbUrl) {
            setStatusUI('☁️ Firebase තවම සම්බන්ධ කර නැත (Offline Mode).', 'var(--muted-color)', '☁️');
            return;
        }
        const meta = getMeta();
        if (!navigator.onLine) {
            setStatusUI('📴 Offline — Internet ආ විගස ස්වයංක්‍රීයව Sync වේ.', '#ef6c00', '📴');
            return;
        }
        if (meta.pendingPush) {
            setStatusUI('⏳ Sync වීමට දත්ත ඇත (Pending Push)...', '#ef6c00', '⏳');
            return;
        }
        if (meta.lastPushAt) {
            const dt = new Date(meta.lastPushAt).toLocaleString();
            setStatusUI(`✅ Firebase Sync සක්‍රීයයි • අවසන් Sync: ${dt}`, '#17845f', '☁️');
        } else {
            setStatusUI('✅ Firebase සැකසුම් සුරැකී ඇත • පළමු Push එක සිදු කරන්න.', '#0288d1', '☁️');
        }
    }

    function collectPayload() {
        const records = {};
        SYNC_KEYS.forEach(k => {
            const val = localStorage.getItem(k);
            if (val !== null) {
                try {
                    records[k] = JSON.parse(val);
                } catch (_) {
                    records[k] = val;
                }
            }
        });
        return {
            schemaVersion: 8,
            updatedAt: new Date().toISOString(),
            records
        };
    }

    function applyCloudPayload(payload) {
        if (!payload || typeof payload !== 'object' || !payload.records || typeof payload.records !== 'object') {
            return false;
        }
        isPulling = true;
        try {
            SYNC_KEYS.forEach(k => {
                if (Object.prototype.hasOwnProperty.call(payload.records, k)) {
                    const val = payload.records[k];
                    const serialized = (typeof val === 'string') ? val : JSON.stringify(val);
                    origSetItem.call(localStorage, k, serialized);
                }
            });
            setMeta({
                lastPullAt: new Date().toISOString(),
                lastCloudUpdatedAt: payload.updatedAt || new Date().toISOString(),
                pendingPush: false
            });
            return true;
        } finally {
            isPulling = false;
        }
    }

    async function saveConfig() {
        const dbUrl = (document.getElementById('fb-db-url')?.value || '').trim().replace(/\/+$/, '');
        const nodePath = sanitizeNodePath(document.getElementById('fb-node-path')?.value || 'smart_erp_data');
        const authToken = (document.getElementById('fb-auth-token')?.value || '').trim();
        const autoPush = Boolean(document.getElementById('fb-auto-push')?.checked);
        const autoPull = Boolean(document.getElementById('fb-auto-pull')?.checked);

        if (!dbUrl || !/^https:\/\/[a-zA-Z0-9.-]+/i.test(dbUrl)) {
            alert('⚠️ වලංගු Firebase Database URL එකක් ඇතුළත් කරන්න (උදා: https://your-project-default-rtdb.asia-southeast1.firebasedatabase.app).');
            return;
        }

        const cfg = { dbUrl, nodePath, authToken, autoPush, autoPull };
        origSetItem.call(localStorage, CFG_KEY, JSON.stringify(cfg));
        if (document.getElementById('fb-node-path')) document.getElementById('fb-node-path').value = nodePath;
        refreshIdleStatus();
        alert('✅ Firebase සැකසුම් සුරැකුණා! දැන් "පරීක්ෂා කරන්න (Test)" හෝ "දැන් Sync කරන්න (Push)" ඔබන්න.');
    }

    async function testConnection() {
        const cfg = getConfig();
        if (!cfg || !cfg.dbUrl) {
            alert('කරුණාකර පළමුව Firebase Database URL එක ඇතුළත් කර සුරකින්න.');
            return;
        }
        if (!navigator.onLine) {
            alert('📴 දැනට Internet සම්බන්ධතාවක් නොමැත.');
            return;
        }
        const url = buildEndpoint(cfg, '/updatedAt');
        setStatusUI('🔄 Firebase සම්බන්ධතාව පරීක්ෂා කරමින්...', '#0288d1', '⏳');
        try {
            const res = await fetch(url, { method: 'GET' });
            if (!res.ok) {
                throw new Error(`HTTP ${res.status} (${res.statusText || 'Access Denied'})`);
            }
            const data = await res.json();
            const info = data ? `අවසන් Cloud දත්ත: ${new Date(data).toLocaleString()}` : 'Database හිස්ව පවතී (Push කිරීමට සූදානම්)';
            setStatusUI(`✅ Firebase සම්බන්ධතාව සාර්ථකයි! (${info})`, '#17845f', '☁️');
            alert(`✅ Firebase සම්බන්ධතාව සාර්ථකයි!\n\n${info}`);
        } catch (err) {
            setStatusUI(`❌ සම්බන්ධතාව අසාර්ථකයි: ${err.message}`, '#c62828', '⚠️');
            alert(`❌ Firebase සම්බන්ධතාව අසාර්ථකයි!\n\nදෝෂය: ${err.message}\n\nකරුණාකර Database URL එක සහ Firebase Rules පරීක්ෂා කරන්න.`);
        }
    }

    async function pushNow(manual = false) {
        const cfg = getConfig();
        if (!cfg || !cfg.dbUrl) {
            if (manual) alert('කරුණාකර පළමුව Firebase Database URL එක සුරකින්න.');
            return false;
        }
        if (!navigator.onLine) {
            setMeta({ pendingPush: true });
            refreshIdleStatus();
            if (manual) alert('📴 දැනට Internet නොමැත. Internet ආ විගස ස්වයංක්‍රීයව Sync වේ.');
            return false;
        }
        if (isPushing) return false;
        isPushing = true;
        setStatusUI('☁️ Firebase වෙත දත්ත යවමින් (Syncing)...', '#0288d1', '⏳');

        try {
            const payload = collectPayload();
            const url = buildEndpoint(cfg);
            const res = await fetch(url, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            if (!res.ok) {
                throw new Error(`HTTP ${res.status}`);
            }
            setMeta({
                lastPushAt: payload.updatedAt,
                lastCloudUpdatedAt: payload.updatedAt,
                pendingPush: false
            });
            origSetItem.call(localStorage, 'erp4_lastBackup', payload.updatedAt);
            if (typeof updateNotificationsBell === 'function') updateNotificationsBell();
            refreshIdleStatus();
            if (manual) alert('✅ ඔබගේ සියලුම ERP දත්ත සාර්ථකව Firebase වෙත Sync විය!');
            return true;
        } catch (err) {
            setMeta({ pendingPush: true });
            setStatusUI(`⚠️ Sync දෝෂයකි: ${err.message}`, '#c62828', '⚠️');
            if (manual) alert(`❌ Firebase Push අසාර්ථකයි: ${err.message}\n\nFirebase Realtime Database Rules පරීක්ෂා කරන්න.`);
            return false;
        } finally {
            isPushing = false;
        }
    }

    async function pullNow(manual = false) {
        const cfg = getConfig();
        if (!cfg || !cfg.dbUrl) {
            if (manual) alert('කරුණාකර පළමුව Firebase Database URL එක සුරකින්න.');
            return false;
        }
        if (!navigator.onLine) {
            if (manual) alert('📴 දැනට Internet සම්බන්ධතාවක් නොමැත.');
            return false;
        }
        setStatusUI('⬇️ Firebase වෙතින් දත්ත ලබා ගනිමින්...', '#0288d1', '⏳');
        try {
            const url = buildEndpoint(cfg);
            const res = await fetch(url, { method: 'GET' });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const payload = await res.json();
            if (!payload || !payload.records) {
                refreshIdleStatus();
                if (manual) alert('ℹ️ Firebase හි දැනට සුරැකි දත්ත කිසිවක් නොමැත.');
                return false;
            }
            const cloudTime = payload.updatedAt ? new Date(payload.updatedAt).toLocaleString() : '-';
            const salesCount = Array.isArray(payload.records.watalappan_sales) ? payload.records.watalappan_sales.length : 0;
            const stockCount = Array.isArray(payload.records.watalappan_stock_history) ? payload.records.watalappan_stock_history.length : 0;
            const ok = confirm(`☁️ Firebase Cloud දත්ත ලබා ගන්නද?\n\nඅවසන් යාවත්කාලීනය: ${cloudTime}\nවිකුණුම් (Sales): ${salesCount}\nතොග (Stock): ${stockCount}\n\nමෙය දැනට මෙම දුරකථනයේ ඇති දත්ත වෙනුවට ආදේශ වේ.`);
            if (!ok) {
                refreshIdleStatus();
                return false;
            }
            applyCloudPayload(payload);
            alert('✅ Firebase වෙතින් දත්ත සාර්ථකව ලබා ගත්තා! ERP එක Reload වෙනවා.');
            location.reload();
            return true;
        } catch (err) {
            setStatusUI(`❌ Cloud දත්ත ලබා ගැනීම අසාර්ථකයි: ${err.message}`, '#c62828', '⚠️');
            if (manual) alert(`❌ Firebase Pull අසාර්ථකයි: ${err.message}`);
            return false;
        }
    }

    function clearConfig() {
        if (!confirm('Firebase සැකසුම් ඉවත් කර Offline Mode වෙත මාරු වෙන්නද? (ඔබගේ දේශීය ERP දත්ත මැකෙන්නේ නැත.)')) return;
        localStorage.removeItem(CFG_KEY);
        localStorage.removeItem(META_KEY);
        loadFormFromConfig();
        alert('✅ Firebase සැකසුම් ඉවත් කළා.');
    }

    function scheduleAutoPush() {
        const cfg = getConfig();
        if (!cfg || !cfg.dbUrl || !cfg.autoPush) return;
        setMeta({ pendingPush: true });
        if (!navigator.onLine) {
            refreshIdleStatus();
            return;
        }
        if (pushTimer) clearTimeout(pushTimer);
        setStatusUI('⏳ වෙනස්කම් Firebase වෙත Sync වීමට සූදානම්...', '#ef6c00', '⏳');
        pushTimer = setTimeout(() => {
            pushTimer = null;
            pushNow(false);
        }, 2500);
    }

    async function checkCloudOnInit() {
        loadFormFromConfig();
        const cfg = getConfig();
        if (!cfg || !cfg.dbUrl || !navigator.onLine) return;

        const meta = getMeta();
        if (meta.pendingPush && cfg.autoPush) {
            await pushNow(false);
            return;
        }

        if (!cfg.autoPull) return;
        try {
            const url = buildEndpoint(cfg, '/updatedAt');
            const res = await fetch(url, { method: 'GET' });
            if (!res.ok) return;
            const cloudUpdatedAt = await res.json();
            if (!cloudUpdatedAt) return;
            const localKnown = meta.lastCloudUpdatedAt || meta.lastPushAt || '';
            if (!localKnown || String(cloudUpdatedAt) > String(localKnown)) {
                const dt = new Date(cloudUpdatedAt).toLocaleString();
                if (confirm(`☁️ Firebase Cloud හි නව දත්ත තිබේ (${dt}).\n\nදැන් එම දත්ත මෙම දුරකථනයට ලබා ගන්නද?`)) {
                    await pullNow(false);
                }
            }
        } catch (_) {}
    }

    // Hook localStorage.setItem to trigger debounced Auto-Sync when business keys change
    const origSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
        const result = origSetItem.call(this, key, value);
        if (this === localStorage && !isPulling && SYNC_KEY_SET.has(key)) {
            scheduleAutoPush();
        }
        return result;
    };

    window.addEventListener('online', () => {
        const cfg = getConfig();
        const meta = getMeta();
        if (cfg && cfg.dbUrl && cfg.autoPush && meta.pendingPush) {
            pushNow(false);
        } else {
            refreshIdleStatus();
        }
    });

    window.addEventListener('offline', () => {
        refreshIdleStatus();
    });

    document.addEventListener('DOMContentLoaded', () => {
        loadFormFromConfig();
    });

    window.FBSync = {
        saveConfig,
        testConnection,
        pushNow,
        pullNow,
        clearConfig,
        onAppInit: checkCloudOnInit
    };
})();
