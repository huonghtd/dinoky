// Điểm khởi chạy tối giản (Composition Root) — Lazy-load từng tab nghiệp vụ theo đúng tuyến
import '../../styles/main.css'
import '../../styles/habit.css'
import '../../styles/note.css'
import '../../styles/extra.css'
import lunarStarts from '../../data/lunar.json'
import { $, el, btn } from '../../shared/dom.js'
import { initTaskBoard } from '../tasks/task-board.js'
import { createHabitView } from '../habits/habit-view.js'
import { initAppShell } from './app-shell.js'

function toast(text, onUndo = null) {
  const node = $('hToast')
  if (!node) return
  node.replaceChildren(el('span', text))
  if (onUndo) node.append(btn('Hoàn tác', onUndo, 'hbt'))
  node.hidden = false
  clearTimeout(node.timer)
  node.timer = setTimeout(() => { node.hidden = true }, 5500)
}

const habitView = createHabitView(toast)

// Lazy-loaded feature view instances (chỉ tải chunk JS khi người dùng bấm đúng tab)
let socialView = null
let financeView = null
let reportLoader = null
let tabRenderToken = 0

async function renderLazyTab(tab, host) {
  const token = ++tabRenderToken
  if (tab === 'social') {
    if (!socialView) {
      host.replaceChildren(el('p', 'Đang mở Lịch đăng bài…', 'muted'))
      const { createSocialView } = await import('../social/social-view.js')
      socialView = createSocialView(toast)
    }
    if (token === tabRenderToken) socialView.render(host)
  } else if (tab === 'finance') {
    if (!financeView) {
      host.replaceChildren(el('p', 'Đang mở Sổ thu chi…', 'muted'))
      const { createFinanceView } = await import('../finance/finance-view.js')
      financeView = createFinanceView(toast)
    }
    if (token === tabRenderToken) financeView.render(host)
  }
}

async function renderLazyReportDashboard(slot, ctx) {
  if (!reportLoader) reportLoader = import('../report/report-summary.js')
  const { buildReportDashboard } = await reportLoader
  if (slot.isConnected) slot.replaceChildren(buildReportDashboard(ctx))
}

const board = initTaskBoard({
  lunarStarts,
  toast,
  onMountHabit: (root, type) => habitView.mount(root, type),
  onRenderTab: renderLazyTab,
  onRenderReportDashboard: renderLazyReportDashboard
})

initAppShell({
  reloadAll: () => {
    habitView.reload()
    board.reload()
  },
  renderAll: () => board.render(),
  toast
})
