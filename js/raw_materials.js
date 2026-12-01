let rawMaterialsList = JSON.parse(localStorage.getItem('watalappan_raw_materials')) || [];
let supplierBillsList = JSON.parse(localStorage.getItem('watalappan_supplier_bills')) || [];
let supplierPaymentsList = JSON.parse(localStorage.getItem('watalappan_supplier_payments')) || [];

function getRMToday() {
    if (typeof getLocalDateString === 'function') return getLocalDateString();
    return new Date().toISOString().split('T')[0];
}

// --- RAW MATERIALS INVENTORY ---
document.getElementById('raw-material-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('rm-name').value.trim();
    const unit = document.getElementById('rm-unit').value;
    const qty = parseFloat(document.getElementById('rm-qty').value) || 0;
    const minQty = parseFloat(document.getElementById('rm-min').value) || 0;
    const editId = document.getElementById('edit-rm-id').value;

    if (!name) return;

    const record = {
        id: editId ? parseInt(editId, 10) : Date.now(),
        name,
        unit,
        qty: Math.max(0, qty),
        minQty: Math.max(0, minQty)
    };

    if (editId) {
        const idx = rawMaterialsList.findIndex(r => r.id === parseInt(editId, 10));
        if (idx >= 0) rawMaterialsList[idx] = record;
    } else {
        rawMaterialsList.push(record);
    }

    localStorage.setItem('watalappan_raw_materials', JSON.stringify(rawMaterialsList));
    renderRawMaterialsTable();
    resetRawMaterialForm();
    alert('✅ අමුද්‍රව්‍ය විස්තර සුරැකුණා!');
});

window.resetRawMaterialForm = function() {
    if (document.getElementById('edit-rm-id')) document.getElementById('edit-rm-id').value = '';
    if (document.getElementById('rm-name')) document.getElementById('rm-name').value = '';
    if (document.getElementById('rm-qty')) document.getElementById('rm-qty').value = '0';
    if (document.getElementById('rm-min')) document.getElementById('rm-min').value = '5';
    if (document.getElementById('rm-form-title')) document.getElementById('rm-form-title').textContent = '🧱 අමුද්‍රව්‍ය තොග (Raw Materials)';
    if (document.getElementById('rm-submit-btn')) document.getElementById('rm-submit-btn').textContent = 'අමුද්‍රව්‍යය සුරකින්න';
    document.getElementById('rm-cancel-btn')?.classList.add('hidden');
};

window.adjustRawMaterialStock = function(id, deltaSign) {
    const item = rawMaterialsList.find(r => r.id === id);
    if (!item) return;
    const label = deltaSign > 0 ? 'එකතු කරන (+)' : 'භාවිතා කළ (-)';
    const valStr = prompt(`${item.name} (${item.unit}) — ${label} ප්‍රමාණය ඇතුළත් කරන්න:`);
    if (valStr === null) return;
    const val = parseFloat(valStr);
    if (!Number.isFinite(val) || val <= 0) {
        alert('වලංගු ධන සංඛ්‍යාවක් ඇතුළත් කරන්න.');
        return;
    }
    item.qty = Math.max(0, Number(item.qty || 0) + (deltaSign * val));
    localStorage.setItem('watalappan_raw_materials', JSON.stringify(rawMaterialsList));
    renderRawMaterialsTable();
};

window.editRawMaterial = function(id) {
    const item = rawMaterialsList.find(r => r.id === id);
    if (!item) return;
    document.getElementById('edit-rm-id').value = item.id;
    document.getElementById('rm-name').value = item.name;
    document.getElementById('rm-unit').value = item.unit || 'kg';
    document.getElementById('rm-qty').value = item.qty || 0;
    document.getElementById('rm-min').value = item.minQty || 0;
    document.getElementById('rm-form-title').textContent = '✏️ අමුද්‍රව්‍යය සංස්කරණය';
    document.getElementById('rm-submit-btn').textContent = 'වෙනස්කම් සුරකින්න';
    document.getElementById('rm-cancel-btn').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.deleteRawMaterial = function(id) {
    if (confirm('මෙම අමුද්‍රව්‍යය ඉවත් කිරීමට අවශ්‍යද?')) {
        rawMaterialsList = rawMaterialsList.filter(r => r.id !== id);
        localStorage.setItem('watalappan_raw_materials', JSON.stringify(rawMaterialsList));
        renderRawMaterialsTable();
    }
};

window.renderRawMaterialsTable = function() {
    const tbody = document.getElementById('raw-materials-body');
    if (!tbody) return;
    tbody.innerHTML = '';
    if (rawMaterialsList.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; color:gray;">අමුද්‍රව්‍ය කිසිවක් ඇතුළත් කර නැත.</td></tr>';
        return;
    }
    rawMaterialsList.forEach(rm => {
        const isLow = Number(rm.qty || 0) <= Number(rm.minQty || 0);
        tbody.innerHTML += `
            <tr>
                <td><b>${rm.name}</b>${isLow ? '<br><small style="color:#c62828; font-weight:700;">⚠️ තොග අඩුයි</small>' : ''}</td>
                <td style="font-weight:bold; color:${isLow ? '#c62828' : '#17845f'};">${Number(rm.qty || 0).toFixed(2)} ${rm.unit || ''}</td>
                <td>
                    <span class="edit-btn" style="background:#e8f5e9; color:#2e7d32;" onclick="adjustRawMaterialStock(${rm.id}, 1)">➕</span>
                    <span class="delete-btn" onclick="adjustRawMaterialStock(${rm.id}, -1)">➖</span>
                </td>
                <td>
                    <span class="edit-btn" onclick="editRawMaterial(${rm.id})">✏️</span>
                    <span class="delete-btn" onclick="deleteRawMaterial(${rm.id})">❌</span>
                </td>
            </tr>`;
    });
};

// --- SUPPLIERS & SUPPLIER CREDIT ---
function getSupplierBalances() {
    const map = {};
    supplierBillsList.forEach(b => {
        const name = String(b.supplier || '').trim();
        if (!name) return;
        if (!map[name]) map[name] = { credit: 0, paid: 0 };
        if (b.payment === 'Credit') map[name].credit += Number(b.amount || 0);
    });
    supplierPaymentsList.forEach(p => {
        const name = String(p.supplier || '').trim();
        if (!name) return;
        if (!map[name]) map[name] = { credit: 0, paid: 0 };
        map[name].paid += Number(p.amount || 0);
    });
    return map;
}

document.getElementById('supplier-bill-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const date = document.getElementById('sup-date').value;
    const supplier = document.getElementById('sup-name').value.trim();
    const item = document.getElementById('sup-item').value.trim();
    const amount = parseFloat(document.getElementById('sup-amount').value) || 0;
    const payment = document.getElementById('sup-payment').value;

    if (!supplier || !item || amount <= 0) {
        alert('සැපයුම් විස්තර නිවැරදිව ඇතුළත් කරන්න.');
        return;
    }

    supplierBillsList.push({ id: Date.now(), date, supplier, item, amount, payment });
    localStorage.setItem('watalappan_supplier_bills', JSON.stringify(supplierBillsList));

    document.getElementById('sup-name').value = '';
    document.getElementById('sup-item').value = '';
    document.getElementById('sup-amount').value = '';
    renderSupplierBalances();
    alert('✅ සැපයුම් බිල සටහන් කළා!');
});

document.getElementById('supplier-pay-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const date = document.getElementById('sup-pay-date').value;
    const supplier = document.getElementById('sup-pay-select').value;
    const amount = parseFloat(document.getElementById('sup-pay-amount').value) || 0;

    if (!supplier || amount <= 0) {
        alert('වලංගු සැපයුම්කරුවෙකු සහ මුදලක් ඇතුළත් කරන්න.');
        return;
    }

    supplierPaymentsList.push({ id: Date.now(), date, supplier, amount });
    localStorage.setItem('watalappan_supplier_payments', JSON.stringify(supplierPaymentsList));
    document.getElementById('sup-pay-amount').value = '';
    renderSupplierBalances();
    alert('✅ සැපයුම්කරු ගෙවීම සටහන් කළා!');
});

window.renderSupplierBalances = function() {
    const tbody = document.getElementById('supplier-balances-body');
    const sel = document.getElementById('sup-pay-select');
    if (!tbody) return;
    tbody.innerHTML = '';
    if (sel) sel.innerHTML = '';

    const balances = getSupplierBalances();
    let activeCount = 0;
    Object.entries(balances).forEach(([name, st]) => {
        const rem = Math.max(0, st.credit - st.paid);
        if (rem > 0.01) {
            activeCount++;
            tbody.innerHTML += `
                <tr>
                    <td><b>${name}</b></td>
                    <td>රු. ${st.credit.toFixed(2)}</td>
                    <td style="color:#17845f;">රු. ${st.paid.toFixed(2)}</td>
                    <td style="color:#c62828; font-weight:bold;">රු. ${rem.toFixed(2)}</td>
                </tr>`;
            if (sel) sel.add(new Option(`${name} (රු. ${rem.toFixed(2)})`, name));
        }
    });

    if (activeCount === 0) {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; color:gray;">ගෙවිය යුතු සැපයුම්කරු ණය නොමැත.</td></tr>';
        if (sel) sel.add(new Option('ගෙවිය යුතු ණය නැත', ''));
    }
};

document.addEventListener('DOMContentLoaded', () => {
    const today = getRMToday();
    if (document.getElementById('sup-date')) document.getElementById('sup-date').value = today;
    if (document.getElementById('sup-pay-date')) document.getElementById('sup-pay-date').value = today;
    renderRawMaterialsTable();
    renderSupplierBalances();
});
