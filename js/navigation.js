window.switchTab = function(tabId) {
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active-content'));
    document.querySelectorAll('.tabs-nav .tab-btn').forEach(b => {
        b.classList.remove('active');
        const oc = b.getAttribute('onclick') || '';
        if (oc.includes(`'${tabId}'`) || oc.includes(`"${tabId}"`)) {
            b.classList.add('active');
        }
    });

    const target = document.getElementById(tabId);
    if (target) target.classList.add('active-content');
    if (tabId === 'tab-pnl' && typeof renderMonthlyPnL === 'function') renderMonthlyPnL();
    if (tabId === 'tab-analytics') { if (typeof renderDailyCashSummary === 'function') renderDailyCashSummary(); if (typeof renderShopPerformance === 'function') renderShopPerformance(); }
    if (tabId === 'tab-raw-materials') { if (typeof renderRawMaterialsTable === 'function') renderRawMaterialsTable(); if (typeof renderSupplierBalances === 'function') renderSupplierBalances(); }
    if (tabId === 'tab-vehicle' && typeof renderVehicleReconciliation === 'function') { renderVehicleHistory(); renderVehicleReconciliation(); }
};
