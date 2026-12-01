window.getSaleCreditAmount = function(s) {
    if (!s) return 0;
    if (s.payment === 'Credit') return Number(s.total || 0);
    if (s.payment === 'Partial') {
        if (s.creditAmount !== undefined && Number.isFinite(Number(s.creditAmount))) {
            return Math.max(0, Number(s.creditAmount));
        }
        return Math.max(0, Number(s.total || 0) - Number(s.paidAmount || 0));
    }
    return 0;
};

function getShopBalances() {
    let balances = {};

    salesData.forEach(s => {
        const cr = getSaleCreditAmount(s);
        if (cr > 0) {
            balances[s.shop] = (balances[s.shop] || 0) + cr;
        }
    });

    creditPayments.forEach(p => {
        if (balances[p.shop] !== undefined) {
            balances[p.shop] -= p.amount;
        }
    });

    return balances;
}

function renderCreditTable() {
    const tbody = document.getElementById('credit-table-body');
    const creditSelect = document.getElementById('credit-shop-select');
    const totalPendingEl = document.getElementById('credit-total-pending');
    const shopCountEl = document.getElementById('credit-shop-count');

    if(!tbody) return;
    tbody.innerHTML = '';
    if(creditSelect) creditSelect.innerHTML = '';

    const balances = getShopBalances();
    let totalPending = 0;
    let countActiveCreditShops = 0;

    Object.keys(balances).forEach(shop => {
        if (balances[shop] > 0.01) {
            countActiveCreditShops++;
            totalPending += balances[shop];

            const shopSales = salesData.filter(s => s.shop === shop && getSaleCreditAmount(s) > 0);
            const firstCreditDate = shopSales.length > 0 ? shopSales[0].date : '-';
            const totalCreditGiven = shopSales.reduce((acc, curr) => acc + getSaleCreditAmount(curr), 0);

            const shopPays = creditPayments.filter(p => p.shop === shop);
            const lastPayDate = shopPays.length > 0 ? shopPays[shopPays.length - 1].date : '-';
            const totalPaid = shopPays.reduce((acc, curr) => acc + curr.amount, 0);

            tbody.innerHTML += `
                <tr>
                    <td>${firstCreditDate}</td>
                    <td><span class="shop-ledger-link" title="සම්පූර්ණ ණය විස්තරය බලන්න" onclick="openShopLedger(${JSON.stringify(shop).replace(/"/g, '&quot;')})">${shop} 📒</span></td>
                    <td>රු. ${totalCreditGiven.toFixed(2)}</td>
                    <td>${lastPayDate}</td>
                    <td style="color:green; font-weight:bold;">රු. ${totalPaid.toFixed(2)}</td>
                    <td style="color:red; font-weight:bold;">රු. ${balances[shop].toFixed(2)}</td>
                    <td><button type="button" class="btn btn-secondary" style="padding:4px 8px; min-height:28px; font-size:0.72rem; background:#25D366;" onclick="sendCreditStatementWA(${JSON.stringify(shop).replace(/"/g, '&quot;')})">💬 WA</button></td>
                </tr>`;
            if(creditSelect) creditSelect.add(new Option(`${shop} (රු. ${balances[shop].toFixed(2)})`, shop));
        }
    });

    if(totalPendingEl) totalPendingEl.textContent = `රු. ${totalPending.toFixed(2)}`;
    if(shopCountEl) shopCountEl.textContent = countActiveCreditShops;

    if(countActiveCreditShops === 0 && creditSelect) {
        creditSelect.add(new Option("ණය ඇති කඩවල් නැත", ""));
    }
}

// 4. සම්පූර්ණ ණය ගෙවා ඉවර වන විට විස්තර සහිත පණිවිඩයක් ලබා දීම
document.getElementById('credit-payment-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const date = document.getElementById('credit-pay-date').value;
    const shop = document.getElementById('credit-shop-select').value;
    const amount = parseFloat(document.getElementById('credit-pay-amount').value) || 0;

    if(!shop) {
        alert("කරුණාකර ණය තිබෙන කඩයක් තෝරන්න!");
        return;
    }

    const balances = getShopBalances();
    const currentDebt = balances[shop] || 0;

    if (!Number.isFinite(amount) || amount <= 0 || amount > currentDebt + 0.001) { alert("Enter a positive payment no greater than outstanding debt."); return; }
    creditPayments.push({ id: Date.now(), date, shop, amount });
    localStorage.setItem('watalappan_credit_payments', JSON.stringify(creditPayments));

    renderCreditTable();
    updateFilteredAnalytics();
    if (typeof renderDailyCashSummary === 'function') renderDailyCashSummary();
    if (typeof updateNotificationsBell === 'function') updateNotificationsBell();
    document.getElementById('credit-pay-amount').value = '';

    if (amount >= currentDebt) {
        const remainingChange = (amount - currentDebt).toFixed(2);
        alert(`🎉 සුබ ආරංචියක්!\n\n'${shop}' කඩයේ සියලුම ණය මුදල (රු. ${currentDebt.toFixed(2)}) සම්පූර්ණයෙන්ම ගෙවා අවසන් කර ඇත.\n\nඑම කඩය ක්‍රියාකාරී ණය ලැයිස්තුවෙන් ඉවත් කරන ලදී.${remainingChange > 0 ? '\nඅතිරේක ගෙවීම: රු. ' + remainingChange : ''}`);
    } else {
        const remainingDebt = (currentDebt - amount).toFixed(2);
        alert(`✅ රු. ${amount.toFixed(2)} ක ණය පියවීම සාර්ථකව සටහන් කළා!\n\n'${shop}' කඩයේ ඉතිරි ණය ශේෂය: රු. ${remainingDebt}`);
    }
});

document.addEventListener("DOMContentLoaded", () => {
    document.getElementById('credit-pay-date').value = new Date().toISOString().split('T')[0];
    renderCreditTable();
});

window.sendCreditStatementWA = function(shopName) {
    const balances = getShopBalances();
    const remaining = Number(balances[shopName] || 0);
    const shopSales = salesData.filter(s => s.shop === shopName && getSaleCreditAmount(s) > 0);
    const totalCredit = shopSales.reduce((acc, s) => acc + getSaleCreditAmount(s), 0);
    const shopPays = creditPayments.filter(p => p.shop === shopName);
    const totalPaid = shopPays.reduce((acc, p) => acc + Number(p.amount || 0), 0);
    let dueDate = '';
    try {
        const dues = JSON.parse(localStorage.getItem('erp4_dues') || '{}');
        dueDate = dues[shopName] || '';
    } catch (_) {}

    let msg = `*SMART ENTERPRISE - ණය ප්‍රකාශය (Credit Statement)*\n`;
    msg += `කඩය: *${shopName}*\n`;
    msg += `දිනය: ${new Date().toISOString().split('T')[0]}\n`;
    msg += `---\n`;
    msg += `මුළු ණය මුදල: රු. ${totalCredit.toFixed(2)}\n`;
    msg += `ගෙවූ මුළු මුදල: රු. ${totalPaid.toFixed(2)}\n`;
    msg += `*ඉතිරි ණය ශේෂය: රු. ${remaining.toFixed(2)}*\n`;
    if (dueDate) msg += `ගෙවිය යුතු දිනය: ${dueDate}\n`;
    msg += `ස්තූතියි!`;

    const waPhone = (typeof getContactPhoneForShop === 'function') ? getContactPhoneForShop(shopName, true) : '';
    const url = waPhone
        ? `https://api.whatsapp.com/send?phone=${waPhone}&text=${encodeURIComponent(msg)}`
        : `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank');
};


window.openShopLedger = function(shopName) {
    const modal = document.getElementById('shop-ledger-modal');
    const titleEl = document.getElementById('ledger-modal-title');
    const sumEl = document.getElementById('ledger-modal-summary');
    const tbody = document.getElementById('ledger-modal-body');
    if (!modal || !tbody) return;

    titleEl.textContent = `📒 ${shopName} — ණය ගිණුම් විස්තරය`;

    const entries = [];
    salesData.forEach(s => {
        if (s.shop !== shopName) return;
        const cr = getSaleCreditAmount(s);
        if (cr > 0) {
            entries.push({
                date: s.date || '',
                ts: s.id || 0,
                desc: `බිල ${s.invoiceNo || '#' + s.id}${s.billBookNo ? ' (Book #' + s.billBookNo + ')' : ''}${s.payment === 'Partial' ? ' [භාගික]' : ''}`,
                credit: cr,
                paid: 0
            });
        }
    });

    creditPayments.forEach(p => {
        if (p.shop !== shopName) return;
        entries.push({
            date: p.date || '',
            ts: p.id || 0,
            desc: 'ණය පියවීම (Payment)',
            credit: 0,
            paid: Number(p.amount || 0)
        });
    });

    entries.sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.ts - b.ts));

    let running = 0;
    let totalCr = 0;
    let totalPd = 0;
    tbody.innerHTML = '';
    entries.forEach(e => {
        totalCr += e.credit;
        totalPd += e.paid;
        running += (e.credit - e.paid);
        tbody.innerHTML += `
            <tr>
                <td>${e.date}</td>
                <td>${e.desc}</td>
                <td style="color:#c62828;">${e.credit > 0 ? 'රු. ' + e.credit.toFixed(2) : '-'}</td>
                <td style="color:#17845f;">${e.paid > 0 ? 'රු. ' + e.paid.toFixed(2) : '-'}</td>
                <td style="font-weight:bold;">රු. ${running.toFixed(2)}</td>
            </tr>`;
    });

    if (entries.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:gray;">ගනුදෙනු සටහන් නොමැත.</td></tr>';
    }

    sumEl.innerHTML = `<b>මුළු ණය:</b> රු. ${totalCr.toFixed(2)} | <b>මුළු ගෙවූ:</b> <span style="color:#17845f;">රු. ${totalPd.toFixed(2)}</span> | <b>ඉතිරි ශේෂය:</b> <span style="color:#c62828; font-weight:bold;">රු. ${Math.max(0, running).toFixed(2)}</span>`;
    modal.classList.remove('hidden');
};

window.closeShopLedger = function() {
    document.getElementById('shop-ledger-modal')?.classList.add('hidden');
};
