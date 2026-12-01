let returnDamageList = JSON.parse(localStorage.getItem('watalappan_return_damage')) || [];
let ordersList = JSON.parse(localStorage.getItem('watalappan_orders')) || [];

// --- RETURN & DAMAGE (3. Edit පහසුකම සහිතව) ---
document.getElementById('return-damage-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const date = document.getElementById('ret-date').value;
    const batchNo = document.getElementById('ret-batch').value;
    const shop = document.getElementById('ret-shop-select').value;
    const product = document.getElementById('ret-prod-select').value;
    const s = parseInt(document.getElementById('ret-qty-s').value) || 0;
    const m = parseInt(document.getElementById('ret-qty-m').value) || 0;
    const l = parseInt(document.getElementById('ret-qty-l').value) || 0;
    const tray = parseInt(document.getElementById('ret-qty-tray').value) || 0;
    const type = document.getElementById('ret-type').value;
    const note = (document.getElementById('ret-note') ? document.getElementById('ret-note').value.trim() : '');
    const refundAmount = Number(document.getElementById('ret-refund-amount').value || 0);
    if (type==='Refund' && (!Number.isFinite(refundAmount) || refundAmount<=0)) { alert('Refund මුදල නිවැරදිව ඇතුළත් කරන්න.'); return; }
    if (type!=='Refund' && !(s+m+l+tray>0)) { alert('Return/Damage ප්‍රමාණයක් ඇතුළත් කරන්න.'); return; }
    const editId = document.getElementById('edit-ret-id').value;

    const record = { 
        id: editId ? parseInt(editId) : Date.now(), 
        date, 
        batchNo, 
        shop, 
        product, 
        qty: { Small: s, Medium: m, Large: l, Tray: tray }, 
        type, refundAmount: type==='Refund' ? refundAmount : 0,
        note
    };

    if(editId) {
        const idx = returnDamageList.findIndex(r => r.id === parseInt(editId));
        if(idx >= 0) returnDamageList[idx] = record;
    } else {
        returnDamageList.push(record);
    }

    localStorage.setItem('watalappan_return_damage', JSON.stringify(returnDamageList));
    renderReturnDamageTable();
    renderStockOverview();
    if (typeof renderMonthlyPnL === 'function') renderMonthlyPnL();
    if (typeof renderDailyCashSummary === 'function') renderDailyCashSummary();
    if (typeof updateNotificationsBell === 'function') updateNotificationsBell();
    resetReturnDamageForm();
    alert("✅ Return/Damage සටහන සාර්ථකව සුරැකුණා!");
});

function resetReturnDamageForm() {
    document.getElementById('edit-ret-id').value = '';
    document.getElementById('ret-date').value = new Date().toISOString().split('T')[0];
    if (document.getElementById('ret-note')) document.getElementById('ret-note').value = '';
    if (typeof populateReturnBatchOptions === 'function') populateReturnBatchOptions();
    document.getElementById('ret-qty-s').value = '0';
    document.getElementById('ret-qty-m').value = '0';
    document.getElementById('ret-qty-l').value = '0';
    document.getElementById('ret-qty-tray').value = '0';
    document.getElementById('ret-refund-amount').value = '';
    document.getElementById('ret-type').value = 'Return';
    updateRefundMode();
    document.getElementById('ret-form-title').textContent = '🔄 Return & Damage සටහන් කිරීම';
    document.getElementById('ret-submit-btn').textContent = 'දත්ත සටහන් කරන්න';
    document.getElementById('ret-cancel-btn').classList.add('hidden');
}

function renderReturnDamageTable() {
    const tbody = document.getElementById('return-damage-table-body');
    if(!tbody) return;
    tbody.innerHTML = '';
    
    let totalRet = 0, totalDmg = 0;
    const q = (document.getElementById('return-search-input')?.value || '').trim().toLowerCase();
    returnDamageList.slice().reverse().forEach(rd => {
        let count = (rd.qty.Small || 0) + (rd.qty.Medium || 0) + (rd.qty.Large || 0);
        if(rd.type === 'Return') totalRet += count;
        if(rd.type === 'Damage') totalDmg += count;

        if (q) {
            const hay = `${rd.date || ''} ${rd.batchNo || ''} ${rd.shop || ''} ${rd.product || ''} ${rd.type || ''} ${rd.note || ''}`.toLowerCase();
            if (!hay.includes(q)) return;
        }

        tbody.innerHTML += `
            <tr>
                <td>${rd.date}</td>
                <td>${rd.batchNo || '-'}</td>
                <td>${rd.shop}</td>
                <td>${rd.product}</td>
                <td>S:${rd.qty.Small} | M:${rd.qty.Medium} | L:${rd.qty.Large} | Tray:${rd.qty.Tray||0}</td>
                <td style="color:${rd.type === 'Damage' ? 'red' : 'orange'}; font-weight:bold;">${rd.type}${rd.type==='Refund' ? ' / රු. '+Number(rd.refundAmount||0).toFixed(2) : ''}</td>
                <td>${rd.note || '-'}</td>
                <td>
                    <span class="edit-btn" onclick="editReturnDamage(${rd.id})">✏️</span>
                    <span class="delete-btn" onclick="deleteReturnDamage(${rd.id})">❌</span>
                </td>
            </tr>`;
    });

    const retEl = document.getElementById('ret-dash-returns');
    const dmgEl = document.getElementById('ret-dash-damages');
    if(retEl) retEl.textContent = totalRet;
    if(dmgEl) dmgEl.textContent = totalDmg;
}

window.editReturnDamage = function(id) {
    const rd = returnDamageList.find(r => r.id === id);
    if(!rd) return;
    document.getElementById('edit-ret-id').value = rd.id;
    document.getElementById('ret-date').value = rd.date;
    document.getElementById('ret-shop-select').value = rd.shop;
    document.getElementById('ret-prod-select').value = rd.product;
    if (typeof populateReturnBatchOptions === 'function') populateReturnBatchOptions(rd.batchNo || '');
    if (document.getElementById('ret-note')) document.getElementById('ret-note').value = rd.note || '';
    document.getElementById('ret-qty-s').value = rd.qty.Small || 0;
    document.getElementById('ret-qty-m').value = rd.qty.Medium || 0;
    document.getElementById('ret-qty-l').value = rd.qty.Large || 0;
    document.getElementById('ret-qty-tray').value = rd.qty.Tray || 0;
    document.getElementById('ret-type').value = rd.type;
    document.getElementById('ret-refund-amount').value = rd.refundAmount || '';
    updateRefundMode();

    document.getElementById('ret-form-title').textContent = '✏️ Return & Damage සංස්කරණය';
    document.getElementById('ret-submit-btn').textContent = 'වෙනස්කම් සුරකින්න';
    document.getElementById('ret-cancel-btn').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.deleteReturnDamage = function(id) {
    if(confirm("මෙම සටහන ඉවත් කිරීමට අවශ්‍යද?")) {
        returnDamageList = returnDamageList.filter(r => r.id !== id);
        localStorage.setItem('watalappan_return_damage', JSON.stringify(returnDamageList));
        renderReturnDamageTable();
        renderStockOverview();
    }
};

// --- NEW ORDERS (2. දුරකථන අංකය, Edit සහ Auto-Empty පහසුකම) ---
document.getElementById('order-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const reqDate = document.getElementById('order-req-date').value;
    const customer = document.getElementById('order-customer').value.trim();
    const product = document.getElementById('order-prod-select').value;
    const s = parseInt(document.getElementById('order-qty-s').value) || 0;
    const m = parseInt(document.getElementById('order-qty-m').value) || 0;
    const l = parseInt(document.getElementById('order-qty-l').value) || 0;
    const tray = parseInt(document.getElementById('order-qty-tray').value) || 0;
    const location = document.getElementById('order-location').value.trim();
    const phone = document.getElementById('order-phone').value.trim();
    const hasSpecialPrice = Boolean(document.getElementById('order-has-special-price')?.checked);
    const spS = parseFloat(document.getElementById('order-sp-s')?.value);
    const spM = parseFloat(document.getElementById('order-sp-m')?.value);
    const spL = parseFloat(document.getElementById('order-sp-l')?.value);
    const spTray = parseFloat(document.getElementById('order-sp-tray')?.value);
    const specialPrices = hasSpecialPrice ? {
        Small: Number.isFinite(spS) && spS > 0 ? spS : 0,
        Medium: Number.isFinite(spM) && spM > 0 ? spM : 0,
        Large: Number.isFinite(spL) && spL > 0 ? spL : 0,
        Tray: Number.isFinite(spTray) && spTray > 0 ? spTray : 0
    } : null;
    const editId = document.getElementById('edit-order-id').value;

    const record = { 
        id: editId ? parseInt(editId) : Date.now(), 
        reqDate, 
        customer, 
        product, 
        qty: { Small: s, Medium: m, Large: l, Tray: tray }, 
        location, 
        phone,
        hasSpecialPrice,
        specialPrices
    };

    if(editId) {
        const idx = ordersList.findIndex(o => o.id === parseInt(editId));
        if(idx >= 0) ordersList[idx] = record;
    } else {
        ordersList.push(record);
    }

    localStorage.setItem('watalappan_orders', JSON.stringify(ordersList));
    renderOrdersTable();
    renderUpcomingOrdersInAnalytics();
    if(typeof refreshSalesOrderShops==='function')refreshSalesOrderShops();
    if(typeof updateNotificationsBell==='function')updateNotificationsBell();
    resetOrderForm();
    alert("✅ Order එක සාර්ථකව සුරැකුණා!");
});

function resetOrderForm() {
    document.getElementById('edit-order-id').value = '';
    document.getElementById('order-req-date').value = new Date().toISOString().split('T')[0];
    document.getElementById('order-customer').value = '';
    document.getElementById('order-qty-s').value = '0';
    document.getElementById('order-qty-m').value = '0';
    document.getElementById('order-qty-l').value = '0';
    document.getElementById('order-qty-tray').value = '0';
    document.getElementById('order-location').value = '';
    document.getElementById('order-phone').value = '';
    if (document.getElementById('order-has-special-price')) {
        document.getElementById('order-has-special-price').checked = false;
        toggleOrderSpecialPrice();
    }
    ['order-sp-s','order-sp-m','order-sp-l','order-sp-tray'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    document.getElementById('order-form-title').textContent = '📋 New Orders කළමනාකරණය';
    document.getElementById('order-submit-btn').textContent = 'Order එක සටහන් කරන්න';
    document.getElementById('order-cancel-btn').classList.add('hidden');
}

function renderOrdersTable() {
    const tbody = document.getElementById('orders-table-body');
    const alertsContainer = document.getElementById('order-near-alerts');
    if(!tbody) return;
    tbody.innerHTML = '';
    
    ordersList.sort((a, b) => new Date(a.reqDate) - new Date(b.reqDate));

    if(alertsContainer) {
        alertsContainer.innerHTML = '';
        const today = new Date().toISOString().split('T')[0];
        const near = ordersList.filter(o => o.reqDate >= today).slice(0, 2);
        near.forEach(o => {
            alertsContainer.innerHTML += `
                <div class="card order-alert-card">
                    <b>⏰ කිට්ටු Order එකක්:</b> ${o.customer} (${o.product}) - අවශ්‍ය දිනය: ${o.reqDate} | Phone: ${o.phone || '-'} | Location: ${o.location || '-'}
                </div>`;
        });
    }

    ordersList.forEach(o => {
        tbody.innerHTML += `
            <tr>
                <td><b>${o.reqDate}</b></td>
                <td>${o.customer}</td>
                <td>${o.phone || '-'}</td>
                <td>${o.product}</td>
                <td>S:${o.qty.Small} | M:${o.qty.Medium} | L:${o.qty.Large} | Tray:${o.qty.Tray}</td>
                <td>${o.location ? `<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(o.location)}" target="_blank" rel="noopener" style="color:var(--info-color); text-decoration:underline;">📍 ${o.location}</a>` : '-'}</td>
                <td>
                    <span class="edit-btn" style="background:#e8f5e9; color:#2e7d32; margin-right:4px;" title="බිල සාදන්න" onclick="convertOrderToBill(${o.id})">🧾</span>
                    <span class="edit-btn" onclick="editOrder(${o.id})">✏️</span>
                    <span class="delete-btn" onclick="deleteOrder(${o.id})">❌</span>
                </td>
            </tr>`;
    });
}

window.editOrder = function(id) {
    const o = ordersList.find(ord => ord.id === id);
    if(!o) return;
    document.getElementById('edit-order-id').value = o.id;
    document.getElementById('order-req-date').value = o.reqDate;
    document.getElementById('order-customer').value = o.customer;
    document.getElementById('order-prod-select').value = o.product;
    document.getElementById('order-qty-s').value = o.qty.Small || 0;
    document.getElementById('order-qty-m').value = o.qty.Medium || 0;
    document.getElementById('order-qty-l').value = o.qty.Large || 0;
    document.getElementById('order-qty-tray').value = o.qty.Tray || 0;
    document.getElementById('order-location').value = o.location || '';
    document.getElementById('order-phone').value = o.phone || '';
    if (document.getElementById('order-has-special-price')) {
        document.getElementById('order-has-special-price').checked = Boolean(o.hasSpecialPrice);
        toggleOrderSpecialPrice();
    }
    const sp = o.specialPrices || {};
    if (document.getElementById('order-sp-s')) document.getElementById('order-sp-s').value = sp.Small || '';
    if (document.getElementById('order-sp-m')) document.getElementById('order-sp-m').value = sp.Medium || '';
    if (document.getElementById('order-sp-l')) document.getElementById('order-sp-l').value = sp.Large || '';
    if (document.getElementById('order-sp-tray')) document.getElementById('order-sp-tray').value = sp.Tray || '';

    document.getElementById('order-form-title').textContent = '✏️ Order එක වෙනස් කිරීම';
    document.getElementById('order-submit-btn').textContent = 'වෙනස්කම් සුරකින්න';
    document.getElementById('order-cancel-btn').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.deleteOrder = function(id) {
    if(confirm("මෙම Order එක ඉවත් කිරීමට අවශ්‍යද?")) {
        ordersList = ordersList.filter(o => o.id !== id);
        localStorage.setItem('watalappan_orders', JSON.stringify(ordersList));
        renderOrdersTable();
        if(typeof refreshSalesOrderShops==='function')refreshSalesOrderShops();
        renderUpcomingOrdersInAnalytics();
    }
};

document.addEventListener("DOMContentLoaded", () => {
    document.getElementById('ret-date').value = new Date().toISOString().split('T')[0];
    document.getElementById('order-req-date').value = new Date().toISOString().split('T')[0];
    renderReturnDamageTable();
    renderOrdersTable();
});
function updateRefundMode(){const refund=document.getElementById('ret-type').value==='Refund';document.getElementById('refund-amount-wrap').hidden=!refund;document.getElementById('return-qty-wrap').hidden=refund;document.getElementById('ret-refund-amount').required=refund;}
document.getElementById('ret-type').addEventListener('change',updateRefundMode);


window.populateReturnBatchOptions = function(selectedBatch = '') {
    const batchSel = document.getElementById('ret-batch');
    const prodSel = document.getElementById('ret-prod-select');
    if (!batchSel || !prodSel) return;
    const product = prodSel.value;
    const prev = selectedBatch || batchSel.value || '';
    batchSel.innerHTML = '';

    const seen = new Set();
    const batches = [];
    if (typeof stockHistory !== 'undefined' && Array.isArray(stockHistory)) {
        stockHistory.slice().reverse().forEach(h => {
            if (h && h.item === product && h.batchNo && !seen.has(h.batchNo)) {
                seen.add(h.batchNo);
                batches.push(h.batchNo);
            }
        });
    }

    if (batches.length === 0) {
        batchSel.add(new Option('== Batch නොමැත ==', ''));
    } else {
        batches.forEach(b => batchSel.add(new Option(b, b)));
    }

    if (prev && batches.includes(prev)) {
        batchSel.value = prev;
    } else if (prev) {
        batchSel.add(new Option(prev, prev));
        batchSel.value = prev;
    } else if (batches.length > 0) {
        batchSel.value = batches[0];
    }
};

window.toggleOrderSpecialPrice = function() {
    const chk = document.getElementById('order-has-special-price');
    const box = document.getElementById('order-special-price-box');
    if (!chk || !box) return;
    if (chk.checked) box.classList.remove('hidden');
    else box.classList.add('hidden');
};

document.addEventListener('DOMContentLoaded', () => {
    const retProd = document.getElementById('ret-prod-select');
    if (retProd) {
        retProd.addEventListener('change', () => populateReturnBatchOptions());
    }
    setTimeout(() => populateReturnBatchOptions(), 50);
});


window.convertOrderToBill = function(orderId) {
    const o = ordersList.find(ord => ord.id === orderId);
    if (!o) return;

    if (typeof refreshSalesOrderShops === 'function') refreshSalesOrderShops();
    if (typeof switchTab === 'function') switchTab('tab-entry');

    const shopSel = document.getElementById('shop-select');
    if (shopSel) {
        const cust = String(o.customer || '').trim();
        if (!Array.from(shopSel.options).some(opt => opt.value === cust)) {
            const opt = new Option(cust + ' (New Order)', cust);
            opt.dataset.orderShop = '1';
            shopSel.add(opt);
        }
        shopSel.value = cust;
    }

    document.getElementById('edit-sale-id').value = '';
    document.getElementById('sales-date').value = new Date().toISOString().split('T')[0];
    document.getElementById('sales-items-container').innerHTML = '';
    document.getElementById('sales-submit-btn').textContent = 'දත්ත ඇතුළත් කර බිල සාදන්න';
    document.getElementById('sales-cancel-btn').classList.add('hidden');

    const sizes = ['Small', 'Medium', 'Large', 'Tray'];
    let addedAny = false;
    sizes.forEach(sz => {
        const q = parseInt(o.qty && o.qty[sz]) || 0;
        if (q > 0 && typeof addSalesItemRow === 'function') {
            addedAny = true;
            const availBatches = (typeof getAvailableBatchRecordsForSale === 'function')
                ? getAvailableBatchRecordsForSale(o.product, sz, 0)
                : [];
            const autoBatch = availBatches.length > 0 ? availBatches[0].batchNo : '';
            addSalesItemRow({
                item: o.product,
                size: sz,
                batchNo: autoBatch,
                qty: q,
                retQty: 0,
                freeQty: 0,
                trayQty: sz === 'Tray' ? q : 0,
                note: `Order: ${o.reqDate}`
            }, autoBatch);
        }
    });

    if (!addedAny && typeof addSalesItemRow === 'function') {
        addSalesItemRow({ item: o.product, size: 'Small', qty: 0, retQty: 0, freeQty: 0, trayQty: 0, note: `Order: ${o.reqDate}` });
    }
    if (typeof updateLiveTotal === 'function') updateLiveTotal();
    window.scrollTo({ top: 0, behavior: 'smooth' });
};
