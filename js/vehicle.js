let vehicleLoads = JSON.parse(localStorage.getItem('watalappan_vehicle_loads')) || [];

function getVehicleToday() {
    if (typeof getLocalDateString === 'function') return getLocalDateString();
    return new Date().toISOString().split('T')[0];
}

document.getElementById('vehicle-load-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const date = document.getElementById('veh-date').value;
    const route = (document.getElementById('veh-route')?.value || '').trim();
    const product = document.getElementById('veh-prod-select').value;
    const s = parseInt(document.getElementById('veh-qty-s').value) || 0;
    const m = parseInt(document.getElementById('veh-qty-m').value) || 0;
    const l = parseInt(document.getElementById('veh-qty-l').value) || 0;
    const tray = parseInt(document.getElementById('veh-qty-tray').value) || 0;
    const editId = document.getElementById('edit-veh-id').value;

    if (!date || !product) {
        alert('දිනය සහ භාණ්ඩය තෝරන්න.');
        return;
    }
    if (s + m + l + tray <= 0) {
        alert('වාහනයට පැටවූ ප්‍රමාණයක් ඇතුළත් කරන්න.');
        return;
    }

    const record = {
        id: editId ? parseInt(editId, 10) : Date.now(),
        date,
        route,
        product,
        qty: { Small: s, Medium: m, Large: l, Tray: tray }
    };

    if (editId) {
        const idx = vehicleLoads.findIndex(v => v.id === parseInt(editId, 10));
        if (idx >= 0) vehicleLoads[idx] = record;
    } else {
        vehicleLoads.push(record);
    }

    localStorage.setItem('watalappan_vehicle_loads', JSON.stringify(vehicleLoads));
    const reconDate = document.getElementById('veh-recon-date');
    if (reconDate) reconDate.value = date;
    renderVehicleHistory();
    renderVehicleReconciliation();
    resetVehicleForm();
    alert('✅ වාහන තොග සටහන සාර්ථකව සුරැකුණා!');
});

window.resetVehicleForm = function() {
    if (document.getElementById('edit-veh-id')) document.getElementById('edit-veh-id').value = '';
    if (document.getElementById('veh-date')) document.getElementById('veh-date').value = getVehicleToday();
    if (document.getElementById('veh-route')) document.getElementById('veh-route').value = '';
    ['veh-qty-s', 'veh-qty-m', 'veh-qty-l', 'veh-qty-tray'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '0';
    });
    const title = document.getElementById('veh-form-title');
    if (title) title.textContent = '🚚 වාහනයට තොග පැටවීම (Vehicle Loading)';
    const btn = document.getElementById('veh-submit-btn');
    if (btn) btn.textContent = 'වාහන තොගය සටහන් කරන්න';
    document.getElementById('veh-cancel-btn')?.classList.add('hidden');
};

window.renderVehicleHistory = function() {
    const tbody = document.getElementById('vehicle-history-body');
    if (!tbody) return;
    tbody.innerHTML = '';
    if (vehicleLoads.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:gray;">වාහන තොග සටහන් නොමැත.</td></tr>';
        return;
    }
    vehicleLoads.slice().reverse().forEach(v => {
        const q = v.qty || {};
        tbody.innerHTML += `
            <tr>
                <td>${v.date}</td>
                <td>${v.route || '-'}</td>
                <td><b>${v.product}</b></td>
                <td>S:${q.Small || 0} | M:${q.Medium || 0} | L:${q.Large || 0} | Tray:${q.Tray || 0}</td>
                <td>
                    <span class="edit-btn" onclick="editVehicleLoad(${v.id})">✏️</span>
                    <span class="delete-btn" onclick="deleteVehicleLoad(${v.id})">❌</span>
                </td>
            </tr>`;
    });
};

window.editVehicleLoad = function(id) {
    const v = vehicleLoads.find(x => x.id === id);
    if (!v) return;
    document.getElementById('edit-veh-id').value = v.id;
    document.getElementById('veh-date').value = v.date;
    document.getElementById('veh-route').value = v.route || '';
    document.getElementById('veh-prod-select').value = v.product;
    document.getElementById('veh-qty-s').value = v.qty?.Small || 0;
    document.getElementById('veh-qty-m').value = v.qty?.Medium || 0;
    document.getElementById('veh-qty-l').value = v.qty?.Large || 0;
    document.getElementById('veh-qty-tray').value = v.qty?.Tray || 0;
    document.getElementById('veh-form-title').textContent = '✏️ වාහන තොගය සංස්කරණය';
    document.getElementById('veh-submit-btn').textContent = 'වෙනස්කම් සුරකින්න';
    document.getElementById('veh-cancel-btn').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.deleteVehicleLoad = function(id) {
    if (confirm('මෙම වාහන තොග සටහන ඉවත් කිරීමට අවශ්‍යද?')) {
        vehicleLoads = vehicleLoads.filter(x => x.id !== id);
        localStorage.setItem('watalappan_vehicle_loads', JSON.stringify(vehicleLoads));
        renderVehicleHistory();
        renderVehicleReconciliation();
    }
};

window.renderVehicleReconciliation = function() {
    const tbody = document.getElementById('vehicle-recon-body');
    if (!tbody) return;
    const dateInput = document.getElementById('veh-recon-date');
    const today = getVehicleToday();
    if (dateInput && !dateInput.value) dateInput.value = today;
    const targetDate = dateInput ? dateInput.value : today;

    const loaded = {};
    const issued = {};
    const ensure = (map, p) => {
        if (!map[p]) map[p] = { Small: 0, Medium: 0, Large: 0, Tray: 0 };
        return map[p];
    };

    vehicleLoads.filter(v => v.date === targetDate).forEach(v => {
        const b = ensure(loaded, v.product);
        ['Small', 'Medium', 'Large', 'Tray'].forEach(sz => {
            b[sz] += parseInt(v.qty?.[sz]) || 0;
        });
    });

    (typeof salesData !== 'undefined' ? salesData : []).filter(s => s.date === targetDate).forEach(s => {
        (s.items || []).forEach(it => {
            if (!it || !it.item) return;
            const b = ensure(issued, it.item);
            const qty = parseInt(it.qty) || 0;
            const ret = parseInt(it.retQty) || 0;
            const tray = parseInt(it.trayQty) || 0;
            if (it.size && b[it.size] !== undefined) {
                b[it.size] += (qty + ret);
            }
            if ((it.size !== 'Tray' || qty === 0) && tray > 0) {
                b.Tray += tray;
            }
        });
    });

    const prods = Array.from(new Set([...Object.keys(loaded), ...Object.keys(issued)]));
    if (prods.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; color:gray;">මෙම දිනය සඳහා වාහන තොග හෝ අලෙවි සටහන් නොමැත.</td></tr>';
        return;
    }

    tbody.innerHTML = '';
    const fmt = (q) => `S:${q.Small} | M:${q.Medium} | L:${q.Large} | T:${q.Tray}`;
    prods.forEach(p => {
        const ld = loaded[p] || { Small: 0, Medium: 0, Large: 0, Tray: 0 };
        const isd = issued[p] || { Small: 0, Medium: 0, Large: 0, Tray: 0 };
        const rem = {
            Small: ld.Small - isd.Small,
            Medium: ld.Medium - isd.Medium,
            Large: ld.Large - isd.Large,
            Tray: ld.Tray - isd.Tray
        };
        const hasNeg = Object.values(rem).some(v => v < 0);
        tbody.innerHTML += `
            <tr>
                <td><b>${p}</b></td>
                <td>${fmt(ld)}</td>
                <td>${fmt(isd)}</td>
                <td style="font-weight:bold; color:${hasNeg ? '#c62828' : '#17845f'};">${fmt(rem)}</td>
            </tr>`;
    });
};

document.addEventListener('DOMContentLoaded', () => {
    const today = getVehicleToday();
    if (document.getElementById('veh-date')) document.getElementById('veh-date').value = today;
    if (document.getElementById('veh-recon-date')) document.getElementById('veh-recon-date').value = today;
    renderVehicleHistory();
    renderVehicleReconciliation();
});
