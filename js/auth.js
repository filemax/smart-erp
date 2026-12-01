const AUTH_CREDENTIAL_KEY = 'erp_auth_credentials_v2';
const AUTH_ITERATIONS = 120000;
const AUTH_HASH_BITS = 256;

function bytesToBase64(bytes) {
    let binary = '';
    bytes.forEach(b => binary += String.fromCharCode(b));
    return btoa(binary);
}

function base64ToBytes(value) {
    const binary = atob(value);
    return Uint8Array.from(binary, c => c.charCodeAt(0));
}

function secureEqualBase64(a, b) {
    try {
        const aBytes = base64ToBytes(a);
        const bBytes = base64ToBytes(b);
        if (aBytes.length !== bBytes.length) return false;
        let diff = 0;
        for (let i = 0; i < aBytes.length; i++) diff |= aBytes[i] ^ bBytes[i];
        return diff === 0;
    } catch (_) {
        return false;
    }
}

async function derivePasswordHash(password, saltBase64, iterations = AUTH_ITERATIONS) {
    if (!window.crypto || !window.crypto.subtle) {
        throw new Error('Secure password hashing is not supported by this browser.');
    }

    const encoder = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
        'raw',
        encoder.encode(password),
        { name: 'PBKDF2' },
        false,
        ['deriveBits']
    );

    const bits = await crypto.subtle.deriveBits(
        {
            name: 'PBKDF2',
            salt: base64ToBytes(saltBase64),
            iterations,
            hash: 'SHA-256'
        },
        keyMaterial,
        AUTH_HASH_BITS
    );

    return bytesToBase64(new Uint8Array(bits));
}

function readStoredCredential() {
    try {
        const value = JSON.parse(localStorage.getItem(AUTH_CREDENTIAL_KEY));
        if (!value || typeof value !== 'object') return null;
        if (!value.username || !value.salt || !value.hash || !value.iterations) return null;
        return value;
    } catch (_) {
        return null;
    }
}

async function createCredential(username, password, mustChange = false) {
    const saltBytes = new Uint8Array(16);
    crypto.getRandomValues(saltBytes);
    const salt = bytesToBase64(saltBytes);
    const hash = await derivePasswordHash(password, salt, AUTH_ITERATIONS);
    return {
        version: 2,
        username: username.trim(),
        salt,
        hash,
        iterations: AUTH_ITERATIONS,
        mustChange: !!mustChange,
        updatedAt: new Date().toISOString()
    };
}

async function verifyCredentials(username, password) {
    const cleanUser = username.trim();
    if (!cleanUser || !password) return { ok: false };

    const stored = readStoredCredential();
    if (!stored) return { ok: false };
    if (stored.username.toLowerCase() !== cleanUser.toLowerCase()) return { ok: false };
    const hash = await derivePasswordHash(password, stored.salt, stored.iterations);
    return { ok: secureEqualBase64(hash, stored.hash), credential: stored };

}

document.addEventListener("DOMContentLoaded", () => {
    const loginContainer = document.getElementById('login-container');
    const appContainer = document.getElementById('app-container');
    const loginForm = document.getElementById('login-form');
    const usernameInput = document.getElementById('username');
    const passwordInput = document.getElementById('password');
    const rememberMe = document.getElementById('remember-me');
    const loginError = document.getElementById('login-error');

    const recoveryPanel = document.getElementById('recovery-panel');
    const recoveryStatus = document.getElementById('recovery-status');
    document.getElementById('forgot-password-link').addEventListener('click', (e) => {
        e.preventDefault();
        recoveryPanel.classList.toggle('hidden');
    });
    document.getElementById('recovery-backup').addEventListener('click', () => {
        try {
            const snapshot = { exportedAt: new Date().toISOString(), source: 'Smart ERP local recovery', localStorage: {} };
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                // Do not export password hashes or remembered usernames.
                if (key === AUTH_CREDENTIAL_KEY || key === 'erp_remember_user') continue;
                snapshot.localStorage[key] = localStorage.getItem(key);
            }
            const blob = new Blob([JSON.stringify(snapshot, null, 2)], {type:'application/json'});
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url; a.download = 'smart-erp-local-backup-' + new Date().toISOString().slice(0,10) + '.json';
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            recoveryStatus.textContent = 'Backup download ආරම්භ වුණා. Downloads folder එක පරීක්ෂා කරන්න.';
        } catch (err) { recoveryStatus.textContent = 'Backup අසාර්ථකයි. Reset කිරීමට පෙර Browser permissions පරීක්ෂා කරන්න.'; }
    });
    document.getElementById('recovery-reset').addEventListener('click', () => {
        if (document.getElementById('recovery-confirm').value.trim() !== 'RESET ADMIN') {
            recoveryStatus.textContent = 'RESET ADMIN ලෙස හරියටම ටයිප් කරන්න.';
            return;
        }
        if (!confirm('මෙම Browser එකේ Admin Login credential එක පමණක් ඉවත් කර අලුත් එකක් සාදන්නද? Business data keys වෙනස් නොවේ.')) return;
        try {
            localStorage.removeItem(AUTH_CREDENTIAL_KEY);
            localStorage.removeItem('erp_remember_user');
            usernameInput.value = '';
            passwordInput.value = '';
            document.getElementById('recovery-confirm').value = '';
            loginForm.querySelector('button[type="submit"]').textContent = 'Create Admin Account';
            firstRunNote.textContent = 'New admin: username අවම 3ක්, password අවම 10ක් (අකුරු + ඉලක්කම්).';
            recoveryStatus.textContent = 'Login reset සාර්ථකයි. දැන් ඉහළින් අලුත් Username සහ Password සකස් කරන්න.';
        } catch (err) { recoveryStatus.textContent = 'Reset අසාර්ථකයි: Browser storage access පරීක්ෂා කරන්න.'; }
    });
    const firstRunNote = document.getElementById('first-run-note');
    const firstRun = !readStoredCredential();
    if (firstRun) {
        firstRunNote.textContent = 'First use: choose a username and strong password (minimum 10 characters), then press Create Admin Account.';
        loginForm.querySelector('button[type="submit"]').textContent = 'Create Admin Account';
    }
    // Check remembered user
    if (localStorage.getItem('erp_remember_user')) {
        usernameInput.value = localStorage.getItem('erp_remember_user');
        rememberMe.checked = true;
    }

    loginContainer.classList.remove('hidden');
    appContainer.classList.add('hidden');

    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        loginError.textContent = '';

        try {
            if (!readStoredCredential()) {
                const user = usernameInput.value.trim();
                const pass = passwordInput.value;
                if (user.length < 3 || pass.length < 10 || !/[A-Za-z]/.test(pass) || !/[0-9]/.test(pass)) {
                    loginError.textContent = 'Username අවම අක්ෂර 3ක්; Password අවම අක්ෂර 10ක්, අකුරු සහ ඉලක්කම් සමඟ යොදන්න.';
                    return;
                }
                const credential = await createCredential(user, pass, false);
                localStorage.setItem(AUTH_CREDENTIAL_KEY, JSON.stringify(credential));
            }
            const result = await verifyCredentials(usernameInput.value, passwordInput.value);
            if (!result.ok) {
                loginError.textContent = "❌ වැරදි මුරපදයක් හෝ Username එකක්!";
                passwordInput.value = "";
                return;
            }

            if (rememberMe.checked) {
                localStorage.setItem('erp_remember_user', usernameInput.value.trim());
            } else {
                localStorage.removeItem('erp_remember_user');
            }

            loginContainer.classList.add('hidden');
            appContainer.classList.remove('hidden');
            initApp();

            if (result.credential && result.credential.mustChange) {
                alert('🔐 ආරක්ෂාව සඳහා සැකසුම් > Admin Security වෙත ගොස් default password එක වෙනස් කරන්න.');
            }
        } catch (err) {
            console.error(err);
            loginError.textContent = "❌ ආරක්ෂිත Login සේවාව මෙම browser එකේ ක්‍රියා නොකරයි.";
        }
    });

    document.getElementById('logout-btn').addEventListener('click', () => {
        appContainer.classList.add('hidden');
        loginContainer.classList.remove('hidden');
        passwordInput.value = "";
    });

    const changePasswordForm = document.getElementById('change-password-form');
    if (changePasswordForm) {
        changePasswordForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const currentPassword = document.getElementById('current-admin-password').value;
            const newPassword = document.getElementById('new-admin-password').value;
            const confirmPassword = document.getElementById('confirm-admin-password').value;
            const status = document.getElementById('password-change-status');
            const stored = readStoredCredential();

            if (!stored) {
                status.textContent = '❌ Login credential එක හමු නොවීය. Logout වී නැවත Login වන්න.';
                status.style.color = 'red';
                return;
            }
            if (newPassword.length < 10 || !/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
                status.textContent = '❌ නව මුරපදය අවම වශයෙන් අක්ෂර 10ක්, අකුරු සහ ඉලක්කම් විය යුතුය.';
                status.style.color = 'red';
                return;
            }
            if (newPassword !== confirmPassword) {
                status.textContent = '❌ නව මුරපද දෙක එකිනෙකට ගැළපෙන්නේ නැහැ.';
                status.style.color = 'red';
                return;
            }

            try {
                const currentHash = await derivePasswordHash(currentPassword, stored.salt, stored.iterations);
                if (!secureEqualBase64(currentHash, stored.hash)) {
                    status.textContent = '❌ දැනට භාවිතා කරන මුරපදය වැරදියි.';
                    status.style.color = 'red';
                    return;
                }

                const updated = await createCredential(stored.username, newPassword, false);
                localStorage.setItem(AUTH_CREDENTIAL_KEY, JSON.stringify(updated));
                changePasswordForm.reset();
                status.textContent = '✅ Admin password එක සාර්ථකව වෙනස් කළා.';
                status.style.color = 'green';
            } catch (err) {
                console.error(err);
                status.textContent = '❌ Password එක වෙනස් කිරීමට නොහැකි විය.';
                status.style.color = 'red';
            }
        });
    }

    setInterval(updateClock, 1000);
    updateClock();
});

// Previous versions visually offered Google login but did not implement real OAuth and therefore
// bypassed the password check. Keep the button for layout compatibility, but never bypass auth.
window.socialAuth = function(provider) {
    alert(`🔒 ${provider} Sign-in මෙම offline ERP version එකට configure කරලා නැහැ. Admin Username සහ Password භාවිතා කරන්න.`);
};

function updateClock() {
    const clock = document.getElementById('live-clock');
    if(!clock) return;
    const now = new Date();
    clock.innerHTML = `<span>${now.toLocaleDateString()}</span><span>${now.toLocaleTimeString()}</span>`;
}

window.toggleProfileMenu = function() {
    document.getElementById('profile-menu').classList.toggle('hidden');
};

window.toggleDarkMode = function() {
    document.body.classList.toggle('dark-mode');
};

window.backupData = function() {
    const data = {
        backupVersion: 4,
        offlineTools: { dueDates: JSON.parse(localStorage.getItem("erp4_dues") || "{}"), batchCosts: JSON.parse(localStorage.getItem("erp4_costs") || "{}"), audit: JSON.parse(localStorage.getItem("erp4_audit") || "[]"), threshold: JSON.parse(localStorage.getItem("erp4_threshold") || "10") },
        createdAt: new Date().toISOString(),
        shopDirectory,
        productsMap,
        salesData,
        expenses,
        stockHistory,
        creditPayments,
        returns: JSON.parse(localStorage.getItem('watalappan_return_damage')) || [],
        orders: JSON.parse(localStorage.getItem('watalappan_orders')) || [],
        vehicleLoads: JSON.parse(localStorage.getItem('watalappan_vehicle_loads')) || [],
        rawMaterials: JSON.parse(localStorage.getItem('watalappan_raw_materials')) || [],
        supplierBills: JSON.parse(localStorage.getItem('watalappan_supplier_bills')) || [],
        supplierPayments: JSON.parse(localStorage.getItem('watalappan_supplier_payments')) || []
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `erp_backup_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    localStorage.setItem('erp4_lastBackup', new Date().toISOString());
    if (typeof updateNotificationsBell === 'function') updateNotificationsBell();
    if (window.FBSync && typeof FBSync.onAppInit === 'function') FBSync.onAppInit();
    setTimeout(() => URL.revokeObjectURL(url), 0);
};

function validateBackupData(data) {
    const errors = [];
    if (!data || typeof data !== 'object' || Array.isArray(data)) return ['Backup file format එක වැරදියි.'];
    if (!Array.isArray(data.shopDirectory)) errors.push('shopDirectory');
    if (!data.productsMap || typeof data.productsMap !== 'object' || Array.isArray(data.productsMap)) errors.push('productsMap');
    if (!Array.isArray(data.salesData)) errors.push('salesData');
    if (!Array.isArray(data.expenses)) errors.push('expenses');
    if (!Array.isArray(data.stockHistory)) errors.push('stockHistory');
    if (!Array.isArray(data.creditPayments)) errors.push('creditPayments');
    if (data.returns !== undefined && !Array.isArray(data.returns)) errors.push('returns');
    if (data.orders !== undefined && !Array.isArray(data.orders)) errors.push('orders');
    return errors;
}

window.triggerRestoreData = function() {
    const input = document.getElementById('restore-file-input');
    if (input) input.click();
};

window.restoreDataFromFile = async function(input) {
    const file = input && input.files ? input.files[0] : null;
    if (!file) return;

    try {
        const text = await file.text();
        const data = JSON.parse(text);
        const errors = validateBackupData(data);
        if (errors.length) {
            alert(`❌ Backup file එක වලංගු නැහැ. වැරදි/අඩු fields: ${errors.join(', ')}`);
            return;
        }

        const saleCount = data.salesData.length;
        const stockCount = data.stockHistory.length;
        const ok = confirm(`Backup එක Restore කළොත් දැනට ERP data replace වෙනවා.\n\nSales: ${saleCount}\nStock records: ${stockCount}\n\nRestore කරන්නද?`);
        if (!ok) return;

        localStorage.setItem('watalappan_shop_directory', JSON.stringify(data.shopDirectory));
        localStorage.setItem('watalappan_products_map', JSON.stringify(data.productsMap));
        localStorage.setItem('watalappan_sales', JSON.stringify(data.salesData));
        localStorage.setItem('watalappan_expenses', JSON.stringify(data.expenses));
        localStorage.setItem('watalappan_stock_history', JSON.stringify(data.stockHistory));
        localStorage.setItem('watalappan_credit_payments', JSON.stringify(data.creditPayments));
        localStorage.setItem('watalappan_return_damage', JSON.stringify(data.returns || []));
        localStorage.setItem('watalappan_orders', JSON.stringify(data.orders || []));
        if (Array.isArray(data.vehicleLoads)) localStorage.setItem('watalappan_vehicle_loads', JSON.stringify(data.vehicleLoads));
        if (Array.isArray(data.rawMaterials)) localStorage.setItem('watalappan_raw_materials', JSON.stringify(data.rawMaterials));
        if (Array.isArray(data.supplierBills)) localStorage.setItem('watalappan_supplier_bills', JSON.stringify(data.supplierBills));
        if (Array.isArray(data.supplierPayments)) localStorage.setItem('watalappan_supplier_payments', JSON.stringify(data.supplierPayments));
        if (data.offlineTools && typeof data.offlineTools === 'object') {
            const o = data.offlineTools;
            if (o.dueDates && typeof o.dueDates === 'object' && !Array.isArray(o.dueDates)) localStorage.setItem('erp4_dues', JSON.stringify(o.dueDates));
            if (o.batchCosts && typeof o.batchCosts === 'object' && !Array.isArray(o.batchCosts)) localStorage.setItem('erp4_costs', JSON.stringify(o.batchCosts));
            if (Array.isArray(o.audit)) localStorage.setItem('erp4_audit', JSON.stringify(o.audit.slice(-1000)));
            if (Number.isFinite(Number(o.threshold)) && Number(o.threshold)>=0) localStorage.setItem('erp4_threshold', JSON.stringify(Number(o.threshold)));
        }

        alert('✅ Backup data සාර්ථකව Restore කළා. ERP එක Reload වෙනවා.');
        location.reload();
    } catch (err) {
        console.error(err);
        alert('❌ Backup file එක කියවීමට නොහැකි විය. නිවැරදි ERP JSON backup එකක් තෝරන්න.');
    } finally {
        if (input) input.value = '';
    }
};

function initApp() {
    document.getElementById('sales-date').value = new Date().toISOString().split('T')[0];
    populateDropdowns();
    renderShops();
    renderProductsSettings();
    renderSalesTable();
    renderStockOverview();
    renderStockHistory();
    renderExpenseTable();
    renderCreditTable();
    renderMonthlyPnL();
    if (typeof renderDailyCashSummary === 'function') renderDailyCashSummary();
    if (typeof renderVehicleHistory === 'function') renderVehicleHistory();
    if (typeof renderVehicleReconciliation === 'function') renderVehicleReconciliation();
    if (typeof renderShopPerformance === 'function') renderShopPerformance();
    if (typeof renderRawMaterialsTable === 'function') renderRawMaterialsTable();
    if (typeof renderSupplierBalances === 'function') renderSupplierBalances();
    if (typeof updateNotificationsBell === 'function') updateNotificationsBell();
    if (window.FBSync && typeof FBSync.onAppInit === 'function') FBSync.onAppInit();
    renderExpiryAlerts();
    renderUpcomingOrdersInAnalytics();
    updateFilteredAnalytics();
    updateLiveTotal();
}

// Close profile menu when tapping anywhere outside the profile dropdown.
document.addEventListener('click',function(e){const menu=document.getElementById('profile-menu');if(menu&&!e.target.closest('.profile-dropdown'))menu.classList.add('hidden');});
