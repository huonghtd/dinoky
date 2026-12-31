// Cửa sổ Ghim nổi mini luôn trên mọi ứng dụng (Document Picture-in-Picture API — lazy-loaded khi bấm 📌)
import { readFinance, writeFinance, getDefaultPayer } from '../../shared/storage.js'
import { todayVN } from '../../shared/date-vn.js'
import { escapeHtml } from '../../shared/text-vn.js'
import { saveTaskRows } from './task-store.js'

let pipWin = null
let activeTab = 'tasks'
let hooks = null

export const isPipSupported = () => typeof window !== 'undefined' && 'documentPictureInPicture' in window
export const isPipOpen = () => !!(pipWin && !pipWin.closed)

function buildStyles() {
  return `
    *{box-sizing:border-box;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}
    body{margin:0;background:#f4fbf9;color:#163330;font-size:13.5px;display:flex;flex-direction:column;height:100vh;overflow:hidden}
    .top{display:flex;align-items:center;gap:8px;padding:8px 10px;background:#0a6962;color:#fff;flex-shrink:0}
    .top img{width:28px;height:28px;border-radius:50%;background:#f0fdfa;padding:2px}
    .top strong{font-size:14px;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .top button{border:none;background:rgba(255,255,255,.18);color:#fff;border-radius:8px;padding:4px 8px;font-size:12px;cursor:pointer;font-weight:600}
    .tabs{display:flex;gap:6px;padding:8px 10px 4px;flex-shrink:0}
    .tabs button{flex:1;border:1px solid #cde5e0;background:#fff;color:#0a6962;border-radius:999px;padding:6px 8px;font-size:12.5px;font-weight:600;cursor:pointer}
    .tabs button.active{background:#0a6962;color:#fff;border-color:#0a6962}
    .quick{display:flex;gap:6px;padding:6px 10px 8px;flex-shrink:0}
    .quick input{flex:1;border:1px solid #c5dfd9;border-radius:10px;padding:7px 10px;font-size:13px;background:#fff;outline:none}
    .quick button{border:none;background:#ff7c00;color:#fff;border-radius:10px;padding:7px 12px;font-weight:700;font-size:13px;cursor:pointer}
    .body{flex:1;overflow-y:auto;padding:4px 10px 10px}
    .item{display:flex;align-items:flex-start;gap:8px;background:#fff;border:1px solid #dceee9;border-radius:10px;padding:8px 9px;margin-bottom:6px}
    .item.frog{border-color:#ffb870;background:#fff9f2}
    .item input[type=checkbox]{margin-top:2px;width:16px;height:16px;accent-color:#0a6962;cursor:pointer;flex-shrink:0}
    .item .t{flex:1;min-width:0}
    .item .title{font-weight:600;line-height:1.3;word-break:break-word}
    .item .meta{font-size:11.5px;color:#5b7874;margin-top:2px;display:flex;flex-wrap:wrap;gap:5px}
    .badge{display:inline-block;padding:1px 6px;border-radius:999px;font-size:10.5px;font-weight:700}
    .b-p1{background:#fff0e0;color:#c45800}.b-p2{background:#e6f7f5;color:#0a6962}.b-p3{background:#eef3f2;color:#4c6663}
    .empty{text-align:center;color:#67837f;padding:24px 10px;font-size:13px}
    .finForm{display:grid;gap:8px;background:#fff;border:1px solid #dceee9;border-radius:12px;padding:10px}
    .finForm label{font-size:12px;font-weight:600;color:#395c57;display:block;margin-bottom:3px}
    .finForm input,.finForm select{width:100%;border:1px solid #c5dfd9;border-radius:8px;padding:7px 9px;font-size:13px}
    .row2{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .saveFin{border:none;background:#0a6962;color:#fff;border-radius:10px;padding:9px;font-weight:700;font-size:13.5px;cursor:pointer}
    .msg{font-size:12px;color:#0a6962;font-weight:600;min-height:16px;text-align:center;padding:0 10px 4px}
  `
}

function setPipMsg(text) {
  if (!isPipOpen()) return
  const el = pipWin.document.getElementById('pipMsg')
  if (!el) return
  el.textContent = text
  setTimeout(() => { if (isPipOpen() && el.textContent === text) el.textContent = '' }, 3000)
}

export function refreshDinoPip() {
  if (!isPipOpen() || !hooks) return
  const doc = pipWin.document
  const bodyEl = doc.getElementById('pipBody')
  if (!bodyEl) return
  doc.getElementById('pipTabTasks').className = activeTab === 'tasks' ? 'active' : ''
  doc.getElementById('pipTabFin').className = activeTab === 'finance' ? 'active' : ''
  doc.getElementById('pipQuickBar').style.display = activeTab === 'tasks' ? 'flex' : 'none'

  if (activeTab === 'tasks') {
    const snap = hooks.getSnapshot?.() || {}
    const today = todayVN()
    const tasks = (snap.tasks || [])
      .filter(t => t && !t.removed && !t.done && (!t.day || t.day <= today))
      .sort((a, b) => (a.meta?.frogDay === today ? 0 : 1) - (b.meta?.frogDay === today ? 0 : 1) || (a.meta?.p || 3) - (b.meta?.p || 3))

    if (!tasks.length) {
      bodyEl.innerHTML = '<div class="empty">🎉 Hôm nay chưa còn việc tồn đọng nào!</div>'
      return
    }
    bodyEl.innerHTML = tasks.slice(0, 25).map(t => {
      const p = Number(t.meta?.p || 3)
      const pCls = p === 1 ? 'b-p1' : (p === 2 ? 'b-p2' : 'b-p3')
      const dayLabel = t.day ? (t.day === today ? 'Hôm nay' : t.day.slice(8) + '/' + t.day.slice(5, 7)) : 'Chưa đặt ngày'
      return `<div class="item"><input type="checkbox" data-done-id="${escapeHtml(t.id)}"><div class="t"><div class="title">${escapeHtml(t.title)}</div><div class="meta"><span class="badge ${pCls}">P${p}</span><span>${escapeHtml(dayLabel)}${t.time ? ' · ' + escapeHtml(t.time) : ''}</span></div></div></div>`
    }).join('')

    bodyEl.querySelectorAll('input[data-done-id]').forEach(cb => {
      cb.onchange = async () => {
        const id = cb.getAttribute('data-done-id')
        const task = (hooks.getSnapshot?.()?.tasks || []).find(x => x.id === id)
        if (!task) return
        await saveTaskRows([{ ...task, done: true }])
        await hooks.reload?.()
        setPipMsg('✅ Đã hoàn thành: ' + task.title)
        refreshDinoPip()
      }
    })
  } else {
    const fin = readFinance()
    const wallets = fin.wallets || ['MoMo', 'Ngân hàng', 'Tiền mặt']
    const payer = getDefaultPayer()
    bodyEl.innerHTML = `
      <form id="pipFinForm" class="finForm">
        <div class="row2">
          <div><label>Loại</label><select id="pfType"><option value="out">Chi tiền</option><option value="in">Thu tiền</option></select></div>
          <div><label>Số tiền (VNĐ)</label><input id="pfAmt" type="number" min="1000" step="1000" placeholder="50000" required></div>
        </div>
        <div><label>Nội dung</label><input id="pfNote" maxlength="140" placeholder="VD: Mua sữa, ăn sáng..." required></div>
        <div class="row2">
          <div><label>Ví</label><select id="pfWallet">${wallets.map(w => `<option value="${escapeHtml(w)}">${escapeHtml(w)}</option>`).join('')}</select></div>
          <div><label>Người ghi</label><select id="pfPayer"><option value="Mẹ chi" ${payer === 'Mẹ chi' ? 'selected' : ''}>Mẹ chi</option><option value="Ba chi" ${payer === 'Ba chi' ? 'selected' : ''}>Ba chi</option></select></div>
        </div>
        <button type="submit" class="saveFin">💾 Lưu khoản thu chi</button>
      </form>`
    doc.getElementById('pipFinForm').onsubmit = async e => {
      e.preventDefault()
      const type = doc.getElementById('pfType').value
      const amount = Number(doc.getElementById('pfAmt').value)
      const note = doc.getElementById('pfNote').value.trim()
      if (!amount || amount <= 0 || !note) return
      const cur = readFinance()
      const now = Date.now()
      cur.items.unshift({
        id: crypto.randomUUID(), type, amount, note, wallet: doc.getElementById('pfWallet').value,
        payer: doc.getElementById('pfPayer').value, day: todayVN(), code: '', category: note, who: 'A',
        createdAt: now, updatedAt: now
      })
      writeFinance(cur)
      await hooks.reload?.()
      doc.getElementById('pfAmt').value = ''; doc.getElementById('pfNote').value = ''
      setPipMsg(`✅ Đã lưu ${type === 'in' ? 'thu' : 'chi'} ${amount.toLocaleString('vi-VN')}đ!`)
    }
  }
}

export async function toggleDinoPip(opts) {
  hooks = opts
  if (isPipOpen()) {
    pipWin.close(); pipWin = null; opts.onStateChange?.(false); return false
  }
  if (!isPipSupported()) {
    opts.toast?.('Trình duyệt này chưa hỗ trợ Ghim nổi mini.')
    return false
  }
  const w = await window.documentPictureInPicture.requestWindow({ width: 348, height: 490 })
  pipWin = w
  const doc = w.document
  doc.title = 'Dinoky Ghim nổi'
  const style = doc.createElement('style'); style.textContent = buildStyles(); doc.head.appendChild(style)
  const iconUrl = new URL('./dino.svg', window.location.href).href
  doc.body.innerHTML = `
    <div class="top"><img src="${iconUrl}" alt="Dinoky"><strong>Dinoky Ghim nổi</strong><button id="pipExpand" type="button">↗ Mở lớn</button></div>
    <div class="tabs"><button id="pipTabTasks" type="button" class="active">📋 Việc hôm nay</button><button id="pipTabFin" type="button">💳 Ghi thu chi</button></div>
    <form id="pipQuickBar" class="quick"><input id="pipQuickInput" maxlength="200" placeholder="Gõ việc nhanh..."><button type="submit">Gửi</button></form>
    <div id="pipMsg" class="msg"></div><div id="pipBody" class="body"></div>`
  doc.getElementById('pipExpand').onclick = () => { try { window.focus() } catch {}; w.close() }
  doc.getElementById('pipTabTasks').onclick = () => { activeTab = 'tasks'; refreshDinoPip() }
  doc.getElementById('pipTabFin').onclick = () => { activeTab = 'finance'; refreshDinoPip() }
  doc.getElementById('pipQuickBar').onsubmit = e => {
    e.preventDefault()
    const inp = doc.getElementById('pipQuickInput')
    const val = inp.value.trim()
    if (!val) return
    inp.value = ''
    const mainCmd = document.getElementById('cmd')
    const mainForm = document.getElementById('chat')
    if (mainCmd && mainForm) { mainCmd.value = val; mainForm.requestSubmit(); setPipMsg('✅ Đã thêm việc!'); setTimeout(refreshDinoPip, 400) }
  }
  w.addEventListener('pagehide', () => { pipWin = null; opts.onStateChange?.(false) })
  opts.onStateChange?.(true)
  refreshDinoPip()
  return true
}
