function renderMonthlyPnL() {
    const container = document.getElementById('pnl-report-container');
    if (!container) return;
    const selectedProd = document.getElementById('pnl-product-filter-select')?.value || 'ALL';
    const now = new Date();
    const monthEl = document.getElementById('pnl-month-select');
    const month = (monthEl && monthEl.value) ? monthEl.value : getLocalDateString(now).slice(0, 7);
    const [selY, selM] = month.split('-').map(Number);
    const baseDate = (!isNaN(selY) && !isNaN(selM)) ? new Date(selY, selM - 1, 1) : now;
    const refundsAll = (typeof returnDamageList !== 'undefined' ? returnDamageList : JSON.parse(localStorage.getItem('watalappan_return_damage') || '[]'));

    const calcMonthStats = (mStr) => {
        let rev = 0;
        salesData.filter(s => String(s.date || '').startsWith(mStr)).forEach(s => {
            if (selectedProd === 'ALL') {
                rev += Number(s.total || 0);
            } else {
                (s.items || []).forEach(i => {
                    if (i.item === selectedProd) rev += Number(i.total || 0);
                });
            }
        });
        const ref = refundsAll
            .filter(r => r.type === 'Refund' && String(r.date || '').startsWith(mStr) && (selectedProd === 'ALL' || r.product === selectedProd))
            .reduce((n, r) => n + Number(r.refundAmount || 0), 0);
        const exp = expenses
            .filter(e => String(e.date || '').startsWith(mStr))
            .reduce((n, e) => n + Number(e.amount || 0), 0);
        const netRev = Math.max(0, rev - ref);
        return { month: mStr, revenue: netRev, expenses: exp, balance: netRev - exp };
    };

    const curr = calcMonthStats(month);

    // Last 6 months comparative data
    const months6 = [];
    for (let i = 5; i >= 0; i--) {
        const d = new Date(baseDate.getFullYear(), baseDate.getMonth() - i, 1);
        const mStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        months6.push(calcMonthStats(mStr));
    }

    // Product-wise revenue for current month
    const prodRevMap = {};
    salesData.filter(s => String(s.date || '').startsWith(month)).forEach(s => {
        (s.items || []).forEach(i => {
            if (selectedProd !== 'ALL' && i.item !== selectedProd) return;
            prodRevMap[i.item] = (prodRevMap[i.item] || 0) + Number(i.total || 0);
        });
    });
    const prodEntries = Object.entries(prodRevMap).sort((a, b) => b[1] - a[1]);
    const maxProdRev = Math.max(1, ...prodEntries.map(e => e[1]));

    // Expense breakdown for current month
    const expMap = {};
    expenses.filter(e => String(e.date || '').startsWith(month)).forEach(e => {
        const k = (e.category || e.desc || 'වෙනත් (Other)').trim();
        expMap[k] = (expMap[k] || 0) + Number(e.amount || 0);
    });
    const expEntries = Object.entries(expMap).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const totalExpMonth = Math.max(1, curr.expenses);

    // Build 6-month comparative SVG bar chart
    const maxVal6 = Math.max(1, ...months6.map(x => Math.max(x.revenue, x.expenses, Math.abs(x.balance))));
    const svgW = 540, svgH = 210, padL = 45, padB = 30, chartH = 150;
    const groupW = (svgW - padL - 15) / months6.length;
    let barsSvg = '';
    months6.forEach((m, idx) => {
        const gx = padL + idx * groupW + 8;
        const bw = Math.max(10, (groupW - 24) / 3);
        const hRev = Math.round((m.revenue / maxVal6) * chartH);
        const hExp = Math.round((m.expenses / maxVal6) * chartH);
        const hBal = Math.round((Math.max(0, m.balance) / maxVal6) * chartH);
        barsSvg += `
            <rect x="${gx}" y="${chartH - hRev + 15}" width="${bw}" height="${hRev}" fill="#17845f" rx="3"><title>${m.month} ආදායම: රු. ${m.revenue.toFixed(2)}</title></rect>
            <rect x="${gx + bw + 3}" y="${chartH - hExp + 15}" width="${bw}" height="${hExp}" fill="#c94646" rx="3"><title>${m.month} වියදම: රු. ${m.expenses.toFixed(2)}</title></rect>
            <rect x="${gx + (bw + 3) * 2}" y="${chartH - hBal + 15}" width="${bw}" height="${hBal}" fill="#2c78a4" rx="3"><title>${m.month} ශුද්ධ ඉතිරිය: රු. ${m.balance.toFixed(2)}</title></rect>
            <text x="${gx + bw * 1.5}" y="${svgH - 8}" font-size="10" fill="#555" text-anchor="middle">${m.month.slice(2)}</text>
        `;
    });

    const prodBarsHtml = prodEntries.length
        ? prodEntries.map(([p, v]) => {
            const pct = Math.min(100, (v / maxProdRev) * 100).toFixed(1);
            return `<div style="margin-bottom:8px;">
                <div style="display:flex; justify-content:space-between; font-size:0.8rem; margin-bottom:3px;">
                    <b>${p}</b><span>රු. ${v.toFixed(2)}</span>
                </div>
                <div class="pnl-bar-track">
                    <div style="width:${pct}%; background:linear-gradient(90deg,#17845f,#2c78a4); height:100%;"></div>
                </div>
            </div>`;
        }).join('')
        : '<p style="font-size:0.8rem; color:gray;">මෙම මාසයේ අලෙවි දත්ත නොමැත.</p>';

    const expBarsHtml = expEntries.length
        ? expEntries.map(([k, v]) => {
            const pct = Math.min(100, (v / totalExpMonth) * 100).toFixed(1);
            return `<div style="margin-bottom:8px;">
                <div style="display:flex; justify-content:space-between; font-size:0.8rem; margin-bottom:3px;">
                    <b>${k}</b><span>රු. ${v.toFixed(2)} (${pct}%)</span>
                </div>
                <div class="pnl-bar-track-exp">
                    <div style="width:${pct}%; background:#c94646; height:100%;"></div>
                </div>
            </div>`;
        }).join('')
        : '<p style="font-size:0.8rem; color:gray;">මෙම මාසයේ වියදම් සටහන් නොමැත.</p>';

    container.innerHTML = `
      <h4>${month} — මාසික P&L සාරාංශය ${selectedProd !== 'ALL' ? '(' + selectedProd + ')' : ''}</h4>
      <table>
        <tr><th>විකුණුම් ආදායම (Sales Revenue)</th><td style="color:#17845f; font-weight:bold;">රු. ${curr.revenue.toFixed(2)}</td></tr>
        <tr><th>සටහන් කළ වියදම් (Recorded Expenses)</th><td style="color:#c94646; font-weight:bold;">රු. ${curr.expenses.toFixed(2)}</td></tr>
        <tr><th>ශුද්ධ ඉතිරිය (Revenue - Expenses)</th><td style="color:#2c78a4; font-weight:bold;">රු. ${curr.balance.toFixed(2)}</td></tr>
      </table>

      <div class="pnl-chart-card" style="margin-top:16px;">
        <h4 style="margin-bottom:8px;">📊 පසුගිය මාස 6 සංසන්දනාත්මක ප්‍රස්තාරය (ආදායම vs වියදම vs ඉතිරිය)</h4>
        <div style="display:flex; gap:12px; font-size:0.75rem; margin-bottom:6px; flex-wrap:wrap;">
            <span><b style="color:#17845f;">■</b> ආදායම</span>
            <span><b style="color:#c94646;">■</b> වියදම</span>
            <span><b style="color:#2c78a4;">■</b> ශුද්ධ ඉතිරිය</span>
        </div>
        <div style="overflow-x:auto;">
            <svg viewBox="0 0 ${svgW} ${svgH}" style="width:100%; max-width:560px; height:auto; display:block;">
                <line x1="${padL}" y1="15" x2="${padL}" y2="${chartH + 15}" stroke="#cbd5e1" stroke-width="1"/>
                <line x1="${padL}" y1="${chartH + 15}" x2="${svgW - 10}" y2="${chartH + 15}" stroke="#cbd5e1" stroke-width="1"/>
                <text x="${padL - 5}" y="22" font-size="9" fill="#64748b" text-anchor="end">${Math.round(maxVal6)}</text>
                <text x="${padL - 5}" y="${chartH + 15}" font-size="9" fill="#64748b" text-anchor="end">0</text>
                ${barsSvg}
            </svg>
        </div>
      </div>

      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(240px, 1fr)); gap:12px; margin-top:14px;">
        <div class="pnl-chart-card">
            <h4 style="margin-bottom:10px;">🥧 භාණ්ඩ අනුව ආදායම් සංසන්දනය (${month})</h4>
            ${prodBarsHtml}
        </div>
        <div class="pnl-chart-card">
            <h4 style="margin-bottom:10px;">💸 වියදම් බෙදී යාම (${month})</h4>
            ${expBarsHtml}
        </div>
      </div>
      <p style="font-size:12px;color:#856404; margin-top:10px;">සටහන: මෙය සටහන් කළ ආදායම් හා වියදම් මත පදනම් වූ මාසික මුදල් ප්‍රවාහ සාරාංශයකි.</p>`;
}

// 6. කඩවල් සහ ලාභ විශ්ලේෂණය (Filter අනුව නිවැරදි දත්ත ලබා දීම)
function isDateInAnalyticsTimeFrame(dateStr, timeFrame, currDate = new Date()) {
    if (!dateStr) return false;

    const parts = String(dateStr).split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return false;

    const itemDate = new Date(parts[0], parts[1] - 1, parts[2]);
    const currentDay = new Date(currDate.getFullYear(), currDate.getMonth(), currDate.getDate());

    // Priority: if daily or weekly is explicitly selected in කාල සීමාව
    if (timeFrame === 'daily') {
        return itemDate.getTime() === currentDay.getTime();
    }
    if (timeFrame === 'weekly') {
        const diffDays = (currentDay - itemDate) / (1000 * 60 * 60 * 24);
        return diffDays >= 0 && diffDays <= 7;
    }

    // Otherwise filter by selected Year and Month (with Month = NONE showing the entire year)
    const selectedYear = document.getElementById('filter-year')?.value || String(currentDay.getFullYear());
    const selectedMonth = document.getElementById('filter-month-only')?.value || 'NONE';

    if (String(itemDate.getFullYear()) !== String(selectedYear)) {
        return false;
    }
    if (selectedMonth !== 'NONE') {
        const itemMonth = String(parts[1]).padStart(2, '0');
        return itemMonth === selectedMonth;
    }
    return true;
}

function updateFilteredAnalytics() {
    const selectedShop = document.getElementById('filter-shop-select') ? document.getElementById('filter-shop-select').value : 'ALL';
    const selectedProd = document.getElementById('filter-product-select') ? document.getElementById('filter-product-select').value : 'ALL';
    const timeFrame = document.getElementById('filter-time-select') ? document.getElementById('filter-time-select').value : 'daily';
    const currDate = new Date();

    let soldQty = 0;
    const refunds=(typeof returnDamageList!=='undefined'?returnDamageList:JSON.parse(localStorage.getItem('watalappan_return_damage')||'[]'));
    const refunded=refunds.filter(r=>r.type==='Refund' && (selectedShop==='ALL'||r.shop===selectedShop) && selectedProd==='ALL' && isDateInAnalyticsTimeFrame(r.date,timeFrame,currDate)).reduce((n,r)=>n+Number(r.refundAmount||0),0);
    let totalIncome = 0;
    let returnQty = 0;
    let returnLoss = 0;
    let creditSalesInFilter = 0;

    salesData.forEach(s => {
        // Shop Filter
        if (selectedShop !== 'ALL' && s.shop !== selectedShop) return;

        // Time Filter
        if (!isDateInAnalyticsTimeFrame(s.date, timeFrame, currDate)) return;

        // Calculate Items
        (s.items || []).forEach(i => {
            if (selectedProd !== 'ALL' && i.item !== selectedProd) return;
            soldQty += Number(i.qty || 0);
            returnQty += Number(i.retQty || 0);
            returnLoss += Number(i.retQty || 0) * Number(i.unitPrice || 0);
            totalIncome += Number(i.total || 0);
        });

        // Credit payments are not allocated product-by-product, so outstanding credit is
        // shown only when the product filter is ALL (same behavior as before, now net of payments).
        if (selectedProd === 'ALL') {
            const crAmt = (typeof getSaleCreditAmount === 'function')
                ? getSaleCreditAmount(s)
                : (s.payment === 'Credit' ? Number(s.total || 0) : 0);
            creditSalesInFilter += crAmt;
        }
    });

    // Apply the SAME time filter to expenses. Expenses do not have shop/product fields,
    // therefore only their date can be filtered safely without inventing an allocation rule.
    const totalExp = expenses.reduce((sum, ex) => {
        if (!isDateInAnalyticsTimeFrame(ex.date, timeFrame, currDate)) return sum;
        return sum + Number(ex.amount || 0);
    }, 0);

    // Reflect recorded credit payments in the outstanding value for the selected shop/time range.
    let outstandingCredit = 0;
    if (selectedProd === 'ALL') {
        const paidInFilter = creditPayments.reduce((sum, p) => {
            if (selectedShop !== 'ALL' && p.shop !== selectedShop) return sum;
            if (!isDateInAnalyticsTimeFrame(p.date, timeFrame, currDate)) return sum;
            return sum + Number(p.amount || 0);
        }, 0);
        outstandingCredit = Math.max(0, creditSalesInFilter - paidInFilter);
    }

    const elSold = document.getElementById('f-sold-qty');
    const elIncome = document.getElementById('f-total-income');
    const elReturn = document.getElementById('f-return-qty');
    const elReturnLoss = document.getElementById('f-return-loss');
    const elCredit = document.getElementById('f-total-outstanding');
    const elNet = document.getElementById('f-net-profit');

    if(elSold) elSold.textContent = soldQty;
    if(elIncome) elIncome.textContent = `රු. ${(totalIncome-refunded).toFixed(2)}`;
    if(elReturn) elReturn.textContent = returnQty;
    if(elReturnLoss) elReturnLoss.textContent = `අලාභය: රු. ${returnLoss.toFixed(2)}`;
    if(elCredit) elCredit.textContent = `රු. ${outstandingCredit.toFixed(2)}`;
    if(elNet) elNet.textContent = `රු. ${(totalIncome - refunded - totalExp).toFixed(2)}`;
}

function renderExpiryAlerts() {
    const tbody = document.getElementById('expiry-alerts-body');
    if(!tbody) return;
    tbody.innerHTML = '';
    const today = new Date();

    stockHistory.forEach(s => {
        if(s.expDate) {
            const exp = new Date(s.expDate);
            const diffDays = Math.ceil((exp - today) / (1000 * 60 * 60 * 24));
            
            let color = '#2e7d32'; // Green
            if (diffDays <= 3) color = '#c62828'; // Red
            else if (diffDays <= 7) color = '#ef6c00'; // Orange

            tbody.innerHTML += `
                <tr style="color: ${color}; font-weight: bold;">
                    <td>${s.batchNo || '-'}</td>
                    <td>${s.item}</td>
                    <td>${s.expDate}</td>
                    <td>${diffDays <= 0 ? 'කල් ඉකුත් වී ඇත' : diffDays + ' දින'}</td>
                </tr>
            `;
        }
    });
}

function renderUpcomingOrdersInAnalytics() {
    const container = document.getElementById('analytics-upcoming-orders');
    if(!container) return;
    const orders = JSON.parse(localStorage.getItem('watalappan_orders')) || [];
    const today = new Date().toISOString().split('T')[0];

    const upcoming = orders.filter(o => o.reqDate >= today).sort((a, b) => new Date(a.reqDate) - new Date(b.reqDate));

    if(upcoming.length === 0) {
        container.innerHTML = `<small style="color:gray;">ළඟ එන ඇණවුම් නොමැත.</small>`;
        return;
    }

    let cardsHtml = '';
    upcoming.slice(0, 3).forEach(o => {
        cardsHtml += `
            <div style="padding:8px; border-radius:6px; margin-top:5px; font-size:0.85rem;">
                <b>📅 ${o.reqDate}</b> - ${o.customer} (${o.product}) | Phone: ${o.phone || '-'} | S:${o.qty.Small} M:${o.qty.Medium} L:${o.qty.Large} Tray:${o.qty.Tray}
            </div>`;
    });
    container.innerHTML = cardsHtml;
}

['filter-shop-select', 'filter-product-select'].forEach(id => {
    const el = document.getElementById(id);
    if(el) el.addEventListener('change', updateFilteredAnalytics);
});
function setupAnalyticsPeriod(){
 const time=document.getElementById('filter-time-select'),monthOnly=document.getElementById('filter-month-only'),year=document.getElementById('filter-year');
 if(!time||!monthOnly||!year)return;
 const now=new Date();
 for(let y=now.getFullYear()+1;y>=2000;y--)year.add(new Option(String(y),String(y)));
 year.value=String(now.getFullYear());
 monthOnly.value=String(now.getMonth()+1).padStart(2,'0');
 time.value='NONE';

 year.addEventListener('change', () => {
     time.value = 'NONE';
     updateFilteredAnalytics();
 });
 monthOnly.addEventListener('change', () => {
     time.value = 'NONE';
     updateFilteredAnalytics();
 });
 time.addEventListener('change', () => {
     updateFilteredAnalytics();
 });
 updateFilteredAnalytics();
}
document.addEventListener('DOMContentLoaded',setupAnalyticsPeriod);

document.addEventListener('DOMContentLoaded', () => {
    const pnlSel = document.getElementById('pnl-product-filter-select');
    if (pnlSel) pnlSel.addEventListener('change', renderMonthlyPnL);
});


window.renderDailyCashSummary = function() {
    const dateInput = document.getElementById('daily-cash-date');
    const today = getLocalDateString();
    if (dateInput && !dateInput.value) dateInput.value = today;
    const targetDate = dateInput ? dateInput.value : today;

    let cashSales = 0;
    let creditSales = 0;
    salesData.forEach(s => {
        if (s.date !== targetDate) return;
        if (s.payment === 'Credit') {
            creditSales += Number(s.total || 0);
        } else if (s.payment === 'Partial') {
            cashSales += Number(s.paidAmount || 0);
            creditSales += Number(s.creditAmount !== undefined ? s.creditAmount : Math.max(0, Number(s.total || 0) - Number(s.paidAmount || 0)));
        } else {
            cashSales += Number(s.total || 0);
        }
    });

    const creditCollected = creditPayments
        .filter(p => p.date === targetDate)
        .reduce((sum, p) => sum + Number(p.amount || 0), 0);

    const dayExpenses = expenses
        .filter(e => e.date === targetDate)
        .reduce((sum, e) => sum + Number(e.amount || 0), 0);

    const refundsList = (typeof returnDamageList !== 'undefined' ? returnDamageList : JSON.parse(localStorage.getItem('watalappan_return_damage') || '[]'));
    const dayRefunds = refundsList
        .filter(r => r.type === 'Refund' && r.date === targetDate)
        .reduce((sum, r) => sum + Number(r.refundAmount || 0), 0);

    const outTotal = dayExpenses + dayRefunds;
    const cashInHand = cashSales + creditCollected - outTotal;

    const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = `රු. ${val.toFixed(2)}`; };
    setTxt('dc-cash-sales', cashSales);
    setTxt('dc-credit-sales', creditSales);
    setTxt('dc-credit-collected', creditCollected);
    setTxt('dc-expenses-refunds', outTotal);
    setTxt('dc-cash-in-hand', cashInHand);
};

window.updateNotificationsBell = function() {
    const badge = document.getElementById('notif-badge');
    const listEl = document.getElementById('notif-list');
    if (!badge || !listEl) return;

    const items = [];
    const todayStr = getLocalDateString();
    const todayMs = new Date(todayStr + 'T12:00:00').getTime();
    const threshold = Math.max(0, Number(JSON.parse(localStorage.getItem('erp4_threshold') || '10')) || 10);

    // 1. Expiring / Low Stock Batches
    if (typeof buildBatchStockState === 'function') {
        const state = buildBatchStockState();
        Object.entries(state).forEach(([prod, batches]) => {
            Object.values(batches).forEach(b => {
                const rem = ['Small', 'Medium', 'Large', 'Tray'].reduce((n, z) => n + Math.max(0, parseInt(b.qty?.[z]) || 0), 0);
                if (rem <= 0) return;
                if (b.expDate) {
                    const diffDays = Math.ceil((new Date(b.expDate + 'T12:00:00').getTime() - todayMs) / 86400000);
                    if (diffDays <= 0) {
                        items.push({ color: '#c62828', text: `⛔ කල් ඉකුත්: ${prod} (${b.batchNo || '-'}) — ඉතිරි ${rem}` });
                    } else if (diffDays <= 7) {
                        items.push({ color: '#ef6c00', text: `⚠️ Expire වේ: ${prod} (${b.batchNo || '-'}) — දින ${diffDays}` });
                    }
                }
                if (rem <= threshold) {
                    items.push({ color: '#1565c0', text: `📦 තොග අඩුයි: ${prod} (${b.batchNo || '-'}) — ඉතිරි ${rem}` });
                }
            });
        });
    }

    // 2. Upcoming Orders (today to next 3 days)
    const orders = (typeof ordersList !== 'undefined' ? ordersList : JSON.parse(localStorage.getItem('watalappan_orders') || '[]'));
    orders.forEach(o => {
        if (!o.reqDate) return;
        const diffDays = Math.ceil((new Date(o.reqDate + 'T12:00:00').getTime() - todayMs) / 86400000);
        if (diffDays >= 0 && diffDays <= 3) {
            items.push({ color: '#2e7d32', text: `📋 Order: ${o.customer} (${o.product}) — ${o.reqDate}` });
        }
    });

    // 3. Overdue Credit Shops
    if (typeof getShopBalances === 'function') {
        let dues = {};
        try { dues = JSON.parse(localStorage.getItem('erp4_dues') || '{}'); } catch (_) {}
        const balances = getShopBalances();
        Object.entries(balances).forEach(([shop, bal]) => {
            if (Number(bal) > 0.01 && dues[shop] && dues[shop] < todayStr) {
                items.push({ color: '#b71c1c', text: `💳 ණය පමාව: ${shop} — රු. ${Number(bal).toFixed(2)} (Due: ${dues[shop]})` });
            }
        });
    }

    // 4. 7-Day Backup Reminder
    const lastBackupStr = localStorage.getItem('erp4_lastBackup') || '';
    if (!lastBackupStr) {
        items.push({ color: '#6a1b9a', text: '💾 Backup මතක් කිරීම: තවම JSON Backup එකක් ගෙන නැත. දත්ත ආරක්ෂාවට Backup ගන්න.' });
    } else {
        const lastMs = new Date(lastBackupStr).getTime();
        if (!isNaN(lastMs)) {
            const daysSince = Math.floor((Date.now() - lastMs) / 86400000);
            if (daysSince >= 7) {
                items.push({ color: '#6a1b9a', text: `💾 Backup මතක් කිරීම: අවසන් Backup එකෙන් දින ${daysSince}ක් ගතවී ඇත.` });
            }
        }
    }

    if (items.length === 0) {
        badge.classList.add('hidden');
        listEl.innerHTML = '<div style="color:gray; padding:6px;">දැනට විශේෂ දැනුම්දීම් කිසිවක් නැත.</div>';
    } else {
        badge.textContent = items.length > 99 ? '99+' : String(items.length);
        badge.classList.remove('hidden');
        listEl.innerHTML = items.slice(0, 20).map(it =>
            `<div style="padding:7px 8px; margin-bottom:5px; border-left:3px solid ${it.color}; background:var(--surface-soft); color:var(--text-color); border-radius:6px; line-height:1.35; font-weight:600;">${it.text}</div>`
        ).join('');
    }
};

window.toggleNotificationsMenu = function() {
    const menu = document.getElementById('notif-menu');
    if (!menu) return;
    if (menu.classList.contains('hidden')) updateNotificationsBell();
    menu.classList.toggle('hidden');
};

document.addEventListener('click', (e) => {
    const menu = document.getElementById('notif-menu');
    if (menu && !e.target.closest('.notif-dropdown') && !e.target.closest('#notif-menu')) menu.classList.add('hidden');
});

document.addEventListener('DOMContentLoaded', () => {
    const pnlMonth = document.getElementById('pnl-month-select');
    if (pnlMonth) {
        pnlMonth.value = getLocalDateString().slice(0, 7);
        pnlMonth.addEventListener('change', renderMonthlyPnL);
    }
    renderDailyCashSummary();
    updateNotificationsBell();
});


window.renderShopPerformance = function() {
    const inactiveEl = document.getElementById('perf-inactive-shops');
    const topEl = document.getElementById('perf-top-shops');
    const retEl = document.getElementById('perf-return-shops');
    if (!inactiveEl || !topEl || !retEl) return;

    const daysLimit = parseInt(document.getElementById('inactive-days-select')?.value, 10) || 14;
    const todayStr = getLocalDateString();
    const todayMs = new Date(todayStr + 'T12:00:00').getTime();
    const thisMonth = todayStr.slice(0, 7);

    // Last sale date per shop
    const lastSaleByShop = {};
    const monthRevByShop = {};
    const monthRetByShop = {};

    salesData.forEach(s => {
        if (!s || !s.shop) return;
        if (s.date && (!lastSaleByShop[s.shop] || s.date > lastSaleByShop[s.shop])) {
            lastSaleByShop[s.shop] = s.date;
        }
        if (String(s.date || '').startsWith(thisMonth)) {
            monthRevByShop[s.shop] = (monthRevByShop[s.shop] || 0) + Number(s.total || 0);
            const rQty = (s.items || []).reduce((n, i) => n + (parseInt(i.retQty) || 0), 0);
            if (rQty > 0) monthRetByShop[s.shop] = (monthRetByShop[s.shop] || 0) + rQty;
        }
    });

    // Also include Return & Damage records for this month
    const rdList = (typeof returnDamageList !== 'undefined' ? returnDamageList : JSON.parse(localStorage.getItem('watalappan_return_damage') || '[]'));
    rdList.forEach(r => {
        if (!r || !r.shop || r.type === 'Refund') return;
        if (String(r.date || '').startsWith(thisMonth)) {
            const c = (parseInt(r.qty?.Small) || 0) + (parseInt(r.qty?.Medium) || 0) + (parseInt(r.qty?.Large) || 0) + (parseInt(r.qty?.Tray) || 0);
            if (c > 0) monthRetByShop[r.shop] = (monthRetByShop[r.shop] || 0) + c;
        }
    });

    // 1. Inactive shops
    const inactiveList = [];
    (Array.isArray(shopDirectory) ? shopDirectory : []).forEach(s => {
        const lastDate = lastSaleByShop[s.name];
        if (!lastDate) {
            inactiveList.push({ name: s.name, info: 'තවම බිල් නැත', days: 9999 });
        } else {
            const diff = Math.floor((todayMs - new Date(lastDate + 'T12:00:00').getTime()) / 86400000);
            if (diff >= daysLimit) {
                inactiveList.push({ name: s.name, info: `දින ${diff} කින් බිල් නැත (${lastDate})`, days: diff });
            }
        }
    });
    inactiveList.sort((a, b) => b.days - a.days);
    inactiveEl.innerHTML = inactiveList.length
        ? inactiveList.slice(0, 6).map(x => `<div style="padding:5px 0; border-bottom:1px dashed var(--border-color);"><b>${x.name}</b><br><small style="color:var(--muted-color);">${x.info}</small></div>`).join('')
        : '<div style="color:gray;">සියලුම කඩවල් සක්‍රීයයි! 🎉</div>';

    // 2. Top revenue shops
    const topShops = Object.entries(monthRevByShop).sort((a, b) => b[1] - a[1]).slice(0, 5);
    topEl.innerHTML = topShops.length
        ? topShops.map(([name, rev], idx) => `<div style="display:flex; justify-content:space-between; padding:5px 0; border-bottom:1px dashed var(--border-color);"><span>${idx + 1}. <b>${name}</b></span><span style="color:#17845f; font-weight:700;">රු. ${rev.toFixed(2)}</span></div>`).join('')
        : '<div style="color:gray;">මෙම මාසයේ අලෙවි දත්ත නොමැත.</div>';

    // 3. Highest return/damage shops
    const retShops = Object.entries(monthRetByShop).sort((a, b) => b[1] - a[1]).slice(0, 5);
    retEl.innerHTML = retShops.length
        ? retShops.map(([name, qty], idx) => `<div style="display:flex; justify-content:space-between; padding:5px 0; border-bottom:1px dashed var(--border-color);"><span>${idx + 1}. <b>${name}</b></span><span style="color:#ef6c00; font-weight:700;">${qty} pcs</span></div>`).join('')
        : '<div style="color:gray;">මෙම මාසයේ Return/Damage නොමැත.</div>';
};

document.addEventListener('DOMContentLoaded', () => {
    renderShopPerformance();
});
