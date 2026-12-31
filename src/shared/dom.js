// Helper DOM tối giản dùng chung cho các view
import { fmtNum, parseMoneyStr } from './text-vn.js'

export const $ = id => document.getElementById(id)

export function el(tag, text = '', cls = '') {
  const n = document.createElement(tag)
  if (text) n.textContent = text
  if (cls) n.className = cls
  return n
}

export function btn(text, fn, cls = '') {
  const b = el('button', text, cls)
  b.type = 'button'
  b.onclick = fn
  return b
}

export function createMoneyInput(initialVal, onCommit, ariaLabel = '') {
  const inp = document.createElement('input')
  inp.type = 'text'
  inp.inputMode = 'numeric'
  inp.className = 'planInput'
  inp.value = fmtNum(initialVal)
  if (ariaLabel) inp.setAttribute('aria-label', ariaLabel)
  inp.onfocus = () => {
    const num = parseMoneyStr(inp.value)
    inp.value = num ? String(num) : ''
    inp.select()
  }
  const commit = () => {
    const num = parseMoneyStr(inp.value)
    inp.value = fmtNum(num)
    if (num !== Math.round(Number(initialVal) || 0)) onCommit(num)
  }
  inp.onblur = commit
  inp.onkeydown = e => {
    if (e.key === 'Enter') {
      e.preventDefault()
      inp.blur()
    }
  }
  return inp
}

let toastTimer = null
export function showToast(msg, ms = 3200) {
  const t = document.getElementById('hToast')
  if (!t) return
  clearTimeout(toastTimer)
  t.textContent = msg
  t.hidden = false
  toastTimer = setTimeout(() => { t.hidden = true }, ms)
}
