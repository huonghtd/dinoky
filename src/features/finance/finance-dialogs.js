// Các hộp thoại Thu chi: Quỹ, Quét nhiều ảnh hóa đơn AI (tự học + lọc trùng 2 lớp), Thêm/Sửa & Dán/CSV
import {
  readFinance, writeFinance, readFinanceBook, writeFinanceBook, moveFinanceItem,
  getAllFinanceBooks, getActiveBookId, getDefaultBookId, getBookLabel, getDefaultPayer
} from '../../shared/storage.js'
import { todayVN, fmtDMY } from '../../shared/date-vn.js'
import { fmtMoney } from '../../shared/text-vn.js'
import { el, btn } from '../../shared/dom.js'
import { scanReceiptWithFirebaseAI } from '../../services/receipt-ai.js'
import {
  IN_CATS, WHO_PRESETS, PAYERS,
  getFunds, getAllCodes, getCodeMap,
  findDuplicateTx, matchLearnedRule, learnRuleForNote, guessCode, parseCsvRows
} from './finance-domain.js'

function compressImageToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Không đọc được tệp ảnh.'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Tệp không phải định dạng ảnh hợp lệ.'))
      img.onload = () => {
        const maxSide = 1024
        let { width, height } = img
        if (width > maxSide || height > maxSide) {
          const ratio = Math.min(maxSide / width, maxSide / height)
          width = Math.round(width * ratio)
          height = Math.round(height * ratio)
        }
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        canvas.getContext('2d').drawImage(img, 0, 0, width, height)
        const dataUrl = canvas.toDataURL('image/jpeg', 0.75)
        resolve({ dataUrl, base64: dataUrl.split(',')[1], mimeType: 'image/jpeg' })
      }
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}

export function openFundsDialog({ onSaved, toast }) {
  const d = el('dialog', '', 'modDialog')
  function draw() {
    const data = readFinance()
    const funds = getFunds(data)
    d.replaceChildren()
    const top = el('div', '', 'row')
    top.append(el('h2', 'Quản lý Quỹ & Khoản mục', 'grow'), btn('✕', () => d.close()))
    d.append(top)

    const saveFunds = nextFunds => {
      const fresh = readFinance()
      fresh.funds = nextFunds
      writeFinance(fresh)
      draw()
      onSaved()
    }

    funds.forEach((f, fi) => {
      const box = el('div', '', 'modCard')
      box.style.marginTop = '10px'
      box.style.padding = '12px 14px'
      const fHead = el('div', '', 'row')
      const fTitle = el('strong', f.name, 'grow')
      fTitle.style.color = '#0a6962'
      const editF = btn('Đổi tên', () => {
        const n = prompt('Tên Quỹ mới:', f.name)?.trim()
        if (!n) return
        funds[fi].name = n
        saveFunds(funds)
      }, 'smallbtn')
      const delF = btn('Xóa quỹ', () => {
        if (funds.length <= 1) return toast('Cần giữ lại ít nhất 1 Quỹ.')
        if (!confirm(`Xóa "${f.name}" cùng các khoản mục bên trong?`)) return
        funds.splice(fi, 1)
        saveFunds(funds)
        toast('Đã xóa quỹ · ' + f.name)
      }, 'smallbtn')
      delF.style.color = '#b42318'
      fHead.append(fTitle, editF, delF)
      box.append(fHead)

      ;(f.codes || []).forEach((c, ci) => {
        const r = el('div', '', 'txRow')
        r.style.padding = '6px 0'
        const info = el('div', '', 'txInfo')
        info.append(el('span', c.name), el('small', 'Kế hoạch mặc định: ' + fmtMoney(c.defaultPlan || 0)))
        const eBtn = btn('Sửa', () => {
          const n = prompt('Tên khoản mục:', c.name)?.trim()
          if (!n) return
          const p = prompt('Kế hoạch mặc định (VNĐ):', String(c.defaultPlan || 0))
          funds[fi].codes[ci].name = n
          if (p !== null) funds[fi].codes[ci].defaultPlan = Math.max(0, Number(p.replace(/[^\d]/g, '')) || 0)
          saveFunds(funds)
        }, 'smallbtn')
        const dBtn = btn('Xóa', () => {
          if (funds[fi].codes.length <= 1) return toast('Mỗi Quỹ cần ít nhất 1 khoản mục.')
          if (!confirm(`Xóa khoản mục "${c.name}"?`)) return
          funds[fi].codes.splice(ci, 1)
          saveFunds(funds)
        }, 'smallbtn')
        dBtn.style.color = '#b42318'
        r.append(info, eBtn, dBtn)
        box.append(r)
      })

      const addC = btn('＋ Thêm khoản mục', () => {
        const n = prompt(`Tên khoản mục mới trong "${f.name}":`)?.trim()
        if (!n) return
        const p = prompt('Kế hoạch mặc định mỗi tháng (VNĐ):', '500000')
        const code = f.id + '_' + Math.random().toString(36).slice(2, 5).toUpperCase()
        funds[fi].codes.push({ code, name: n, defaultPlan: Math.max(0, Number((p || '0').replace(/[^\d]/g, '')) || 0) })
        saveFunds(funds)
      }, 'pill addPill')
      addC.style.marginTop = '8px'
      box.append(addC)
      d.append(box)
    })

    const foot = el('div', '', 'row')
    foot.style.marginTop = '14px'
    foot.append(btn('＋ Thêm Quỹ mới', () => {
      const fn = prompt('Tên Quỹ mới (ví dụ: Quỹ 4 - Phát triển bản thân):')?.trim()
      if (!fn) return
      const cn = prompt('Tên khoản mục đầu tiên trong quỹ này:', fn)?.trim() || fn
      const fid = 'F' + Math.random().toString(36).slice(2, 5).toUpperCase()
      funds.push({ id: fid, name: fn, codes: [{ code: fid + '1', name: cn, defaultPlan: 0 }] })
      saveFunds(funds)
    }, 'orange'), el('div', '', 'grow'), btn('Xong', () => d.close(), 'primary'))
    d.append(foot)
  }
  draw()
  d.onclose = () => d.remove()
  document.body.append(d)
  d.showModal()
}

export function openReceiptDialog({ onSaved, toast }) {
  const allBooks = getAllFinanceBooks()
  const defaultBookId = getDefaultBookId()
  const data = readFinanceBook(defaultBookId)
  const funds = getFunds(data)
  const allCodes = getAllCodes(funds)
  const codeMap = getCodeMap(funds)
  const d = el('dialog', '', 'modDialog')
  d.append(el('h2', 'Quét ảnh hóa đơn'), el('p', 'Chọn 1 hoặc nhiều ảnh hóa đơn / biên lai, hoặc dán Ctrl + V.', 'muted'))

  // Chọn sổ đích mặc định cho đợt quét (có thể đổi riêng từng hóa đơn sau khi quét)
  const topBookRow = el('div', '', 'row')
  topBookRow.style.cssText = 'gap:8px;margin-bottom:8px;align-items:center'
  const topBookSel = document.createElement('select')
  topBookSel.style.flex = '1'
  for (const b of allBooks) topBookSel.add(new Option(b.isPersonal ? `🔒 ${b.name}` : `👥 ${b.name}`, b.id))
  topBookSel.value = defaultBookId
  topBookRow.append(el('small', 'Lưu vào sổ:', 'muted'), topBookSel)
  d.append(topBookRow)

  const drop = el('div', '', 'fbStatusBox')
  drop.style.cssText = 'text-align:center;cursor:pointer;padding:14px'
  drop.innerHTML = '<div style="font-weight:700">📷 Chọn ảnh (hỗ trợ nhiều ảnh) · hoặc Ctrl + V</div>'

  const fileIn = document.createElement('input')
  fileIn.type = 'file'; fileIn.accept = 'image/*'; fileIn.multiple = true; fileIn.hidden = true
  drop.onclick = () => fileIn.click()

  const thumbStrip = el('div')
  thumbStrip.hidden = true
  thumbStrip.style.cssText = 'display:flex;gap:8px;overflow-x:auto;padding:8px 2px 4px;align-items:flex-start'

  const statusEl = el('p', '', 'muted'); statusEl.style.margin = '8px 0'
  const errEl = el('p', '', 'late')

  const formBox = el('div'); formBox.hidden = true
  const g1 = el('div', '', 'row2')
  const typeSel = document.createElement('select'); typeSel.add(new Option('Khoản chi (−)', 'out')); typeSel.add(new Option('Khoản thu (+)', 'in'))
  const amtIn = document.createElement('input'); amtIn.type = 'number'; amtIn.min = '1'; amtIn.step = '1000'
  const b1a = el('div'); b1a.append(el('label', 'Loại'), typeSel)
  const b1b = el('div'); b1b.append(el('label', 'Số tiền (VNĐ)'), amtIn)
  g1.append(b1a, b1b)

  const g2 = el('div', '', 'row2')
  const dayIn = document.createElement('input'); dayIn.type = 'date'; dayIn.value = todayVN()
  const walSel = document.createElement('select'); for (const w of data.wallets) walSel.add(new Option(w, w))
  const b2a = el('div'); b2a.append(el('label', 'Ngày'), dayIn)
  const b2b = el('div'); b2b.append(el('label', 'Ví'), walSel)
  g2.append(b2a, b2b)

  const g3 = el('div', '', 'row2')
  const payerSel = document.createElement('select'); for (const p of PAYERS) payerSel.add(new Option(p, p)); payerSel.value = getDefaultPayer()
  const whoIn = document.createElement('input'); whoIn.maxLength = 20; whoIn.value = 'A'
  const b3a = el('div'); b3a.append(el('label', 'Người chi / thu'), payerSel)
  const b3b = el('div'); b3b.append(el('label', 'Chi cho'), whoIn)
  g3.append(b3a, b3b)

  const catSel = document.createElement('select')
  const fillCatSel = (chosen = '') => {
    catSel.replaceChildren()
    if (typeSel.value === 'in') {
      for (const c of IN_CATS) catSel.add(new Option(c, c))
      catSel.value = IN_CATS.includes(chosen) ? chosen : IN_CATS[0]
    } else {
      for (const f of funds) {
        const og = document.createElement('optgroup'); og.label = f.name
        for (const c of f.codes) og.append(new Option(c.name, c.code))
        catSel.append(og)
      }
      catSel.value = codeMap.has(chosen) ? chosen : (allCodes[0]?.code || 'T3')
    }
  }
  typeSel.onchange = () => fillCatSel()
  fillCatSel()

  const noteIn = document.createElement('input'); noteIn.maxLength = 180; noteIn.placeholder = 'Diễn giải / Nội dung hóa đơn…'
  formBox.append(g1, g2, g3, el('label', 'Nhóm chi tiêu / Nguồn thu'), catSel, el('label', 'Diễn giải'), noteIn)

  const multiBox = el('div'); multiBox.hidden = true
  let scannedList = []

  const saveBtn = btn('Lưu vào sổ thu chi', () => {
    if (!multiBox.hidden && scannedList.length > 1) {
      const picked = scannedList.filter(x => x.selected !== false && x.amount > 0)
      if (!picked.length) { errEl.textContent = 'Chị chọn ít nhất 1 giao dịch để lưu nhé.'; return }
      const payer = multiBox._getPayer ? multiBox._getPayer() : getDefaultPayer()
      const who = multiBox._getWho ? multiBox._getWho() : 'A'
      const byBook = new Map()
      for (const it of picked) {
        const bid = it.targetBookId || topBookSel.value || defaultBookId
        if (!byBook.has(bid)) byBook.set(bid, [])
        byBook.get(bid).push(it)
      }
      const summaryParts = []
      for (const [bid, itemsInBook] of byBook.entries()) {
        const fresh = readFinanceBook(bid)
        for (const it of itemsInBook.slice().reverse()) {
          const code = it.type === 'out' ? it.code : ''
          const category = it.type === 'in' ? (it.category || IN_CATS[0]) : (codeMap.get(code)?.name || 'Chi khác')
          const noteClean = (it.note || category).trim()
          fresh.items.unshift({
            id: crypto.randomUUID(), type: it.type, amount: it.amount, day: it.day || todayVN(),
            wallet: it.wallet || fresh.wallets[0] || 'MoMo', payer, who, code, category, note: noteClean,
            createdAt: Date.now(), updatedAt: Date.now()
          })
          if (it.type === 'out' && code && it._userEdited) {
            fresh.rules = learnRuleForNote(fresh.rules, noteClean, code, category)
          }
        }
        writeFinanceBook(bid, fresh)
        summaryParts.push(`${itemsInBook.length} khoản → ${getBookLabel(bid)}`)
      }
      d.close()
      onSaved((picked[0].day || todayVN()).slice(0, 7))
      toast(`Đã lưu: ${summaryParts.join(' · ')}!`)
      return
    }
    const amount = Math.round(Number(amtIn.value))
    if (!amount || amount <= 0) { errEl.textContent = 'Chị kiểm tra lại số tiền nhé.'; return }
    const targetBid = topBookSel.value || defaultBookId
    const fresh = readFinanceBook(targetBid)
    const type = typeSel.value
    const dayVal = dayIn.value || todayVN()
    const dup = findDuplicateTx(fresh.items, { type, amount, day: dayVal })
    if (dup && !confirm(`Sổ "${getBookLabel(targetBid)}" ngày ${fmtDMY(dayVal)} đã có khoản ${fmtMoney(amount)} ("${dup.note || dup.category}"). Vẫn lưu thêm?`)) return
    const code = type === 'out' ? catSel.value : ''
    const category = type === 'in' ? catSel.value : (codeMap.get(code)?.name || 'Chi khác')
    const note = noteIn.value.trim() || category
    fresh.items.unshift({
      id: crypto.randomUUID(), type, amount, day: dayVal, wallet: walSel.value || fresh.wallets[0] || 'Tiền mặt',
      payer: payerSel.value || getDefaultPayer(), who: whoIn.value.trim() || 'A', code, category, note,
      createdAt: Date.now(), updatedAt: Date.now()
    })
    if (type === 'out' && code) fresh.rules = learnRuleForNote(fresh.rules, note, code, category)
    writeFinanceBook(targetBid, fresh)
    d.close()
    onSaved(dayVal.slice(0, 7))
    toast(`Đã lưu vào ${getBookLabel(targetBid)} (${type === 'in' ? '+' : '−'}${fmtMoney(amount)})`)
  }, 'orange')

  function updateSaveLabel() {
    if (!multiBox.hidden && scannedList.length > 1) {
      const n = scannedList.filter(x => x.selected !== false).length
      saveBtn.textContent = `💾 Lưu ${n} giao dịch`
    } else saveBtn.textContent = '💾 Lưu vào sổ thu chi'
  }

  function renderMultiList() {
    multiBox.replaceChildren()
    const payerRow = el('div', '', 'row2')
    const mPayer = document.createElement('select'); for (const p of PAYERS) mPayer.add(new Option(p, p)); mPayer.value = getDefaultPayer()
    const mWho = document.createElement('input'); mWho.maxLength = 20; mWho.value = 'A'
    const pA = el('div'); pA.append(el('label', 'Người chi mặc định'), mPayer)
    const pB = el('div'); pB.append(el('label', 'Chi cho mặc định'), mWho)
    payerRow.append(pA, pB)
    multiBox.append(payerRow)

    const listWrap = el('div')
    listWrap.style.cssText = 'display:grid;gap:8px;margin-top:10px;max-height:280px;overflow-y:auto'
    for (const item of scannedList) {
      const card = el('div')
      card.style.cssText = item.dupOf
        ? 'border:1px solid #f59e0b;border-radius:12px;padding:9px 10px;background:#fffbeb;display:grid;gap:6px'
        : 'border:1px solid #d5e8e4;border-radius:12px;padding:9px 10px;background:#f9fdfc;display:grid;gap:6px'
      if (item.dupOf) {
        const dupMsg = item.dupInBatch
          ? `⚠️ Trùng với ảnh khác trong lô vừa quét (${fmtMoney(item.amount)}) — tự bỏ chọn`
          : `⚠️ Đã có trong sổ ${fmtDMY(item.day)}: "${item.dupOf.note || item.dupOf.category}" (${fmtMoney(item.dupOf.amount)}) — tự bỏ chọn`
        const warn = el('div', dupMsg)
        warn.style.cssText = 'font-size:12px;color:#b45309;font-weight:600'
        card.append(warn)
      }
      const top = el('div', '', 'row'); top.style.gap = '8px'
      const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = item.selected !== false
      cb.style.cssText = 'width:18px;height:18px;flex-shrink:0'
      cb.onchange = () => { item.selected = cb.checked; updateSaveLabel() }
      const nIn = document.createElement('input'); nIn.value = item.note; nIn.style.cssText = 'flex:1;padding:5px 8px'
      nIn.oninput = () => { item.note = nIn.value }
      const aIn = document.createElement('input'); aIn.type = 'number'; aIn.value = item.amount; aIn.style.cssText = 'width:105px;padding:5px 8px;text-align:right'
      aIn.oninput = () => { item.amount = Math.round(Number(aIn.value) || 0) }
      top.append(cb, nIn, aIn)

      const bot = el('div', '', 'row'); bot.style.gap = '6px'
      const dIn = document.createElement('input'); dIn.type = 'date'; dIn.value = item.day; dIn.style.cssText = 'width:132px;padding:4px 6px;font-size:12.5px'
      dIn.onchange = () => { item.day = dIn.value }
      const cSel = document.createElement('select'); cSel.style.cssText = 'flex:1;padding:4px 6px;font-size:12.5px'
      if (item.type === 'in') {
        for (const c of IN_CATS) cSel.add(new Option(c, c))
        cSel.value = IN_CATS[0]; item.category = cSel.value
        cSel.onchange = () => { item.category = cSel.value }
      } else {
        for (const f of funds) {
          const og = document.createElement('optgroup'); og.label = f.name
          for (const c of f.codes) og.append(new Option(c.name, c.code))
          cSel.append(og)
        }
        const learnedCode = matchLearnedRule(item.note, data.rules, funds)
        cSel.value = learnedCode || (codeMap.has(item.code) ? item.code : guessCode(item.note, data.rules, funds))
        item.code = cSel.value
        cSel.onchange = () => { item.code = cSel.value; item._userEdited = true }
      }
      const bSel = document.createElement('select')
      bSel.style.cssText = 'max-width:120px;padding:4px 6px;font-size:12px'
      for (const b of allBooks) bSel.add(new Option(b.isPersonal ? '🔒 Cá nhân' : b.name, b.id))
      item.targetBookId = item.targetBookId || topBookSel.value || defaultBookId
      bSel.value = item.targetBookId
      bSel.onchange = () => { item.targetBookId = bSel.value }
      bot.append(dIn, cSel, bSel)
      card.append(top, bot)
      listWrap.append(card)
    }
    multiBox.append(listWrap)
    multiBox._getPayer = () => mPayer.value
    multiBox._getWho = () => mWho.value.trim() || 'A'
  }

  topBookSel.onchange = () => {
    if (scannedList.length > 1) {
      for (const it of scannedList) it.targetBookId = topBookSel.value
      renderMultiList()
    }
  }

  async function handleFiles(fileList) {
    const files = Array.from(fileList || []).filter(f => f && (!f.type || f.type.startsWith('image/')))
    if (!files.length) return
    errEl.textContent = ''
    let sec = 0, doneImgs = 0
    const totalImgs = files.length
    statusEl.textContent = totalImgs > 1 ? `🤖 Đang quét ${totalImgs} ảnh (0/${totalImgs})… (0s)` : '🤖 Đang đọc ảnh hóa đơn… (0s)'
    const tick = setInterval(() => {
      sec++
      statusEl.textContent = totalImgs > 1 ? `🤖 Đang quét ${totalImgs} ảnh (${doneImgs}/${totalImgs})… (${sec}s)` : `🤖 Đang đọc ảnh hóa đơn… (${sec}s)`
    }, 1000)

    formBox.hidden = true; multiBox.hidden = true; scannedList = []
    thumbStrip.replaceChildren(); thumbStrip.hidden = false
    const cards = files.map((_, idx) => {
      const c = el('div'); c.style.cssText = 'flex:0 0 auto;width:86px;text-align:center;border:1px solid #d5e8e4;border-radius:10px;padding:4px;background:#fff'
      const im = document.createElement('img'); im.style.cssText = 'width:76px;height:76px;object-fit:cover;border-radius:7px;display:block;margin:0 auto 4px;background:#f0fdfa'
      const lb = el('div', `Ảnh ${idx + 1} ⏳`); lb.style.cssText = 'font-size:11px;color:#475569;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis'
      c.append(im, lb); thumbStrip.append(c)
      return { im, lb }
    })

    try {
      const allExtracted = [], errors = []
      for (let start = 0; start < files.length; start += 2) {
        const batch = files.slice(start, start + 2)
        const batchResults = await Promise.all(batch.map(async (file, offset) => {
          const idx = start + offset
          try {
            const img = await compressImageToBase64(file)
            cards[idx].im.src = img.dataUrl
            const res = await scanReceiptWithFirebaseAI({ base64: img.base64, mimeType: img.mimeType, categories: allCodes, wallets: data.wallets, today: todayVN() })
            const items = res.items || []
            doneImgs++; cards[idx].lb.textContent = `✅ ${items.length} khoản`; cards[idx].lb.style.color = '#0a6962'
            return items
          } catch (e) {
            doneImgs++; cards[idx].lb.textContent = '⚠️ Lỗi'; cards[idx].lb.style.color = '#b42318'
            errors.push(`Ảnh ${idx + 1}: ${e.message || 'Không đọc được'}`)
            return []
          }
        }))
        for (const arr of batchResults) allExtracted.push(...arr)
      }
      clearInterval(tick)
      if (!allExtracted.length) { statusEl.textContent = ''; errEl.textContent = errors[0] || 'Không đọc được giao dịch nào.'; return }
      if (errors.length) errEl.textContent = errors.join(' · ')

      const latestItems = readFinance().items || []
      if (allExtracted.length > 1) {
        let dupCount = 0
        const seenInBatch = []
        scannedList = allExtracted.map(x => {
          const dupExisting = findDuplicateTx(latestItems, x)
          const dupBatch = !dupExisting ? findDuplicateTx(seenInBatch, x) : null
          const dupOf = dupExisting || dupBatch
          if (dupOf) dupCount++; else seenInBatch.push(x)
          return { ...x, dupOf, dupInBatch: !!dupBatch, selected: !dupOf }
        })
        renderMultiList(); multiBox.hidden = false; updateSaveLabel()
        statusEl.textContent = dupCount
          ? `✅ Đã quét ${totalImgs} ảnh (${sec}s) → ${allExtracted.length} giao dịch (tự bỏ chọn ${dupCount} khoản trùng)!`
          : `✅ Đã quét ${totalImgs} ảnh (${sec}s) → ${allExtracted.length} giao dịch!`
      } else {
        const one = allExtracted[0]
        const dupOf = findDuplicateTx(latestItems, one)
        typeSel.value = one.type; amtIn.value = one.amount || ''; dayIn.value = one.day || todayVN()
        walSel.value = one.wallet || data.wallets[0] || 'Tiền mặt'; noteIn.value = one.note || ''
        const learnedCode = matchLearnedRule(one.note, data.rules, funds)
        const fallbackCode = guessCode(one.note, data.rules, funds)
        fillCatSel(one.type === 'in' ? IN_CATS[0] : (learnedCode || (codeMap.has(one.code) ? one.code : fallbackCode)))
        formBox.hidden = false; updateSaveLabel()
        statusEl.textContent = dupOf
          ? `⚠️ Đã đọc (${sec}s) — Ngày ${fmtDMY(one.day)} đã có khoản ${fmtMoney(one.amount)} ("${dupOf.note || dupOf.category}").`
          : `✅ Đã đọc xong hóa đơn trong ${sec}s!`
      }
    } catch (e) {
      clearInterval(tick); statusEl.textContent = ''; errEl.textContent = e.message || 'Không đọc được ảnh hóa đơn.'
    }
  }

  fileIn.onchange = () => { if (fileIn.files?.length) handleFiles(fileIn.files); fileIn.value = '' }
  const onPaste = e => {
    const pasted = []
    for (const it of e.clipboardData?.items || []) if (it.type?.startsWith('image/')) { const f = it.getAsFile(); if (f) pasted.push(f) }
    if (pasted.length) { e.preventDefault(); handleFiles(pasted) }
  }
  d.addEventListener('paste', onPaste)
  const foot = el('div', '', 'row')
  foot.append(el('div', '', 'grow'), btn('Đóng', () => d.close()), saveBtn)
  d.append(drop, fileIn, thumbStrip, statusEl, errEl, formBox, multiBox, el('hr'), foot)
  d.onclose = () => { d.removeEventListener('paste', onPaste); d.remove() }
  document.body.append(d)
  d.showModal()
}

export function openTxDialog({ tx = null, onSaved, toast }) {
  const allBooks = getAllFinanceBooks()
  const sourceBookId = tx ? getActiveBookId() : getDefaultBookId()
  const data = readFinanceBook(sourceBookId)
  const funds = getFunds(data)
  const codeMap = getCodeMap(funds)
  const allCodes = getAllCodes(funds)
  const d = el('dialog', '', 'modDialog')
  d.append(el('h2', tx ? 'Sửa khoản thu / chi' : 'Thêm khoản thu / chi'))

  const bookSel = document.createElement('select')
  for (const b of allBooks) bookSel.add(new Option(b.isPersonal ? `🔒 ${b.name}` : `👥 ${b.name}`, b.id))
  bookSel.value = sourceBookId
  const bookLbl = el('label', tx ? 'Lưu tại sổ (đổi để chuyển sang sổ khác)' : 'Lưu vào sổ')
  d.append(bookLbl, bookSel)

  const g1 = el('div', '', 'row2')
  const typeSel = document.createElement('select'); typeSel.add(new Option('Khoản chi (−)', 'out')); typeSel.add(new Option('Khoản thu (+)', 'in')); typeSel.value = tx?.type || 'out'
  const amtIn = document.createElement('input'); amtIn.type = 'number'; amtIn.min = '1'; amtIn.step = '1000'; amtIn.placeholder = '150000'; amtIn.value = tx?.amount || ''
  const b1a = el('div'); b1a.append(el('label', 'Loại'), typeSel)
  const b1b = el('div'); b1b.append(el('label', 'Số tiền (VNĐ)'), amtIn)
  g1.append(b1a, b1b)

  const g2 = el('div', '', 'row2')
  const dayIn = document.createElement('input'); dayIn.type = 'date'; dayIn.value = tx?.day || todayVN()
  const walSel = document.createElement('select'); for (const w of data.wallets) walSel.add(new Option(w, w)); walSel.value = tx?.wallet || data.wallets[0] || 'MoMo'
  const b2a = el('div'); b2a.append(el('label', 'Ngày'), dayIn)
  const b2b = el('div'); b2b.append(el('label', 'Ví'), walSel)
  g2.append(b2a, b2b)

  const g3 = el('div', '', 'row2')
  const payerSel = document.createElement('select'); for (const p of PAYERS) payerSel.add(new Option(p, p)); payerSel.value = tx?.payer || getDefaultPayer()
  const whoIn = document.createElement('input'); whoIn.maxLength = 20; whoIn.placeholder = 'A, M, SR, SN, WD…'; whoIn.value = tx?.who || 'A'
  const b3a = el('div'); b3a.append(el('label', 'Người chi / thu'), payerSel)
  const b3b = el('div'); b3b.append(el('label', 'Chi cho'), whoIn)
  g3.append(b3a, b3b)

  const whoPills = el('div', '', 'pillBar'); whoPills.style.marginTop = '6px'
  for (const w of WHO_PRESETS) whoPills.append(btn(w, () => { whoIn.value = w }, 'pill'))

  const catLbl = el('label', 'Nhóm chi tiêu')
  const catSel = document.createElement('select')
  const fillCats = () => {
    catSel.replaceChildren()
    if (typeSel.value === 'in') {
      catLbl.textContent = 'Nguồn thu'
      for (const c of IN_CATS) catSel.add(new Option(c, c))
      catSel.value = tx && IN_CATS.includes(tx.category) ? tx.category : IN_CATS[0]
    } else {
      catLbl.textContent = 'Nhóm chi tiêu'
      for (const f of funds) {
        const og = document.createElement('optgroup'); og.label = f.name
        for (const c of f.codes) og.append(new Option(c.name, c.code))
        catSel.append(og)
      }
      catSel.value = tx?.code && codeMap.has(tx.code) ? tx.code : (allCodes[0]?.code || 'T3')
    }
  }
  typeSel.onchange = fillCats
  fillCats()

  const noteIn = document.createElement('input'); noteIn.maxLength = 180; noteIn.placeholder = 'Ví dụ: Thịt, rau, Học bơi SR…'; noteIn.value = tx?.note || ''
  const err = el('p', '', 'late')
  d.append(g1, g2, g3, whoPills, catLbl, catSel, el('label', 'Diễn giải'), noteIn, err, el('hr'))

  const foot = el('div', '', 'row')
  if (tx) {
    const delBtn = btn('Xóa', () => {
      if (!confirm('Xóa giao dịch này?')) return
      data.items = data.items.filter(x => x.id !== tx.id)
      data.deletedIds = [...new Set([...(data.deletedIds || []), tx.id])].slice(-500)
      writeFinance(data)
      d.close()
      onSaved()
      toast('Đã xóa giao dịch.')
    })
    delBtn.style.color = '#b42318'
    foot.append(delBtn)
  }
  foot.append(el('div', '', 'grow'), btn('Hủy', () => d.close()), btn(tx ? 'Lưu' : 'Thêm', () => {
    const amount = Math.round(Number(amtIn.value))
    if (!amount || amount <= 0) { err.textContent = 'Chị nhập số tiền hợp lệ nhé.'; return }
    const isOut = typeSel.value === 'out'
    const code = isOut ? catSel.value : ''
    const category = isOut ? (codeMap.get(code)?.name || 'Chi khác') : catSel.value
    const targetBookId = bookSel.value || sourceBookId
    const item = {
      id: tx?.id || crypto.randomUUID(), type: typeSel.value, amount, day: dayIn.value || todayVN(),
      wallet: walSel.value || data.wallets[0] || 'MoMo', payer: payerSel.value || getDefaultPayer(),
      who: whoIn.value.trim() || 'A', code, category, note: noteIn.value.trim() || category,
      createdAt: tx?.createdAt || Date.now(), updatedAt: Date.now()
    }
    if (tx && targetBookId !== sourceBookId) {
      moveFinanceItem(tx.id, sourceBookId, targetBookId, item)
      d.close()
      onSaved(item.day.slice(0, 7))
      toast(`Đã chuyển khoản này sang "${getBookLabel(targetBookId)}"!`)
      return
    }
    const targetData = readFinanceBook(targetBookId)
    if (tx) {
      const idx = targetData.items.findIndex(x => x.id === tx.id)
      if (idx >= 0) targetData.items[idx] = item
      else targetData.items.unshift(item)
    } else targetData.items.unshift(item)
    if (isOut && code) targetData.rules = learnRuleForNote(targetData.rules, item.note, code, category)
    writeFinanceBook(targetBookId, targetData)
    d.close()
    onSaved(item.day.slice(0, 7))
    toast(`Đã ghi vào ${getBookLabel(targetBookId)} (${isOut ? '−' : '+'}${fmtMoney(item.amount)})`)
  }, 'primary'))

  d.append(foot)
  d.onclose = () => d.remove()
  document.body.append(d)
  d.showModal()
  amtIn.focus()
}

export function openImportDialog({ onSaved, toast }) {
  const data = readFinance()
  const d = el('dialog', '', 'modDialog')
  d.append(el('h2', 'Dán tin nhắn / Nhập CSV'), el('p', 'Dán biến động số dư MoMo / Ngân hàng hoặc chọn file CSV/TXT.', 'muted'))
  const area = el('textarea', '', 'pasteArea')
  area.placeholder = 'VD:\nMoMo: -137.000đ mua thịt 27/12/2026\nVCB: +15,000,000 VND lương tháng 12'
  d.append(area)

  const fileRow = el('div', '', 'row'); fileRow.style.marginTop = '8px'
  const fileIn = document.createElement('input'); fileIn.type = 'file'; fileIn.accept = '.csv,.txt,text/csv,text/plain'; fileIn.hidden = true
  fileRow.append(btn('📂 Chọn file CSV / TXT', () => fileIn.click(), 'pill addPill'), fileIn)
  d.append(fileRow)

  const previewHost = el('div'); d.append(previewHost)
  let parsedItems = []

  function refreshPreview() {
    const funds = getFunds(data)
    const codeMap = getCodeMap(funds)
    parsedItems = parseCsvRows(area.value, data.wallets, data.rules, funds)
    previewHost.replaceChildren()
    if (!parsedItems.length) {
      if (area.value.trim()) previewHost.append(el('p', 'Chưa nhận diện được dòng nào có số tiền ≥ 1.000đ.', 'late'))
      return
    }
    const existing = readFinance().items || []
    const dupCount = parsedItems.filter(it => findDuplicateTx(existing, it)).length
    previewHost.append(el('p', dupCount ? `Nhận diện ${parsedItems.length} dòng (${dupCount} trùng sẽ bỏ qua):` : `Nhận diện ${parsedItems.length} dòng:`, 'muted'))
    const tbl = el('table', '', 'previewTable')
    const head = tbl.insertRow()
    for (const h of ['Ngày', 'Nhóm', 'Số tiền', 'Ví', 'Nội dung']) head.append(el('th', h))
    for (const item of parsedItems.slice(0, 30)) {
      const isDup = !!findDuplicateTx(existing, item)
      const r = tbl.insertRow()
      if (isDup) r.style.background = '#fffbeb'
      r.insertCell().textContent = fmtDMY(item.day)
      r.insertCell().textContent = item.type === 'in' ? item.category : (codeMap.get(item.code)?.name || item.category)
      const cAmt = r.insertCell()
      cAmt.textContent = (item.type === 'in' ? '+' : '−') + fmtMoney(item.amount)
      cAmt.style.color = item.type === 'in' ? '#0a6962' : '#b42318'; cAmt.style.fontWeight = '700'
      r.insertCell().textContent = item.wallet
      r.insertCell().textContent = (isDup ? '⚠️ Trùng · ' : '') + item.note.slice(0, 42)
    }
    previewHost.append(tbl)
  }

  area.oninput = refreshPreview
  fileIn.onchange = async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { area.value = await f.text(); refreshPreview() } }

  const foot = el('div', '', 'row'); foot.style.marginTop = '14px'
  foot.append(el('div', '', 'grow'), btn('Hủy', () => d.close()), btn('Lưu giao dịch', () => {
    if (!parsedItems.length) return
    const fresh = readFinance()
    const unique = []; let skipped = 0
    for (const it of parsedItems) {
      if (findDuplicateTx(fresh.items, it) || findDuplicateTx(unique, it)) skipped++
      else unique.push(it)
    }
    if (!unique.length) { toast(`Tất cả ${skipped} dòng đều đã có trong sổ.`); d.close(); return }
    fresh.items = [...unique, ...fresh.items]
    writeFinance(fresh)
    d.close()
    onSaved(unique[0]?.day?.slice(0, 7))
    toast(skipped ? `Đã nhập ${unique.length} giao dịch (bỏ qua ${skipped} trùng)!` : `Đã nhập ${unique.length} giao dịch!`)
  }, 'orange'))
  d.append(el('hr'), foot)
  d.onclose = () => d.remove()
  document.body.append(d)
  d.showModal()
}
