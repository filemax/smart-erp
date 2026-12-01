
window.onPaymentMethodChange = function() {
    const method = document.querySelector('input[name="payment-method"]:checked')?.value || 'Cash';
    const wrap = document.getElementById('partial-payment-wrap');
    if (wrap) wrap.classList.toggle('hidden', method !== 'Partial');
    updateLiveTotal();
};

window.onSalesRouteFilterChange = function() {
    const route = document.getElementById('sales-route-filter')?.value || 'ALL';
    const shopSel = document.getElementById('shop-select');
    if (!shopSel) return;
    const prev = shopSel.value;
    shopSel.innerHTML = '';
    shopDirectory.forEach(s => {
        const sRoute = String(s.route || '').trim();
        if (route === 'ALL' || sRoute === route) {
            shopSel.add(new Option(s.name, s.name));
        }
    });
    if (typeof refreshSalesOrderShops === 'function') refreshSalesOrderShops();
    if (Array.from(shopSel.options).some(o => o.value === prev)) {
        shopSel.value = prev;
    } else if (shopSel.options.length > 0) {
        shopSel.selectedIndex = 0;
        resetSalesForm();
        document.getElementById('bill-preview-wrapper')?.classList.add('hidden');
        lastCreatedBill = null;
    }
};


window.formatSLPhoneForWA = function(raw) {
    const digits = String(raw || '').replace(/[^0-9]/g, '');
    if (!digits) return '';
    if (digits.startsWith('0') && digits.length === 10) return '94' + digits.slice(1);
    if (digits.startsWith('94') && digits.length >= 11) return digits;
    if (digits.length === 9) return '94' + digits;
    return digits;
};

window.getContactPhoneForShop = function(shopName, forWA = true) {
    const target = String(shopName || '').trim();
    if (!target) return '';
    const shopObj = (typeof shopDirectory !== 'undefined' && Array.isArray(shopDirectory))
        ? shopDirectory.find(s => s.name === target)
        : null;
    if (shopObj) {
        const raw = forWA ? (shopObj.wa || shopObj.phone || '') : (shopObj.phone || shopObj.wa || '');
        return forWA ? formatSLPhoneForWA(raw) : String(raw).replace(/[^0-9]/g, '');
    }
    const ordObj = (typeof ordersList !== 'undefined' && Array.isArray(ordersList))
        ? ordersList.slice().reverse().find(o => String(o.customer || '').trim() === target && o.phone)
        : null;
    if (ordObj) {
        return forWA ? formatSLPhoneForWA(ordObj.phone) : String(ordObj.phone).replace(/[^0-9]/g, '');
    }
    return '';
};

function getNextInvoiceNumber() {
    let maxNum = 0;
    (typeof salesData !== 'undefined' ? salesData : []).forEach(s => {
        const m = String(s.invoiceNo || '').match(/^INV-(\d+)$/i);
        if (m) {
            const n = parseInt(m[1], 10);
            if (n > maxNum) maxNum = n;
        }
    });
    const stored = parseInt(localStorage.getItem('erp_last_inv_seq') || '0', 10) || 0;
    const next = Math.max(maxNum, stored) + 1;
    localStorage.setItem('erp_last_inv_seq', String(next));
    return 'INV-' + String(next).padStart(3, '0');
}

let lastCreatedBill = null;

function isSelectedShopNewOrder() {
    const shopSelect = document.getElementById('shop-select');
    if (!shopSelect) return false;
    const selectedOpt = shopSelect.options[shopSelect.selectedIndex];
    if (selectedOpt && selectedOpt.dataset && selectedOpt.dataset.orderShop === '1') return true;
    const val = (shopSelect.value || '').trim();
    if (!val) return false;
    const inShopDir = Array.isArray(shopDirectory) && shopDirectory.some(s => s.name === val);
    const inOrders = typeof ordersList !== 'undefined' && Array.isArray(ordersList) && ordersList.some(o => String(o.customer || '').trim() === val);
    return !inShopDir && inOrders;
}

function getEditingSaleId() {
    const el = document.getElementById('edit-sale-id');
    return el ? (parseInt(el.value) || 0) : 0;
}

function getLegacyItemBatch(itemData, fallbackBatch = '') {
    if (itemData && itemData.batchNo) return itemData.batchNo;
    const legacy = (fallbackBatch || '').toString().trim();
    return legacy && !legacy.includes(',') ? legacy : '';
}

window.addSalesItemRow = function(itemData = null, fallbackBatch = '') {
    const container = document.getElementById('sales-items-container');
    const rowId = 'sale_row_' + Date.now() + '_' + Math.floor(Math.random()*1000);

    let prodOptions = '';
    Object.keys(productsMap).forEach(p => {
        const sel = (itemData && itemData.item === p) ? 'selected' : '';
        prodOptions += `<option value="${p}" ${sel}>${p}</option>`;
    });

    const div = document.createElement('div');
    div.className = 'card sales-item-row';
    div.id = rowId;
    div.style.padding = '10px';
    div.style.marginBottom = '10px';

    div.innerHTML = `
        <div style="display:flex; flex-wrap:wrap; gap:6px; justify-content:space-between; align-items:center; margin-bottom:5px;">
            <select class="s-prod-select" onchange="onSalesRowItemChange('${rowId}')" style="flex:1 1 150px;">${prodOptions}</select>
            <select class="s-size-select" onchange="updateSalesRowBatchOptions('${rowId}')" style="flex:0 1 100px;"></select>
            <select class="s-batch-select" required onchange="updateLiveTotal()" style="flex:1 1 210px;">
                <option value="">== Batch No තෝරන්න ==</option>
            </select>
            <span class="s-stock-indicator" style="font-size:0.75rem; font-weight:bold; color:#0288d1; flex:0 1 90px;">ඉතිරි: -</span>
            <span class="delete-btn" onclick="document.getElementById('${rowId}').remove(); updateLiveTotal();">✖</span>
        </div>
        <div class="form-group-row">
            <div class="form-group" style="flex:1;">
                <label>දැමූ Qty:</label>
                <input type="number" class="s-qty" min="0" value="${itemData ? itemData.qty : 0}" oninput="validateRowQty('${rowId}')">
            </div>
            <div class="form-group" style="flex:1;">
                <label>Return Qty:</label>
                <input type="number" class="s-ret" min="0" value="${itemData ? itemData.retQty : 0}" readonly style="cursor:pointer; background:#fff8e1;" onclick="openSalesReturnPopup('${rowId}')" title="Return / Damage ඇතුළත් කිරීමට touch කරන්න">
            </div>
            <div class="form-group" style="flex:1;">
                <label>Free Qty:</label>
                <input type="number" class="s-free" min="0" value="${itemData ? itemData.freeQty : 0}" oninput="updateLiveTotal()">
            </div>
        </div>
        <div class="form-group-row"><div class="form-group s-tray-wrap" style="flex:1;"><label>Tray ප්‍රමාණය:</label><input type="number" class="s-tray" min="0" step="1" value="${itemData ? (itemData.trayQty || 0) : 0}" oninput="updateLiveTotal()"></div><div class="form-group" style="flex:2;"><label>මෙම Item එකේ සටහන:</label><div class="voice-input-wrap"><input class="s-note" type="text" placeholder="Item එකේ ගැටලුව / සටහන" value="${itemData ? String(itemData.note || '').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;') : ''}"><button type="button" class="voice-mic-btn" title="කටහඬින් සටහන" onclick="startVoiceInput(this.previousElementSibling, this)">🎤</button></div></div></div>
        <div style="text-align:right; font-size:0.85rem; font-weight:bold; color:var(--primary-color);" class="s-row-subtotal">එකතුව: රු. 0.00 (@ 0.00)</div>
    `;

    if (itemData && itemData.linkedReturnId) div.dataset.linkedReturnId = String(itemData.linkedReturnId);
    container.appendChild(div);
    const selectedBatch = getLegacyItemBatch(itemData, fallbackBatch);
    onSalesRowItemChange(rowId, itemData ? itemData.size : null, selectedBatch);
};

window.onSalesRowItemChange = function(rowId, selectedSize = null, selectedBatch = '') {
    const row = document.getElementById(rowId);
    if(!row) return;
    const sizeSelect = row.querySelector('.s-size-select');
    const currentSize = selectedSize || sizeSelect.value;
    sizeSelect.innerHTML = '';

    const isNewOrder = isSelectedShopNewOrder();
    const allowTray = isNewOrder || currentSize === 'Tray';
    const sizesList = allowTray ? ['Small', 'Medium', 'Large', 'Tray'] : ['Small', 'Medium', 'Large'];

    sizesList.forEach(sz => {
        const isSel = (currentSize === sz);
        sizeSelect.add(new Option(sz, sz, isSel, isSel));
    });

    const trayWrap = row.querySelector('.s-tray-wrap');
    if (trayWrap) {
        if (allowTray) {
            trayWrap.classList.remove('hidden');
        } else {
            trayWrap.classList.add('hidden');
            const trayInput = trayWrap.querySelector('.s-tray');
            if (trayInput) trayInput.value = '0';
        }
    }

    updateSalesRowBatchOptions(rowId, selectedBatch);
};

window.updateSalesRowBatchOptions = function(rowId, selectedBatch = null) {
    const row = document.getElementById(rowId);
    if (!row) return;

    const product = row.querySelector('.s-prod-select').value;
    const size = row.querySelector('.s-size-select').value;
    const select = row.querySelector('.s-batch-select');
    const keepValue = selectedBatch !== null ? selectedBatch : (select.value || '');
    const editId = getEditingSaleId();

    select.innerHTML = '';
    select.add(new Option('== Batch No තෝරන්න ==', ''));

    const isNewOrder = isSelectedShopNewOrder();
    let records = (typeof getAvailableBatchRecordsForSale === 'function')
        ? getAvailableBatchRecordsForSale(product, size, editId)
        : [];

    if (isNewOrder && size !== 'Tray' && typeof getAvailableBatchRecordsForSale === 'function') {
        const trayRecords = getAvailableBatchRecordsForSale(product, 'Tray', editId);
        const existingNos = new Set(records.map(r => r.batchNo));
        trayRecords.forEach(tr => {
            if (!existingNos.has(tr.batchNo)) records.push(tr);
        });
    }

    records.forEach(batch => {
        const available = parseInt(batch.qty && batch.qty[size]) || 0;
        const trayAvail = parseInt(batch.qty && batch.qty.Tray) || 0;
        const trayLabel = (isNewOrder && size !== 'Tray' && trayAvail > 0) ? ` | Tray: ${trayAvail}` : '';
        const label = `${batch.batchNo} — Exp: ${batch.expDate || '-'} — ඉතිරි: ${available}${trayLabel}`;
        select.add(new Option(label, batch.batchNo));
    });

    if (keepValue) {
        const exists = Array.from(select.options).some(o => o.value === keepValue);
        if (exists) {
            select.value = keepValue;
        } else if (editId && selectedBatch !== null) {
            // Historical sales may reference a batch that is now expired/empty.
            select.add(new Option(`${keepValue} — පරණ සටහන`, keepValue));
            select.value = keepValue;
        }
    }

    updateLiveTotal();
};

window.refreshSalesRowBatchOptions = function() {
    document.querySelectorAll('.sales-item-row').forEach(row => {
        updateSalesRowBatchOptions(row.id);
    });
};

window.validateRowQty = function(rowId) {
    const row = document.getElementById(rowId);
    if(!row) return;
    updateLiveTotal();
};

document.getElementById('shop-select').addEventListener('change', () => {
    // Changing shop starts a fresh invoice, including after a completed sale.
    resetSalesForm();
    document.getElementById('bill-preview-wrapper').classList.add('hidden');
    lastCreatedBill = null;
});

function getItemPrice(shopName, prodName, size) {
    const shopObj = shopDirectory.find(s => s.name === shopName);
    if (shopObj && shopObj.specials && shopObj.specials[prodName] && shopObj.specials[prodName].prices && shopObj.specials[prodName].prices[size]) {
        return Number(shopObj.specials[prodName].prices[size]) || 0;
    }
    if (typeof ordersList !== 'undefined' && Array.isArray(ordersList)) {
        const ord = ordersList.slice().reverse().find(o => String(o.customer || '').trim() === String(shopName || '').trim() && o.product === prodName && o.hasSpecialPrice && o.specialPrices && Number(o.specialPrices[size]) > 0);
        if (ord) {
            return Number(ord.specialPrices[size]) || 0;
        }
    }
    if (productsMap[prodName] && productsMap[prodName].prices && productsMap[prodName].prices[size]) {
        return Number(productsMap[prodName].prices[size]) || 0;
    }
    return 0;
}

function getPlannedSalesConsumption() {
    const planned = {};
    document.querySelectorAll('.sales-item-row').forEach(row => {
        const product = row.querySelector('.s-prod-select').value;
        const size = row.querySelector('.s-size-select').value;
        const batchNo = row.querySelector('.s-batch-select').value;
        if (!batchNo) return;
        if (!planned[product]) planned[product] = {};
        if (!planned[product][batchNo]) planned[product][batchNo] = { Small: 0, Medium: 0, Large: 0, Tray: 0 };
        planned[product][batchNo][size] += (parseInt(row.querySelector('.s-qty').value) || 0) + (parseInt(row.querySelector('.s-ret').value) || 0);
    });
    return planned;
}

window.updateLiveTotal = function() {
    const shopName = document.getElementById('shop-select').value;
    const editId = getEditingSaleId();
    let grandTotal = 0;
    const planned = {};

    document.querySelectorAll('.sales-item-row').forEach(row => {
        const product = row.querySelector('.s-prod-select').value;
        const size = row.querySelector('.s-size-select').value;
        const batchNo = row.querySelector('.s-batch-select').value;
        const qty = parseInt(row.querySelector('.s-qty').value) || 0;
        const ret = parseInt(row.querySelector('.s-ret').value) || 0;
        const free = parseInt(row.querySelector('.s-free').value) || 0;

        const trayQty = parseInt(row.querySelector('.s-tray')?.value) || 0;
        const extraTray = (size !== 'Tray' || qty === 0) ? trayQty : 0;

        if (batchNo) {
            if (!planned[product]) planned[product] = {};
            if (!planned[product][batchNo]) planned[product][batchNo] = { Small: 0, Medium: 0, Large: 0, Tray: 0 };
            planned[product][batchNo][size] += (qty + ret);
            if (extraTray > 0) planned[product][batchNo].Tray += extraTray;
        }
        const unitPrice = getItemPrice(shopName, product, size);
        const trayUnitPrice = getItemPrice(shopName, product, 'Tray');
        const netQty = Math.max(0, qty - ret - free);
        const trayCharge = (size !== 'Tray' || qty === 0) ? (trayQty * trayUnitPrice) : 0;
        const rowTotal = (netQty * unitPrice) + trayCharge;

        const priceHint = (qty === 0 && trayQty > 0) ? `Tray @ ${trayUnitPrice.toFixed(2)}` : `@ ${unitPrice.toFixed(2)}${trayCharge > 0 ? ' + Tray @ ' + trayUnitPrice.toFixed(2) : ''}`;
        row.querySelector('.s-row-subtotal').textContent = `එකතුව: රු. ${rowTotal.toFixed(2)} (${priceHint})`;
        grandTotal += rowTotal;

        const stockIndicator = row.querySelector('.s-stock-indicator');
        if (stockIndicator) {
            if (!batchNo) {
                stockIndicator.textContent = 'ඉතිරි: -';
                stockIndicator.style.color = '#0288d1';
            } else {
                const checkSize = (qty === 0 && extraTray > 0) ? 'Tray' : size;
                const available = (typeof getBatchStockQty === 'function') ? getBatchStockQty(product, batchNo, checkSize, editId) : 0;
                const used = planned[product] && planned[product][batchNo] ? planned[product][batchNo][checkSize] : 0;
                const remaining = available - used;
                stockIndicator.textContent = (checkSize === 'Tray' && size !== 'Tray') ? `Tray ඉතිරි: ${remaining}` : `ඉතිරි: ${remaining}`;
                stockIndicator.style.color = remaining < 0 ? '#c62828' : '#0288d1';
            }
        }
    });

    document.getElementById('total-price-display').textContent = `රු. ${grandTotal.toFixed(2)}`;
    const payMethod = document.querySelector('input[name="payment-method"]:checked')?.value || 'Cash';
    if (payMethod === 'Partial') {
        const paidEl = document.getElementById('sales-paid-amount');
        const paidVal = Math.max(0, parseFloat(paidEl?.value) || 0);
        const remCredit = Math.max(0, grandTotal - paidVal);
        const prevEl = document.getElementById('partial-credit-preview');
        if (prevEl) prevEl.textContent = `රු. ${remCredit.toFixed(2)}`;
    }
};

function isHistoricalBatchAllowedDuringEdit(saleId, item, size, batchNo) {
    if (!saleId || !batchNo) return false;
    const original = salesData.find(s => parseInt(s.id) === parseInt(saleId));
    if (!original || !Array.isArray(original.items)) return false;
    return original.items.some(i => {
        const originalBatch = getLegacyItemBatch(i, original.batchNo || '');
        return i.item === item && i.size === size && originalBatch === batchNo;
    });
}

// SUBMIT SALES
document.getElementById('sales-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const date = document.getElementById('sales-date').value;
    const now = new Date();
    const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    const shop = document.getElementById('shop-select').value;
    const billBookNo = (document.getElementById('sales-bill-book-no')?.value || '').trim();
    const note = ''; // Notes are now stored per item.
    const payment = document.querySelector('input[name="payment-method"]:checked').value;
    const editId = getEditingSaleId();

    if (!date || !shop || !(shopDirectory.some(x=>x.name===shop) || (typeof ordersList!=='undefined' && ordersList.some(o=>o.customer===shop)))) { alert('දිනය සහ වලංගු කඩයක් තෝරන්න.'); return; }
    const rows = Array.from(document.querySelectorAll('.sales-item-row'));
    const items = [];
    let grandTotal = 0;
    const planned = {};
    let validationError = '';

    rows.forEach(row => {
        if (validationError) return;
        const item = row.querySelector('.s-prod-select').value;
        const size = row.querySelector('.s-size-select').value;
        const batchNo = row.querySelector('.s-batch-select').value;
        const qty = parseInt(row.querySelector('.s-qty').value) || 0;
        const retQty = parseInt(row.querySelector('.s-ret').value) || 0;
        const freeQty = parseInt(row.querySelector('.s-free').value) || 0;
        const trayQty = Number(row.querySelector('.s-tray').value);
        const itemNote = row.querySelector('.s-note').value.trim();
        if (![qty,retQty,freeQty,trayQty].every(n=>Number.isInteger(n)&&n>=0) || retQty+freeQty>qty) { validationError='Qty, Return, Free සහ Tray වලංගු ධන පූර්ණ සංඛ්‍යා විය යුතුයි. Return + Free, Qty ට වැඩි විය නොහැක.'; return; }
        if(qty===0 && trayQty===0) { validationError='අවම වශයෙන් Item Qty එකක් හෝ Tray ප්‍රමාණයක් ඇතුළත් කරන්න.'; return; }

        if (!batchNo) {
            validationError = `⚠️ '${item} (${size})' සඳහා Batch No එකක් තෝරන්න!`;
            return;
        }

        const extraTray = (size !== 'Tray' || qty === 0) ? trayQty : 0;
        const checkPrimarySize = (qty === 0 && extraTray > 0) ? 'Tray' : size;
        const availableRecords = (typeof getAvailableBatchRecordsForSale === 'function')
            ? getAvailableBatchRecordsForSale(item, checkPrimarySize, editId)
            : [];
        const isCurrentValidBatch = availableRecords.some(b => b.batchNo === batchNo);
        const isHistoricalEditBatch = isHistoricalBatchAllowedDuringEdit(editId, item, size, batchNo);
        if (!isCurrentValidBatch && !isHistoricalEditBatch) {
            validationError = `⚠️ '${item} (${checkPrimarySize})' සඳහා තෝරාගත් Batch No එක expired, වැරදි, හෝ stock ඉතිරි නොමැති batch එකකි!`;
            return;
        }

        if (!planned[item]) planned[item] = {};
        if (!planned[item][batchNo]) planned[item][batchNo] = { Small: 0, Medium: 0, Large: 0, Tray: 0 };
        planned[item][batchNo][size] += (qty + retQty);
        if (extraTray > 0) planned[item][batchNo].Tray += extraTray;

        if (qty + retQty > 0) {
            const availableQty = (typeof getBatchStockQty === 'function') ? getBatchStockQty(item, batchNo, size, editId) : 0;
            if (planned[item][batchNo][size] > availableQty) {
                validationError = `⚠️ '${item} (${size})' Batch '${batchNo}' හි ඉතිරි ${availableQty} පමණයි. Sale Qty + Return Qty එකතුව ${planned[item][batchNo][size]} ලෙස සටහන් කළ නොහැක!`;
                return;
            }
        }
        if (extraTray > 0) {
            const availTray = (typeof getBatchStockQty === 'function') ? getBatchStockQty(item, batchNo, 'Tray', editId) : 0;
            if (planned[item][batchNo].Tray > availTray) {
                validationError = `⚠️ '${item} (Tray)' Batch '${batchNo}' හි ඉතිරි Tray ${availTray} පමණයි. ${planned[item][batchNo].Tray} ලෙස සටහන් කළ නොහැක!`;
                return;
            }
        }

        const unitPrice = getItemPrice(shop, item, size);
        const trayUnitPrice = getItemPrice(shop, item, 'Tray');
        const netQty = Math.max(0, qty - retQty - freeQty);
        const trayCharge = (size !== 'Tray' || qty === 0) ? (trayQty * trayUnitPrice) : 0;
        const total = (netQty * unitPrice) + trayCharge;
        const linkedReturnId = row.dataset.linkedReturnId ? parseInt(row.dataset.linkedReturnId, 10) : null;
        items.push({ item, size, batchNo, qty, retQty, freeQty, trayQty, note:itemNote, linkedReturnId, unitPrice: (qty === 0 && trayQty > 0) ? trayUnitPrice : unitPrice, total });
        grandTotal += total;
    });

    if (validationError) {
        alert(validationError);
        updateLiveTotal();
        return;
    }

    let paidAmount = payment === 'Cash' ? grandTotal : 0;
    let creditAmount = payment === 'Credit' ? grandTotal : 0;
    if (payment === 'Partial') {
        const enteredPaid = parseFloat(document.getElementById('sales-paid-amount')?.value);
        if (!Number.isFinite(enteredPaid) || enteredPaid <= 0 || enteredPaid >= grandTotal) {
            alert(`⚠️ භාගික ගෙවීමක් සඳහා අතට ගෙවූ මුදල රු. 0 ට වැඩි සහ මුළු මුදල (රු. ${grandTotal.toFixed(2)}) ට අඩු විය යුතුය!`);
            return;
        }
        paidAmount = enteredPaid;
        creditAmount = Math.max(0, grandTotal - paidAmount);
    }

    // Credit Limit Check for Credit / Partial sales
    if (creditAmount > 0) {
        const shopObj = shopDirectory.find(s => s.name === shop);
        const creditLimit = shopObj ? (Number(shopObj.creditLimit) || 0) : 0;
        if (creditLimit > 0 && typeof getShopBalances === 'function') {
            const balances = getShopBalances();
            let currentBal = Number(balances[shop] || 0);
            if (editId) {
                const prevSale = salesData.find(s => s.id === editId);
                if (prevSale && prevSale.shop === shop && typeof getSaleCreditAmount === 'function') {
                    currentBal = Math.max(0, currentBal - getSaleCreditAmount(prevSale));
                }
            }
            const projected = currentBal + creditAmount;
            if (projected > creditLimit) {
                const proceed = confirm(`⚠️ ණය සීමාව ඉක්මවා ඇත!\n\nකඩය: ${shop}\nණය සීමාව: රු. ${creditLimit.toFixed(2)}\nදැනට ඇති ණය: රු. ${currentBal.toFixed(2)}\nමෙම බිලේ ණය: රු. ${creditAmount.toFixed(2)}\nමුළු ණය: රු. ${projected.toFixed(2)}\n\nකෙසේ වෙතත් මෙම බිල සටහන් කරන්නද?`);
                if (!proceed) return;
            }
        }
    }

    const existingSale = editId ? salesData.find(s => s.id === editId) : null;
    const invoiceNo = (existingSale && existingSale.invoiceNo) ? existingSale.invoiceNo : getNextInvoiceNumber();
    const batchNo = [...new Set(items.map(i => i.batchNo).filter(Boolean))].join(', ');
    const record = { id: editId || Date.now(), invoiceNo, billBookNo, date, time: currentTime, shop, batchNo, note, payment, paidAmount, creditAmount, items, total: grandTotal };

    if (editId) {
        const idx = salesData.findIndex(s => s.id === editId);
        if (idx >= 0) salesData[idx] = record;
    } else {
        salesData.push(record);
    }

    lastCreatedBill = record;
    localStorage.setItem('watalappan_sales', JSON.stringify(salesData));

    renderSalesTable();
    renderCreditTable();
    renderStockOverview();
    updateFilteredAnalytics();
    if (typeof renderMonthlyPnL === 'function') renderMonthlyPnL();
    if (typeof renderDailyCashSummary === 'function') renderDailyCashSummary();
    if (typeof updateNotificationsBell === 'function') updateNotificationsBell();
    if (typeof renderVehicleReconciliation === 'function') renderVehicleReconciliation();
    if (typeof renderShopPerformance === 'function') renderShopPerformance();
    renderLiveBill(lastCreatedBill);
    resetSalesForm();
    alert(`✅ අලෙවි සටහන සහ බිල (${invoiceNo}) සාර්ථකව සාදන ලදී!`);
});

function resetSalesForm() {
    document.getElementById('edit-sale-id').value = '';
    document.getElementById('sales-date').value = new Date().toISOString().split('T')[0];
    if (document.getElementById('sales-bill-book-no')) document.getElementById('sales-bill-book-no').value = '';
    if (document.getElementById('sales-paid-amount')) document.getElementById('sales-paid-amount').value = '';
    const cashRadio = document.querySelector('input[name="payment-method"][value="Cash"]');
    if (cashRadio) cashRadio.checked = true;
    onPaymentMethodChange();
    const legacyBatch = document.getElementById('sales-batch-no');
    if (legacyBatch) legacyBatch.value = '';

    document.getElementById('sales-items-container').innerHTML = '';
    document.getElementById('sales-submit-btn').textContent = 'දත්ත ඇතුළත් කර බිල සාදන්න';
    document.getElementById('sales-cancel-btn').classList.add('hidden');
    addSalesItemRow();
    updateLiveTotal();
}

function renderLiveBill(bill) {
    const wrapper = document.getElementById('bill-preview-wrapper');
    const container = document.getElementById('printable-bill');
    wrapper.classList.remove('hidden');

    let itemsHtml = '';
    bill.items.forEach(i => {
        const itemBatch = i.batchNo || bill.batchNo || '-';
        itemsHtml += `<div><b>${i.item} (${i.size})</b> [Batch: ${itemBatch}]: Qty:${i.qty} | Ret:${i.retQty} | Free:${i.freeQty} | Tray:${i.trayQty||0} | Note:${i.note||'-'} = රු. ${i.total.toFixed(2)} (@ ${i.unitPrice.toFixed(2)})</div>`;
    });

    container.innerHTML = `
        <div class="invoice-title">SMART ENTERPRISE ERP INVOICE (${bill.invoiceNo || '#' + bill.id})</div>
        <div style="display:flex; justify-content:space-between;"><span><b>දිනය:</b> ${bill.date}</span> <span><b>වේලාව:</b> ${bill.time || ''}</span></div>
        <div><b>කඩය:</b> ${bill.shop} (${bill.payment})${bill.billBookNo ? ' | <b>බිල් පොත් අංකය:</b> ' + bill.billBookNo : ''}</div>

        <hr style="border-top:1px dashed #aaa; margin:5px 0;">
        ${itemsHtml}
        <hr style="border-top:1px dashed #aaa; margin:5px 0;">
        <div style="font-size:1.1rem; font-weight:bold; text-align:right; color:#2e7d32;">මුළු එකතුව: රු. ${bill.total.toFixed(2)}</div>
        ${bill.payment === 'Partial' ? `<div style="font-size:0.85rem; text-align:right; color:#555;">අතට ගෙවූ: රු. ${Number(bill.paidAmount||0).toFixed(2)} | <b style="color:#c62828;">ඉතිරි ණය: රු. ${Number(bill.creditAmount||0).toFixed(2)}</b></div>` : ''}
    `;
}

function shareBillWA() {
    if(!lastCreatedBill) return;
    const inv = lastCreatedBill.invoiceNo || ('#' + lastCreatedBill.id);
    let text = `*SMART ENTERPRISE INVOICE (${inv})*${lastCreatedBill.billBookNo ? ' [Book #' + lastCreatedBill.billBookNo + ']' : ''}\nදිනය: ${lastCreatedBill.date} (${lastCreatedBill.time || ''})\nකඩය: ${lastCreatedBill.shop} (${lastCreatedBill.payment})\n---\n`;
    lastCreatedBill.items.forEach(i => {
        const itemBatch = i.batchNo || lastCreatedBill.batchNo || '-';
        const qtyDesc = (i.qty === 0 && (i.trayQty || 0) > 0)
            ? `Tray x ${i.trayQty}`
            : `x ${Math.max(0, i.qty - i.retQty - i.freeQty)}${(i.trayQty || 0) > 0 && i.size !== 'Tray' ? ' + Tray:' + i.trayQty : ''}`;
        text += `${i.item} (${i.size}) [Batch:${itemBatch}] ${qtyDesc} = රු. ${i.total.toFixed(2)}\n`;
    });
    text += `*මුළු මුදල: රු. ${lastCreatedBill.total.toFixed(2)}*`;
    if (lastCreatedBill.payment === 'Partial') text += `\nගෙවූ මුදල: රු. ${Number(lastCreatedBill.paidAmount||0).toFixed(2)} | ඉතිරි ණය: රු. ${Number(lastCreatedBill.creditAmount||0).toFixed(2)}`;
    const waPhone = getContactPhoneForShop(lastCreatedBill.shop, true);
    const url = waPhone
        ? `https://api.whatsapp.com/send?phone=${waPhone}&text=${encodeURIComponent(text)}`
        : `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
}

function shareBillSMS() {
    if(!lastCreatedBill) return;
    const inv = lastCreatedBill.invoiceNo || ('#' + lastCreatedBill.id);
    let text = `SMART ERP BILL (${inv}): ${lastCreatedBill.shop} | Date: ${lastCreatedBill.date} ${lastCreatedBill.time || ''} | Total: Rs. ${lastCreatedBill.total.toFixed(2)}`;
    const smsPhone = getContactPhoneForShop(lastCreatedBill.shop, false);
    window.open(`sms:${smsPhone}?body=${encodeURIComponent(text)}`);
}

function downloadBillPDF() {
    window.print();
}

function printBillDirect() {
    window.print();
}

// EDIT SALES
window.editSale = function(id) {
    const sale = salesData.find(s => s.id === id);
    if(!sale) return;
    document.getElementById('edit-sale-id').value = sale.id;
    document.getElementById('sales-date').value = sale.date;
    if (document.getElementById('sales-bill-book-no')) document.getElementById('sales-bill-book-no').value = sale.billBookNo || '';
    const payRad = document.querySelector(`input[name="payment-method"][value="${sale.payment || 'Cash'}"]`);
    if (payRad) payRad.checked = true;
    if (document.getElementById('sales-paid-amount')) document.getElementById('sales-paid-amount').value = sale.payment === 'Partial' ? (sale.paidAmount || '') : '';
    onPaymentMethodChange();
    const shopSel = document.getElementById('shop-select');
    if (!Array.from(shopSel.options).some(o => o.value === sale.shop)) {
        const opt = new Option(sale.shop + ' (New Order)', sale.shop);
        opt.dataset.orderShop = '1';
        shopSel.add(opt);
    }
    shopSel.value = sale.shop;


    const container = document.getElementById('sales-items-container');
    container.innerHTML = '';
    sale.items.forEach(it => {
        addSalesItemRow(it, sale.batchNo || '');
    });

    document.getElementById('sales-submit-btn').textContent = 'වෙනස්කම් සුරකින්න';
    document.getElementById('sales-cancel-btn').classList.remove('hidden');
    updateLiveTotal();
    window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.deleteSale = function(id) {
    if(confirm("මෙම සටහන ඉවත් කිරීමට අවශ්‍යද?")) {
        salesData = salesData.filter(s => s.id !== id);
        localStorage.setItem('watalappan_sales', JSON.stringify(salesData));
        renderSalesTable();
        renderCreditTable();
        renderStockOverview();
        updateFilteredAnalytics();
        if (typeof refreshBatchSelectors === 'function') refreshBatchSelectors();
        if (typeof renderMonthlyPnL === 'function') renderMonthlyPnL();
        if (typeof renderDailyCashSummary === 'function') renderDailyCashSummary();
        if (typeof updateNotificationsBell === 'function') updateNotificationsBell();
        if (typeof renderVehicleReconciliation === 'function') renderVehicleReconciliation();
    if (typeof renderShopPerformance === 'function') renderShopPerformance();
    }
};

function renderSalesTable() {
    const tbody = document.getElementById('sales-table-body');
    if(!tbody) return;
    tbody.innerHTML = '';
    const q = (document.getElementById('sales-search-input')?.value || '').trim().toLowerCase();

    salesData.slice().reverse().forEach(s => {
        const summary = (s.items || []).map(i => {
            const itemBatch = i.batchNo || ((s.batchNo || '').includes(',') ? '' : s.batchNo) || '-';
            return `${i.item}(${i.size}) [${itemBatch}]:${i.qty}`;
        }).join(', ');

        if (q) {
            const hay = `${s.invoiceNo || ''} ${s.billBookNo || ''} ${s.date || ''} ${s.shop || ''} ${s.payment || ''} ${summary}`.toLowerCase();
            if (!hay.includes(q)) return;
        }

        const totalRet = (s.items || []).reduce((sum, i) => sum + (i.retQty || 0), 0);
        const totalFree = (s.items || []).reduce((sum, i) => sum + (i.freeQty || 0), 0);

        const rowClass = (s.payment === 'Credit' || s.payment === 'Partial') ? 'credit-sale-row' : '';
        const payExtra = s.payment === 'Partial'
            ? `<br><small style="color:#b71c1c;">ගෙවූ:${Number(s.paidAmount||0).toFixed(0)} | ණය:${Number(s.creditAmount||0).toFixed(0)}</small>`
            : '';
        tbody.innerHTML += `
            <tr class="${rowClass}">
                <td><b>${s.invoiceNo || '-'}</b>${s.billBookNo ? '<br><small style="color:var(--muted-color);">Book: ' + s.billBookNo + '</small>' : ''}</td>
                <td>${s.date}</td>
                <td>${s.time || '-'}</td>
                <td>${s.shop}</td>
                <td><small>${summary}</small></td>
                <td>${totalRet}</td>
                <td>${totalFree}</td>
                <td>රු. ${Number(s.total || 0).toFixed(2)}${payExtra}</td>
                <td style="white-space:nowrap;">
                    <span class="edit-btn" style="background:#e8f5e9; color:#2e7d32; margin-right:3px;" title="නැවත Print / Thermal" onclick="reprintSaleById(${s.id})">🧾</span>
                    <span class="edit-btn" style="background:#e8f8ef; color:#128c7e; margin-right:3px;" title="WhatsApp යවන්න" onclick="shareSaleWAById(${s.id})">💬</span>
                    <span class="edit-btn" onclick="editSale(${s.id})">✏️</span>
                    <span class="delete-btn" onclick="deleteSale(${s.id})">❌</span>
                </td>
            </tr>`;
    });
}

document.addEventListener("DOMContentLoaded", () => {
    document.getElementById('sales-date').value = new Date().toISOString().split('T')[0];
    addSalesItemRow();
    renderSalesTable();
});

// Only customers with recorded orders are appended as temporary invoice shop choices.
window.refreshSalesOrderShops=function(){
 const select=document.getElementById('shop-select');if(!select)return;const old=select.value;
 Array.from(select.options).filter(o=>o.dataset.orderShop==='1').forEach(o=>o.remove());
 const known=new Set(Array.from(select.options).map(o=>o.value));
 (typeof ordersList!=='undefined'?ordersList:[]).forEach(o=>{const name=String(o.customer||'').trim();if(name&&!known.has(name)){const option=new Option(name+' (New Order)',name);option.dataset.orderShop='1';select.add(option);known.add(name);}});
 if(known.has(old))select.value=old;
 document.querySelectorAll('.sales-item-row').forEach(row=>{if(typeof onSalesRowItemChange==='function')onSalesRowItemChange(row.id);});
};
document.addEventListener('DOMContentLoaded',()=>setTimeout(refreshSalesOrderShops,0));


// --- SALES RETURN QTY POPUP (Auto-syncs with Return & Damage) ---
window.openSalesReturnPopup = function(rowId) {
    const row = document.getElementById(rowId);
    const modal = document.getElementById('sales-return-modal');
    if (!row || !modal) return;

    const date = document.getElementById('sales-date')?.value || new Date().toISOString().split('T')[0];
    const shop = document.getElementById('shop-select')?.value || '';
    const product = row.querySelector('.s-prod-select')?.value || '';
    const size = row.querySelector('.s-size-select')?.value || 'Small';
    const currentRowBatch = row.querySelector('.s-batch-select')?.value || '';

    document.getElementById('srm-row-id').value = rowId;
    document.getElementById('srm-context-info').innerHTML = `<b>දිනය:</b> ${date} | <b>කඩය:</b> ${shop} | <b>භාණ්ඩය:</b> ${product}`;

    const batchSel = document.getElementById('srm-batch');
    batchSel.innerHTML = '';
    const seen = new Set();
    if (typeof stockHistory !== 'undefined' && Array.isArray(stockHistory)) {
        stockHistory.slice().reverse().forEach(h => {
            if (h && h.item === product && h.batchNo && !seen.has(h.batchNo)) {
                seen.add(h.batchNo);
                batchSel.add(new Option(h.batchNo, h.batchNo));
            }
        });
    }
    if (currentRowBatch) {
        if (!seen.has(currentRowBatch)) batchSel.add(new Option(currentRowBatch, currentRowBatch));
        batchSel.value = currentRowBatch;
    } else if (batchSel.options.length === 0) {
        batchSel.add(new Option('== Batch නොමැත ==', ''));
    }

    document.getElementById('srm-type').value = 'Return';
    document.getElementById('srm-refund-amount').value = '';
    document.getElementById('srm-qty-s').value = '0';
    document.getElementById('srm-qty-m').value = '0';
    document.getElementById('srm-qty-l').value = '0';
    document.getElementById('srm-qty-tray').value = '0';
    document.getElementById('srm-note').value = '';
    updateSalesReturnModalMode();

    modal.classList.remove('hidden');
};

window.closeSalesReturnModal = function() {
    const modal = document.getElementById('sales-return-modal');
    if (modal) modal.classList.add('hidden');
};

window.updateSalesReturnModalMode = function() {
    const type = document.getElementById('srm-type')?.value;
    const isRefund = type === 'Refund';
    const refWrap = document.getElementById('srm-refund-wrap');
    const qtyWrap = document.getElementById('srm-qty-wrap');
    if (refWrap) refWrap.classList.toggle('hidden', !isRefund);
    if (qtyWrap) qtyWrap.classList.toggle('hidden', isRefund);
};

window.saveSalesReturnModal = function() {
    const rowId = document.getElementById('srm-row-id').value;
    const row = document.getElementById(rowId);
    if (!row) { closeSalesReturnModal(); return; }

    const date = document.getElementById('sales-date')?.value || new Date().toISOString().split('T')[0];
    const shop = document.getElementById('shop-select')?.value || '';
    const product = row.querySelector('.s-prod-select')?.value || '';
    const size = row.querySelector('.s-size-select')?.value || 'Small';
    const batchNo = document.getElementById('srm-batch')?.value || '';
    const type = document.getElementById('srm-type')?.value || 'Return';
    const refundAmount = Number(document.getElementById('srm-refund-amount')?.value || 0);
    const s = parseInt(document.getElementById('srm-qty-s')?.value) || 0;
    const m = parseInt(document.getElementById('srm-qty-m')?.value) || 0;
    const l = parseInt(document.getElementById('srm-qty-l')?.value) || 0;
    const tray = parseInt(document.getElementById('srm-qty-tray')?.value) || 0;
    const note = (document.getElementById('srm-note')?.value || '').trim();

    if (type === 'Refund' && (!Number.isFinite(refundAmount) || refundAmount <= 0)) {
        alert('Refund මුදල නිවැරදිව ඇතුළත් කරන්න.');
        return;
    }
    if (type !== 'Refund' && (s + m + l + tray) <= 0) {
        alert('Return / Damage ප්‍රමාණයක් ඇතුළත් කරන්න.');
        return;
    }

    const record = {
        id: Date.now(),
        date,
        batchNo,
        shop,
        product,
        qty: { Small: s, Medium: m, Large: l, Tray: tray },
        type,
        refundAmount: type === 'Refund' ? refundAmount : 0,
        note: note || 'Sales Entry වෙතින්'
    };

    if (typeof returnDamageList !== 'undefined' && Array.isArray(returnDamageList)) {
        returnDamageList.push(record);
        localStorage.setItem('watalappan_return_damage', JSON.stringify(returnDamageList));
    } else {
        const list = JSON.parse(localStorage.getItem('watalappan_return_damage')) || [];
        list.push(record);
        localStorage.setItem('watalappan_return_damage', JSON.stringify(list));
    }

    if (typeof renderReturnDamageTable === 'function') renderReturnDamageTable();
    if (typeof renderStockOverview === 'function') renderStockOverview();

    if (type !== 'Refund') {
        row.dataset.linkedReturnId = String(record.id);
        const qtyMap = { Small: s, Medium: m, Large: l, Tray: tray };
        const matchedQty = qtyMap[size] || (s + m + l + tray);
        const retInput = row.querySelector('.s-ret');
        if (retInput) retInput.value = matchedQty;
        updateLiveTotal();
    }
    if (typeof renderDailyCashSummary === 'function') renderDailyCashSummary();
    if (typeof renderMonthlyPnL === 'function') renderMonthlyPnL();

    closeSalesReturnModal();
    alert('✅ Return / Damage සටහන ස්වයංක්‍රීයව Return & Damage කොටසට ඇතුළත් විය!');
};


window.printThermal58mm = function() {
    if (!lastCreatedBill) {
        alert('මුද්‍රණය කිරීමට බිලක් නොමැත.');
        return;
    }
    const b = lastCreatedBill;
    const inv = b.invoiceNo || ('#' + b.id);
    const itemsRows = (b.items || []).map(i => {
        const net = Math.max(0, (i.qty || 0) - (i.retQty || 0) - (i.freeQty || 0));
        const qStr = (i.qty === 0 && (i.trayQty || 0) > 0)
            ? `Tray:${i.trayQty}`
            : `${net}${(i.trayQty || 0) > 0 && i.size !== 'Tray' ? '+T:' + i.trayQty : ''}`;
        return `<tr>
            <td style="text-align:left;">${i.item} (${i.size[0]})</td>
            <td style="text-align:center;">${qStr}</td>
            <td style="text-align:right;">${Number(i.total || 0).toFixed(2)}</td>
        </tr>`;
    }).join('');

    const partialHtml = b.payment === 'Partial'
        ? `<div style="display:flex; justify-content:space-between; font-size:11px;"><span>Paid Cash:</span><span>Rs.${Number(b.paidAmount || 0).toFixed(2)}</span></div>
           <div style="display:flex; justify-content:space-between; font-size:11px; font-weight:bold;"><span>Credit Bal:</span><span>Rs.${Number(b.creditAmount || 0).toFixed(2)}</span></div>`
        : '';

    const w = window.open('', '_blank', 'width=320,height=600');
    if (!w) { alert('Print කිරීමට Popups Allow කරන්න.'); return; }
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Receipt ${inv}</title>
    <style>
        @page { size: 58mm auto; margin: 2mm; }
        body { width: 54mm; margin: 0 auto; font-family: monospace; font-size: 11px; color: #000; }
        h3 { text-align: center; margin: 4px 0; font-size: 13px; }
        hr { border: none; border-top: 1px dashed #000; margin: 4px 0; }
        table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
        th, td { padding: 2px 0; }
        .tot { display: flex; justify-content: space-between; font-size: 13px; font-weight: bold; margin-top: 4px; }
        @media print { .no-print { display: none; } }
    </style></head><body>
        <h3>SMART ENTERPRISE</h3>
        <div style="text-align:center; font-size:10px;">${inv}${b.billBookNo ? ' | Book #' + b.billBookNo : ''}</div>
        <hr>
        <div>Date: ${b.date} ${b.time || ''}</div>
        <div>Shop: ${b.shop}</div>
        <div>Pay : ${b.payment}</div>
        <hr>
        <table>
            <thead><tr><th style="text-align:left;">Item</th><th style="text-align:center;">Qty</th><th style="text-align:right;">Rs.</th></tr></thead>
            <tbody>${itemsRows}</tbody>
        </table>
        <hr>
        <div class="tot"><span>TOTAL:</span><span>Rs.${Number(b.total || 0).toFixed(2)}</span></div>
        ${partialHtml}
        <hr>
        <div style="text-align:center; font-size:10px; margin-top:6px;">Thank You!</div>
        <button class="no-print" onclick="window.print()" style="width:100%; margin-top:10px; padding:6px;">🖨️ Print 58mm</button>
    </body></html>`);
    w.document.close();
    w.focus();
};


window.reprintSaleById = function(id) {
    const sale = salesData.find(s => s.id === id);
    if (!sale) return;
    lastCreatedBill = sale;
    renderLiveBill(sale);
    document.getElementById('bill-preview-wrapper')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
};

window.shareSaleWAById = function(id) {
    const sale = salesData.find(s => s.id === id);
    if (!sale) return;
    lastCreatedBill = sale;
    shareBillWA();
};

window.repeatLastBillForShop = function() {
    const shop = document.getElementById('shop-select')?.value;
    if (!shop) {
        alert('කරුණාකර පළමුව කඩයක් තෝරන්න.');
        return;
    }
    const lastSale = salesData.slice().reverse().find(s => s.shop === shop && Array.isArray(s.items) && s.items.length > 0);
    if (!lastSale) {
        alert(`'${shop}' සඳහා පෙර අලෙවි බිලක් හමු නොවීය.`);
        return;
    }
    const container = document.getElementById('sales-items-container');
    if (!container) return;
    container.innerHTML = '';
    lastSale.items.forEach(it => {
        const avail = (typeof getAvailableBatchRecordsForSale === 'function')
            ? getAvailableBatchRecordsForSale(it.item, it.size, 0)
            : [];
        const autoBatch = avail.length > 0 ? avail[0].batchNo : '';
        addSalesItemRow({
            item: it.item,
            size: it.size,
            batchNo: autoBatch,
            qty: it.qty || 0,
            retQty: 0,
            freeQty: it.freeQty || 0,
            trayQty: it.trayQty || 0,
            note: ''
        }, autoBatch);
    });
    updateLiveTotal();
};
