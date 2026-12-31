// Giao diện chính Tab Thu chi (lazy-loaded khi người dùng mở tab Thu chi)
import {
  readFinance, writeFinance, getActiveBookId, setActiveBookId,
  getAllFinanceBooks, getDefaultBookId, setDefaultBookId, getBookLabel
} from '../../shared/storage.js'
import { reconnectFamilySync } from '../../services/firebase-sync.js'
import { todayVN, fmtDMY, getPeriodInfo } from '../../shared/date-vn.js'
import { fmtMoney, fmtNum } from '../../shared/text-vn.js'
import { el, btn, createMoneyInput } from '../../shared/dom.js'
import { renderMemberIcon } from '../../shared/member-icons.js'
import { iconBtn } from '../../shared/ui-icons.js'
import { getFunds, getAllCodes, getPeriodPlan, findDuplicateTx, parseTransactionLine, exportPeriodCsv } from './finance-domain.js'
import { createPeriodPicker } from './period-picker.js'
import { openFundsDialog, openReceiptDialog, openTxDialog, openImportDialog } from './finance-dialogs.js'

export function createFinanceView(toast) {
  let activeMonth = todayVN().slice(0, 7)
  let periodMode = 'month'
  let filterType = 'all'
  let filterWallet = 'all'
  let filterPayer = 'all'
  let filterCode = 'all'
  let searchQuery = ''
  let hostNode = null

  const onSavedMonth = ym => {
    if (ym) activeMonth = ym
    render()
  }

  function render(root = hostNode) {
    if (!root) return
    hostNode = root
    const data = readFinance()
    const funds = getFunds(data)
    const allCodes = getAllCodes(funds)
    const pInfo = getPeriodInfo(activeMonth, periodMode)
    const monthSet = new Set(pInfo.months)
    const plan = getPeriodPlan(data, pInfo.months, funds)
    const opening = Number(data.openings?.[pInfo.firstMonth] || 0)
    const monthsWithData = new Set(data.items.map(x => (x.day || '').slice(0, 7)).filter(Boolean))
    root.replaceChildren()

    const wrap = el('div', '', 'modWrap')

    // Header + Bộ chọn Đa sổ (Cá nhân / Sổ chung + ★ Mặc định) + Popover chọn kỳ
    const head = el('div', '', 'modHead')
    const titleBox = el('div', '', 'row')
    titleBox.style.gap = '8px'
    titleBox.append(el('h2', `Thu chi · ${pInfo.label}`))

    const activeBookId = getActiveBookId()
    const defBookId = getDefaultBookId()
    const allBooks = getAllFinanceBooks()
    const activeBook = allBooks.find(b => b.id === activeBookId) || allBooks[0]
    const bookWrap = el('div', '', 'periodPickerWrap')
    const bookBtn = iconBtn(activeBook.isPersonal ? 'wallet' : 'family', `${activeBook.name} ▾`, e => {
      e.stopPropagation()
      const ex = bookWrap.querySelector('.bookPop')
      if (ex) { ex.remove(); return }
      const pop = el('div', '', 'periodPopover bookPop')
      const closePop = () => { pop.remove(); document.removeEventListener('click', onDoc); document.removeEventListener('keydown', onEsc) }
      const onDoc = ev => { if (!bookWrap.contains(ev.target)) closePop() }
      const onEsc = ev => { if (ev.key === 'Escape') closePop() }
      pop.append(el('div', 'Chọn sổ đang xem · ★ = mặc định khi quét/nhập', 'frogPickGroup'))
      for (const b of allBooks) {
        const row = el('div', '', 'bookRow' + (b.id === activeBookId ? ' active' : ''))
        const pick = btn((b.id === activeBookId ? '✓ ' : '') + b.name + (b.isPersonal ? '' : ` · ${b.id.slice(0, 8)}…`), () => {
          closePop()
          if (b.id === activeBookId) return
          setActiveBookId(b.id)
          reconnectFamilySync()
          render()
          toast(`Đang xem: ${b.name}`)
        }, 'bookPickBtn')
        const isDef = b.id === defBookId
        const star = btn(isDef ? '★' : '☆', ev => {
          ev.stopPropagation()
          setDefaultBookId(b.id)
          closePop()
          render()
          toast(`Đã đặt "${b.name}" làm sổ mặc định khi quét & nhập mới.`)
        }, 'bookStarBtn' + (isDef ? ' on' : ''))
        star.title = isDef ? 'Đang là sổ mặc định khi quét & nhập mới' : 'Đặt làm sổ mặc định khi quét & nhập mới'
        row.append(pick, star)
        pop.append(row)
      }
      const addMore = btn('＋ Thêm / Quản lý sổ chung', () => { closePop(); document.getElementById('fbBtn')?.click() }, 'frogPickAdd')
      addMore.style.marginTop = '6px'
      pop.append(addMore)
      bookWrap.append(pop)
      setTimeout(() => { document.addEventListener('click', onDoc); document.addEventListener('keydown', onEsc) }, 0)
    }, 'pill' + (activeBook.isPersonal ? ' addPill' : ' on'))
    bookBtn.title = `Đang xem: ${getBookLabel(activeBookId)} · Mặc định khi nhập: ${getBookLabel(defBookId)}`
    bookWrap.append(bookBtn)
    titleBox.append(bookWrap)
    head.append(titleBox)

    const nav = el('div', '', 'modActions')
    nav.append(
      createPeriodPicker({
        activeMonth,
        periodMode,
        pInfo,
        monthsWithData,
        onChange: next => { activeMonth = next.activeMonth; periodMode = next.periodMode; render() }
      }),
      iconBtn('camera', 'Quét ảnh', () => openReceiptDialog({ onSaved: onSavedMonth, toast }), 'pill addPill'),
      iconBtn('clipboard', 'Dán / CSV', () => openImportDialog({ onSaved: onSavedMonth, toast }), 'pill addPill'),
      btn('＋ Thêm', () => openTxDialog({ onSaved: onSavedMonth, toast }), 'orange')
    )
    head.append(nav)
    wrap.append(head)

    // Ghi nhanh tự nhiên
    const quickCard = el('section', '', 'modCard')
    const qForm = el('div', '', 'quickFinBox')
    const qIn = document.createElement('input')
    qIn.placeholder = 'Ghi nhanh: 137k thịt MoMo, 300k học bơi SR, Thu 15tr lương…'
    const runQuick = () => {
      const parsed = parseTransactionLine(qIn.value, data.wallets, data.rules, funds)
      if (!parsed) { toast('Chưa nhận diện được số tiền (VD: 87k, 150000đ, 2.5tr).'); return }
      const fresh = readFinance()
      const dup = findDuplicateTx(fresh.items, parsed)
      if (dup && !confirm(`Ngày ${fmtDMY(parsed.day)} đã có khoản ${fmtMoney(parsed.amount)} ("${dup.note || dup.category}"). Vẫn ghi thêm?`)) return
      fresh.items.unshift(parsed)
      writeFinance(fresh)
      activeMonth = parsed.day.slice(0, 7)
      qIn.value = ''
      render()
      toast((parsed.type === 'in' ? 'Đã ghi thu +' : `Tự xếp vào "${parsed.category}" −`) + fmtMoney(parsed.amount) + ' · ' + parsed.payer)
    }
    qIn.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); runQuick() } }
    qForm.append(qIn, btn('Ghi nhanh', runQuick, 'primary'))
    quickCard.append(qForm)
    wrap.append(quickCard)

    const periodItems = data.items
      .filter(x => monthSet.has((x.day || '').slice(0, 7)))
      .sort((a, b) => (b.day || '').localeCompare(a.day || '') || (b.createdAt || 0) - (a.createdAt || 0))
    const outItems = periodItems.filter(x => x.type === 'out')
    const totalIn = periodItems.filter(x => x.type === 'in').reduce((s, x) => s + Number(x.amount || 0), 0)
    const totalOut = outItems.reduce((s, x) => s + Number(x.amount || 0), 0)
    const totalMe = outItems.filter(x => x.payer !== 'Ba chi').reduce((s, x) => s + Number(x.amount || 0), 0)
    const totalBa = outItems.filter(x => x.payer === 'Ba chi').reduce((s, x) => s + Number(x.amount || 0), 0)
    const remainFund = opening + totalIn - totalOut
    const totalPlan = allCodes.reduce((s, c) => s + (plan[c.code] || 0), 0)
    const planDiff = totalPlan - totalOut

    // KPIs
    const kpis = el('div', '', 'modKpis')
    const k1 = el('div', '', 'modKpi kpiIn'); k1.append(el('small', 'Tổng thu (Tồn đầu: ' + fmtMoney(opening) + ')'), el('strong', '+' + fmtMoney(totalIn)))
    const k2 = el('div', '', 'modKpi kpiOut'); k2.append(el('small', `Tổng chi (Mẹ: ${fmtNum(totalMe)} · Ba: ${fmtNum(totalBa)})`), el('strong', '−' + fmtMoney(totalOut)))
    const k3 = el('div', '', 'modKpi kpiBal'); k3.append(el('small', pInfo.endLabel), el('strong', (remainFund >= 0 ? '' : '−') + fmtMoney(Math.abs(remainFund)), remainFund < 0 ? 'neg' : ''))
    const k4 = el('div', '', 'modKpi'); k4.append(el('small', 'Cân đối Kế hoạch (' + fmtMoney(totalPlan) + ')'), el('strong', (planDiff >= 0 ? '+' : '−') + fmtMoney(Math.abs(planDiff)), planDiff < 0 ? 'neg' : ''))
    kpis.append(k1, k2, k3, k4)
    wrap.append(kpis)

    const layout = el('div', '', 'finLayout')
    const leftCol = el('div', '', 'modWrap'); leftCol.style.marginTop = '0'

    // Thanh lọc 1 hàng tối giản
    const filterCard = el('section', '', 'modCard')
    const filterRow = el('div', '', 'finFilterBar')
    const typeSel = document.createElement('select'); for (const [id, l] of [['all', 'Thu & Chi'], ['out', 'Chỉ Chi'], ['in', 'Chỉ Thu']]) typeSel.add(new Option(l, id)); typeSel.value = filterType
    const payerSel = document.createElement('select'); for (const [id, l] of [['all', 'Ba & Mẹ'], ['Mẹ chi', 'Mẹ chi'], ['Ba chi', 'Ba chi']]) payerSel.add(new Option(l, id)); payerSel.value = filterPayer
    const walSel = document.createElement('select'); walSel.add(new Option('Mọi ví', 'all')); for (const w of data.wallets) walSel.add(new Option(w, w)); walSel.add(new Option('＋ Thêm ví mới…', '__add_wallet__')); walSel.value = filterWallet
    const codeSel = document.createElement('select'); codeSel.add(new Option('Mọi nhóm', 'all'))
    for (const f of funds) { const og = document.createElement('optgroup'); og.label = f.name; for (const c of f.codes) og.append(new Option(c.name, c.code)); codeSel.append(og) }
    codeSel.value = filterCode
    const searchWrap = el('div', '', 'finSearchWrap')
    const searchIn = document.createElement('input'); searchIn.placeholder = '🔍 Tìm…'; searchIn.value = searchQuery
    const searchClear = btn('✕', () => { searchQuery = ''; searchIn.value = ''; searchClear.hidden = true; paintTxList(); searchIn.focus() }, 'finSearchClear')
    searchClear.title = 'Xóa từ khóa tìm kiếm'; searchClear.hidden = !searchQuery
    searchWrap.append(searchIn, searchClear)
    filterRow.append(typeSel, payerSel, walSel, codeSel, searchWrap)
    filterCard.append(filterRow)
    leftCol.append(filterCard)

    const listCard = el('section', '', 'modCard')
    leftCol.append(listCard)

    function paintTxList() {
      listCard.replaceChildren()
      const q = searchQuery.trim().toLowerCase()
      const visible = periodItems.filter(x =>
        (filterType === 'all' || x.type === filterType) &&
        (filterWallet === 'all' || x.wallet === filterWallet) &&
        (filterPayer === 'all' || (x.payer || 'Mẹ chi') === filterPayer) &&
        (filterCode === 'all' || x.code === filterCode) &&
        (!q || (x.note || '').toLowerCase().includes(q) || (x.category || '').toLowerCase().includes(q) || (x.who || '').toLowerCase().includes(q))
      )
      const lHead = el('div', '', 'modHead')
      lHead.append(el('h3', `Sổ ghi chép (${visible.length})`))
      if (visible.length) lHead.append(iconBtn('download', 'Xuất CSV', () => exportPeriodCsv(visible, activeMonth, periodMode, toast), 'smallbtn primary'))
      listCard.append(lHead)

      if (!visible.length) {
        const emp = el('div', '', 'empty')
        emp.append(el('h3', 'Chưa có giao dịch nào'), el('p', 'Gõ nhanh, quét ảnh hóa đơn hoặc bấm "＋ Thêm".', 'muted'))
        listCard.append(emp)
        return
      }
      const txList = el('div', '', 'txList')
      const frag = document.createDocumentFragment()
      for (const x of visible) {
        const r = el('div', '', 'txRow')
        const info = el('div', '', 'txInfo')
        const titleLine = el('strong', '')
        if (x.who && x.who !== 'A') titleLine.append(el('span', x.who, 'whoTag'))
        titleLine.append(document.createTextNode(x.note || x.category))
        const sub = el('small', '')
        if (filterPayer === 'all') sub.append(renderMemberIcon(x.payer || 'Mẹ chi'))
        sub.append(`${fmtDMY(x.day)} · ${x.wallet} · ${x.category}`)
        info.append(titleLine, sub)
        const amt = el('div', (x.type === 'in' ? '+' : '−') + fmtMoney(x.amount), 'txAmt ' + x.type)
        r.append(info, amt, btn('Sửa', () => openTxDialog({ tx: x, onSaved: onSavedMonth, toast }), 'smallbtn'))
        frag.append(r)
      }
      txList.append(frag)
      listCard.append(txList)
    }

    typeSel.onchange = () => { filterType = typeSel.value; paintTxList() }
    payerSel.onchange = () => { filterPayer = payerSel.value; paintTxList() }
    codeSel.onchange = () => { filterCode = codeSel.value; paintTxList() }
    walSel.onchange = () => {
      if (walSel.value === '__add_wallet__') {
        const name = prompt('Nhập tên ví mới (VD: Thẻ tín dụng, ZaloPay):')?.trim()
        if (name) {
          const fresh = readFinance()
          if (!fresh.wallets.includes(name)) { fresh.wallets.push(name); writeFinance(fresh); filterWallet = name; render(); toast('Đã thêm ví · ' + name); return }
        }
        walSel.value = filterWallet; return
      }
      filterWallet = walSel.value; paintTxList()
    }
    searchIn.oninput = () => { searchQuery = searchIn.value; searchClear.hidden = !searchQuery; paintTxList() }
    searchIn.onkeydown = e => { if (e.key === 'Escape' && searchQuery) { searchQuery = ''; searchIn.value = ''; searchClear.hidden = true; paintTxList() } }
    paintTxList()

    // Cột phải: Bảng Kế hoạch 4 Quỹ có thanh % cảnh báo & định dạng 3 số
    const planCard = el('section', '', 'modCard')
    const pHead = el('div', '', 'modHead')
    const pTitleRow = el('div', '', 'row'); pTitleRow.style.gap = '8px'
    pTitleRow.append(el('h3', `Kế hoạch ${pInfo.shortLabel}`), iconBtn('sliders', 'Quỹ', () => openFundsDialog({ onSaved: render, toast }), 'pill addPill'))
    pHead.append(pTitleRow)
    const openRow = el('div', '', 'row'); openRow.style.gap = '6px'
    const openIn = createMoneyInput(opening, num => {
      const fresh = readFinance()
      fresh.openings = { ...(fresh.openings || {}), [pInfo.firstMonth]: num }
      writeFinance(fresh)
      render()
      toast('Đã cập nhật Tồn quỹ đầu kỳ.')
    }, 'Tồn quỹ đầu kỳ')
    openRow.append(el('small', 'Tồn đầu:', 'muted'), openIn)
    pHead.append(openRow)
    planCard.append(pHead)

    const actualByCode = new Map()
    for (const x of outItems) { const c = x.code || 'T6'; actualByCode.set(c, (actualByCode.get(c) || 0) + Number(x.amount || 0)) }

    const tblWrap = el('div', '', 'planTableWrap')
    const tbl = el('table', '', 'planTable')
    const thead = tbl.createTHead().insertRow()
    for (const h of ['Khoản mục', 'Kế hoạch', 'Thực tế', 'Cân đối']) thead.append(el('th', h))
    const tbody = tbl.createTBody()

    const trTotal = tbody.insertRow(); trTotal.className = 'totalRow'
    trTotal.insertCell().textContent = 'TỔNG CHI'
    trTotal.insertCell().textContent = fmtNum(totalPlan)
    trTotal.insertCell().textContent = fmtNum(totalOut)
    const tdTotalDiff = trTotal.insertCell(); tdTotalDiff.textContent = fmtNum(planDiff); tdTotalDiff.className = planDiff < 0 ? 'over' : 'ok'

    for (const f of funds) {
      const fPlan = f.codes.reduce((s, c) => s + (plan[c.code] || 0), 0)
      const fAct = f.codes.reduce((s, c) => s + (actualByCode.get(c.code) || 0), 0)
      const fDiff = fPlan - fAct
      const pct = fPlan > 0 ? Math.round((fAct / fPlan) * 100) : (fAct > 0 ? 100 : 0)
      const lvl = pct >= 100 ? 'danger' : (pct >= 80 ? 'warn' : 'safe')
      const trF = tbody.insertRow(); trF.className = 'fundRow fundTopRow fund-' + f.id
      const tdFName = trF.insertCell(); tdFName.rowSpan = 2; tdFName.textContent = f.name
      trF.insertCell().textContent = fmtNum(fPlan)
      trF.insertCell().textContent = fmtNum(fAct)
      const tdFD = trF.insertCell(); tdFD.textContent = fmtNum(fDiff); tdFD.className = fDiff < 0 ? 'over' : 'ok'
      const trProg = tbody.insertRow(); trProg.className = 'fundRow fundProgRow fund-' + f.id
      const tdProg = trProg.insertCell(); tdProg.colSpan = 3
      const fTrack = el('div', '', 'fundProgTrack'); fTrack.title = `Đã chi ${pct}% kế hoạch ${f.name}`
      const fBar = el('i', '', lvl); fBar.style.width = Math.min(100, pct) + '%'; fTrack.append(fBar)
      tdProg.append(fTrack)

      for (const c of f.codes) {
        const cPlan = plan[c.code] || 0
        const cAct = actualByCode.get(c.code) || 0
        const cDiff = cPlan - cAct
        const trC = tbody.insertRow()
        const nameBtn = btn(c.name, () => { filterCode = filterCode === c.code ? 'all' : c.code; codeSel.value = filterCode; paintTxList() }, filterCode === c.code ? 'pill on' : '')
        nameBtn.style.cssText = 'padding:3px 6px;text-align:left;font-weight:' + (filterCode === c.code ? '700' : '500')
        trC.insertCell().append(nameBtn)
        const tdP = trC.insertCell()
        if (periodMode === 'month') {
          tdP.append(createMoneyInput(cPlan, num => {
            const fresh = readFinance()
            const cur = fresh.plans?.[activeMonth] || { ...plan }
            cur[c.code] = num
            fresh.plans = { ...(fresh.plans || {}), [activeMonth]: cur }
            writeFinance(fresh)
            render()
          }, 'Kế hoạch ' + c.name))
        } else tdP.textContent = fmtNum(cPlan)
        trC.insertCell().textContent = fmtNum(cAct)
        const tdD = trC.insertCell(); tdD.textContent = fmtNum(cDiff); tdD.className = cDiff < 0 ? 'over' : 'ok'
      }
    }
    tblWrap.append(tbl)
    planCard.append(tblWrap, el('hr'), el('h3', 'Tổng hợp theo ví'))
    const wBars = el('div', '', 'catBar')
    for (const w of data.wallets) {
      const wIn = periodItems.filter(i => i.wallet === w && i.type === 'in').reduce((s, x) => s + Number(x.amount || 0), 0)
      const wOut = periodItems.filter(i => i.wallet === w && i.type === 'out').reduce((s, x) => s + Number(x.amount || 0), 0)
      const r = el('div', '', 'catRowTop'); r.append(el('span', w), el('span', `+${fmtMoney(wIn)} / −${fmtMoney(wOut)}`))
      wBars.append(r)
    }
    planCard.append(wBars)

    layout.append(leftCol, planCard)
    wrap.append(layout)
    root.append(wrap)
  }

  return { render }
}
