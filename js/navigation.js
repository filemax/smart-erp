const POPUP_TABS = new Set([
    'tab-credit',
    'tab-stock-expense',
    'tab-vehicle',
    'tab-raw-materials',
    'tab-returns',
    'tab-orders',
    'tab-pnl',
    'tab-settings'
]);

window.switchTab = function(tabId) {
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active-content'));
    document.querySelectorAll('.bottom-nav .tab-btn, .apps-grid-item').forEach(b => {
        b.classList.remove('active');
        if (b.dataset && b.dataset.tab === tabId) {
            b.classList.add('active');
        }
    });

    const centerBtn = document.getElementById('center-apps-btn');
    if (centerBtn) {
        centerBtn.classList.toggle('active', POPUP_TABS.has(tabId));
    }

    const target = document.getElementById(tabId);
    if (target) target.classList.add('active-content');

    if (tabId === 'tab-pnl' && typeof renderMonthlyPnL === 'function') renderMonthlyPnL();
    if (tabId === 'tab-analytics') {
        if (typeof renderDailyCashSummary === 'function') renderDailyCashSummary();
        if (typeof renderShopPerformance === 'function') renderShopPerformance();
    }
    if (tabId === 'tab-raw-materials') {
        if (typeof renderRawMaterialsTable === 'function') renderRawMaterialsTable();
        if (typeof renderSupplierBalances === 'function') renderSupplierBalances();
    }
    if (tabId === 'tab-vehicle' && typeof renderVehicleReconciliation === 'function') {
        renderVehicleHistory();
        renderVehicleReconciliation();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.toggleAppsGridPopup = function() {
    const popup = document.getElementById('apps-grid-popup');
    const centerBtn = document.getElementById('center-apps-btn');
    if (!popup) return;
    document.getElementById('profile-menu')?.classList.add('hidden');
    document.getElementById('notif-menu')?.classList.add('hidden');
    const isOpen = popup.classList.toggle('is-open');
    popup.setAttribute('aria-hidden', isOpen ? 'false' : 'true');
    if (centerBtn) centerBtn.classList.toggle('popup-open', isOpen);
};

window.closeAppsGridPopup = function() {
    const popup = document.getElementById('apps-grid-popup');
    const centerBtn = document.getElementById('center-apps-btn');
    if (popup) {
        popup.classList.remove('is-open');
        popup.setAttribute('aria-hidden', 'true');
    }
    if (centerBtn) centerBtn.classList.remove('popup-open');
};

window.openTabFromPopup = function(tabId) {
    closeAppsGridPopup();
    switchTab(tabId);
};

document.addEventListener('click', (e) => {
    const popup = document.getElementById('apps-grid-popup');
    if (popup && popup.classList.contains('is-open') && e.target === popup) {
        closeAppsGridPopup();
    }
});

// --- Draggable Floating Notification Circle (Unified Pointer Events: fixes mobile tap double-toggle) ---
(function initDraggableNotif() {
    const POS_KEY = 'erp_floating_notif_pos_v1';

    document.addEventListener('DOMContentLoaded', () => {
        const wrap = document.getElementById('floating-notif-wrap');
        const btn = document.getElementById('notif-bell-btn');
        if (!wrap || !btn) return;

        // Restore saved position if valid
        try {
            const saved = JSON.parse(localStorage.getItem(POS_KEY));
            if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
                const maxX = Math.max(8, window.innerWidth - 56);
                const maxY = Math.max(8, window.innerHeight - 120);
                wrap.style.left = Math.min(Math.max(8, saved.x), maxX) + 'px';
                wrap.style.top = Math.min(Math.max(8, saved.y), maxY) + 'px';
                wrap.style.right = 'auto';
                wrap.style.bottom = 'auto';
            }
        } catch (_) {}

        let dragging = false;
        let moved = false;
        let activePointerId = null;
        let startX = 0, startY = 0, origLeft = 0, origTop = 0;

        btn.addEventListener('pointerdown', (e) => {
            if (e.button !== undefined && e.button !== 0) return;
            const rect = wrap.getBoundingClientRect();
            dragging = true;
            moved = false;
            activePointerId = e.pointerId;
            startX = e.clientX;
            startY = e.clientY;
            origLeft = rect.left;
            origTop = rect.top;
            if (btn.setPointerCapture) {
                try { btn.setPointerCapture(e.pointerId); } catch (_) {}
            }
        });

        btn.addEventListener('pointermove', (e) => {
            if (!dragging || e.pointerId !== activePointerId) return;
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            if (Math.abs(dx) > 6 || Math.abs(dy) > 6) moved = true;
            if (!moved) return;

            const maxX = Math.max(8, window.innerWidth - wrap.offsetWidth - 8);
            const maxY = Math.max(8, window.innerHeight - wrap.offsetHeight - 80);
            const nextX = Math.min(Math.max(8, origLeft + dx), maxX);
            const nextY = Math.min(Math.max(8, origTop + dy), maxY);

            wrap.style.left = nextX + 'px';
            wrap.style.top = nextY + 'px';
            wrap.style.right = 'auto';
            wrap.style.bottom = 'auto';
        });

        const finishPointer = (e) => {
            if (!dragging || e.pointerId !== activePointerId) return;
            dragging = false;
            activePointerId = null;
            if (moved) {
                const rect = wrap.getBoundingClientRect();
                try {
                    localStorage.setItem(POS_KEY, JSON.stringify({ x: Math.round(rect.left), y: Math.round(rect.top) }));
                } catch (_) {}
            } else {
                closeAppsGridPopup();
                document.getElementById('profile-menu')?.classList.add('hidden');
                if (typeof toggleNotificationsMenu === 'function') toggleNotificationsMenu();
            }
        };

        btn.addEventListener('pointerup', finishPointer);
        btn.addEventListener('pointercancel', () => {
            dragging = false;
            activePointerId = null;
        });
    });
})();
