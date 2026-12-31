// Giao diện Quản lý bài đăng mạng xã hội (lazy-loaded khi mở tab Bài đăng)
import { readSocial, writeSocial } from '../../shared/storage.js'
import { todayVN, fmtDMY } from '../../shared/date-vn.js'
import { el, btn } from '../../shared/dom.js'
import { SOCIAL_STATUS_LIST, CHANNEL_ICONS, parseSocialEntry } from './social-parser.js'

export function createSocialView(toast) {
  let activeChannel = 'all'
  let activeStatus = 'all'
  let searchQuery = ''
  let hostNode = null
  let quickDraft = ''
  let socialRec = null

  function stopSocialVoice() {
    if (socialRec) {
      try { socialRec.stop() } catch {}
      socialRec = null
    }
  }

  function openChannelDialog(ch = null) {
    const data = readSocial()
    const d = el('dialog', '', 'modDialog')
    d.append(el('h2', ch ? 'Sửa kênh mạng xã hội' : 'Thêm kênh mạng xã hội mới'))

    const nameIn = document.createElement('input')
    nameIn.maxLength = 60
    nameIn.placeholder = 'Ví dụ: TikTok ChillDino, Zalo OA, Threads…'
    nameIn.value = ch?.name || ''
    d.append(el('label', 'Tên kênh'), nameIn)

    let chosenIcon = ch?.icon || '📣'
    d.append(el('label', 'Biểu tượng'))
    const iconRow = el('div', '', 'pillBar')
    for (const ic of CHANNEL_ICONS) {
      const b = btn(ic, () => {
        chosenIcon = ic
        for (const c of iconRow.children) c.classList.toggle('on', c === b)
      }, 'pill' + (ic === chosenIcon ? ' on' : ''))
      iconRow.append(b)
    }
    d.append(iconRow)

    const urlIn = document.createElement('input')
    urlIn.type = 'url'
    urlIn.placeholder = 'https://...'
    urlIn.value = ch?.url || ''
    d.append(el('label', 'Đường dẫn kênh (không bắt buộc)'), urlIn)

    const err = el('p', '', 'late')
    d.append(err, el('hr'))

    const foot = el('div', '', 'row')
    if (ch) {
      const delBtn = btn('Xóa kênh', () => {
        if (data.channels.length <= 1) { err.textContent = 'Cần giữ lại ít nhất 1 kênh.'; return }
        if (!confirm(`Xóa kênh "${ch.name}"? Các bài đã tạo thuộc kênh này vẫn được giữ lại.`)) return
        data.channels = data.channels.filter(c => c.id !== ch.id)
        if (activeChannel === ch.id) activeChannel = 'all'
        writeSocial(data)
        d.close()
        render()
        toast('Đã xóa kênh · ' + ch.name)
      })
      delBtn.style.color = '#b42318'
      foot.append(delBtn)
    }
    foot.append(el('div', '', 'grow'), btn('Hủy', () => d.close()))
    foot.append(btn(ch ? 'Lưu kênh' : 'Thêm kênh', () => {
      const name = nameIn.value.trim()
      if (!name) { err.textContent = 'Chị nhập tên kênh nhé.'; return }
      if (!ch && data.channels.some(c => c.name.toLowerCase() === name.toLowerCase())) {
        err.textContent = 'Kênh này đã tồn tại.'
        return
      }
      if (ch) {
        const target = data.channels.find(c => c.id === ch.id)
        if (target) Object.assign(target, { name, icon: chosenIcon, url: urlIn.value.trim() })
      } else {
        data.channels.push({ id: 'ch-' + crypto.randomUUID().slice(0, 8), name, icon: chosenIcon, url: urlIn.value.trim() })
      }
      writeSocial(data)
      d.close()
      render()
      toast((ch ? 'Đã cập nhật kênh · ' : 'Đã thêm kênh · ') + name)
    }, 'primary'))

    d.append(foot)
    d.onclose = () => d.remove()
    document.body.append(d)
    d.showModal()
    nameIn.focus()
  }

  function openPostDialog(post = null) {
    const data = readSocial()
    const d = el('dialog', '', 'modDialog')
    d.append(el('h2', post?.id ? 'Chỉnh sửa bài đăng' : 'Thêm bài đăng mới'))

    const titleIn = document.createElement('input')
    titleIn.maxLength = 180
    titleIn.placeholder = 'Ví dụ: Chia sẻ 5 mẹo học tiếng Anh cùng Dino'
    titleIn.value = post?.title || ''
    d.append(el('label', 'Tiêu đề / Chủ đề bài đăng'), titleIn)

    const grid1 = el('div', '', 'row2')
    const chSel = document.createElement('select')
    for (const c of data.channels) chSel.add(new Option(`${c.icon} ${c.name}`, c.id))
    chSel.value = post?.channelId || (activeChannel !== 'all' ? activeChannel : data.channels[0]?.id || '')
    const chBox = el('div'); chBox.append(el('label', 'Kênh đăng'), chSel)

    const stSel = document.createElement('select')
    for (const s of SOCIAL_STATUS_LIST) stSel.add(new Option(s.label, s.id))
    stSel.value = post?.status || 'idea'
    const stBox = el('div'); stBox.append(el('label', 'Trạng thái'), stSel)
    grid1.append(chBox, stBox)
    d.append(grid1)

    const grid2 = el('div', '', 'row2')
    const dayIn = document.createElement('input'); dayIn.type = 'date'; dayIn.value = post?.day || todayVN()
    const timeIn = document.createElement('input'); timeIn.type = 'time'; timeIn.value = post?.time || ''
    const dayBox = el('div'); dayBox.append(el('label', 'Ngày dự kiến / Ngày đăng'), dayIn)
    const timeBox = el('div'); timeBox.append(el('label', 'Giờ đăng'), timeIn)
    grid2.append(dayBox, timeBox)
    d.append(grid2)

    const urlIn = document.createElement('input'); urlIn.type = 'url'; urlIn.placeholder = 'https://...'; urlIn.value = post?.link || ''
    const noteIn = document.createElement('textarea'); noteIn.rows = 4; noteIn.maxLength = 4000; noteIn.placeholder = 'Ghi dàn ý, caption hoặc ghi chú quay dựng…'; noteIn.value = post?.content || ''
    const err = el('p', '', 'late')
    d.append(el('label', 'Link bài viết / tài liệu'), urlIn, el('label', 'Nội dung / Caption'), noteIn, err, el('hr'))

    const foot = el('div', '', 'row')
    if (post?.id) {
      const delBtn = btn('Xóa bài', () => {
        if (!confirm('Xóa bài đăng này?')) return
        data.posts = data.posts.filter(p => p.id !== post.id)
        writeSocial(data)
        d.close()
        render()
        toast('Đã xóa bài đăng.')
      })
      delBtn.style.color = '#b42318'
      foot.append(delBtn)
    }
    foot.append(el('div', '', 'grow'), btn('Hủy', () => d.close()))
    foot.append(btn(post?.id ? 'Lưu thay đổi' : 'Lưu bài đăng', () => {
      const title = titleIn.value.trim()
      if (!title) { err.textContent = 'Chị nhập tiêu đề bài đăng nhé.'; return }
      const item = {
        id: post?.id || crypto.randomUUID(),
        title,
        channelId: chSel.value,
        status: stSel.value,
        day: dayIn.value,
        time: timeIn.value,
        link: urlIn.value.trim(),
        content: noteIn.value.trim(),
        updatedAt: Date.now()
      }
      if (post?.id) {
        const idx = data.posts.findIndex(p => p.id === post.id)
        if (idx >= 0) data.posts[idx] = item
      } else {
        data.posts.unshift(item)
      }
      writeSocial(data)
      d.close()
      render()
      toast((post?.id ? 'Đã cập nhật bài · ' : 'Đã thêm bài · ') + title)
    }, 'primary'))

    d.append(foot)
    d.onclose = () => d.remove()
    document.body.append(d)
    d.showModal()
    titleIn.focus()
  }

  function render(root = hostNode) {
    if (!root) return
    hostNode = root
    stopSocialVoice()
    const data = readSocial()
    const chMap = new Map(data.channels.map(c => [c.id, c]))
    root.replaceChildren()

    const wrap = el('div', '', 'modWrap')

    // Khung nhập nhanh bài đăng bằng gõ chữ hoặc giọng nói tiếng Việt
    const hero = el('section', '', 'hero socialHero')
    const qForm = document.createElement('form')
    qForm.className = 'socialQuickForm'
    const qInput = document.createElement('textarea')
    qInput.rows = 1; qInput.maxLength = 600
    qInput.placeholder = 'Nói hoặc gõ bài đăng (VD: 19h mai Fanpage 5 mẹo học tiếng Anh)…'
    qInput.value = quickDraft
    qInput.setAttribute('aria-label', 'Nhập nhanh bài đăng bằng gõ hoặc nói tiếng Việt')

    const micBtn = document.createElement('button')
    micBtn.type = 'button'; micBtn.className = 'socialMicBtn'; micBtn.title = 'Nói tiếng Việt'; micBtn.setAttribute('aria-label', 'Nói tiếng Việt')
    micBtn.innerHTML = '<svg width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0014 0v-2M12 19v3M8 22h8"/></svg>'

    const sendBtn = document.createElement('button')
    sendBtn.type = 'submit'; sendBtn.className = 'orange socialSendBtn'
    sendBtn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M21 3L3 10l8 3 3 8zM11 13L21 3"/></svg>Gửi'

    qForm.append(qInput, micBtn, sendBtn)
    const voiceInfo = el('div', '', 'socialVoiceInfo')
    const previewBar = el('div', '', 'socialPreviewBar')
    const fallbackCh = activeChannel !== 'all' ? activeChannel : (data.channels[0]?.id || '')

    function paintPreview() {
      previewBar.replaceChildren()
      const parsed = parseSocialEntry(qInput.value, data.channels, fallbackCh)
      if (!parsed) { previewBar.hidden = true; return }
      previewBar.hidden = false
      const ch = chMap.get(parsed.channelId)
      const st = SOCIAL_STATUS_LIST.find(x => x.id === parsed.status) || SOCIAL_STATUS_LIST[0]
      previewBar.append(
        el('span', ch ? `${ch.icon} ${ch.name}` : 'Chưa chọn kênh', 'chBadge'),
        el('span', st.label, 'stBadge st-' + st.id),
        el('span', '📅 ' + (fmtDMY(parsed.day) || 'Chưa đặt ngày') + (parsed.time ? ' · ' + parsed.time : ''), 'stBadge')
      )
      if (parsed.link) previewBar.append(el('span', '🔗 Có link', 'stBadge'))
      if (parsed.content) previewBar.append(el('span', '📝 Có ghi chú', 'stBadge'))
      previewBar.append(btn('✎ Sửa chi tiết', () => openPostDialog(parsed), 'pill'))
    }

    function commitQuickPost() {
      const parsed = parseSocialEntry(qInput.value, data.channels, fallbackCh)
      if (!parsed || !parsed.title) { qInput.focus(); return }
      const cur = readSocial()
      cur.posts.unshift({ id: crypto.randomUUID(), ...parsed, updatedAt: Date.now() })
      writeSocial(cur)
      quickDraft = ''
      const ch = chMap.get(parsed.channelId)
      const st = SOCIAL_STATUS_LIST.find(x => x.id === parsed.status)
      render()
      toast(`Đã thêm bài (${ch ? ch.name : ''} · ${st ? st.label : ''}): ${parsed.title}`)
    }

    qForm.onsubmit = e => { e.preventDefault(); stopSocialVoice(); commitQuickPost() }
    qInput.oninput = () => {
      quickDraft = qInput.value
      qInput.style.height = 'auto'
      qInput.style.height = Math.min(120, qInput.scrollHeight) + 'px'
      paintPreview()
    }
    qInput.onkeydown = e => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); commitQuickPost() }
    }

    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition
    micBtn.onclick = () => {
      if (!Speech) { voiceInfo.textContent = 'Trình duyệt này chưa hỗ trợ nhận dạng giọng nói.'; return }
      if (socialRec) { stopSocialVoice(); micBtn.classList.remove('on'); voiceInfo.textContent = ''; return }
      const rec = new Speech()
      rec.lang = 'vi-VN'; rec.interimResults = true; rec.continuous = false
      socialRec = rec
      micBtn.classList.add('on')
      voiceInfo.textContent = '🎙️ Đang nghe tiếng Việt…'
      const baseText = qInput.value.trim()
      rec.onresult = ev => {
        let spoken = ''
        for (let i = 0; i < ev.results.length; i++) spoken += ev.results[i][0].transcript
        qInput.value = (baseText ? baseText + ' ' : '') + spoken.trim()
        quickDraft = qInput.value
        paintPreview()
      }
      rec.onerror = ev => { voiceInfo.textContent = ev.error === 'not-allowed' ? 'Chưa cấp quyền micro.' : 'Chưa nghe rõ, chị bấm nói lại nhé.' }
      rec.onend = () => {
        socialRec = null; micBtn.classList.remove('on')
        voiceInfo.textContent = qInput.value.trim() ? 'Đã nhận giọng nói — bấm Gửi để lưu.' : ''
      }
      try { rec.start() } catch { socialRec = null; micBtn.classList.remove('on') }
    }

    hero.append(qForm, voiceInfo, previewBar)
    wrap.append(hero)
    paintPreview()

    const head = el('div', '', 'modHead')
    head.append(el('h2', 'Bài đăng'))
    const actions = el('div', '', 'modActions')
    actions.append(btn('＋ Kênh', () => openChannelDialog(), 'pill addPill'), btn('＋ Bài mới', () => openPostDialog(), 'orange'))
    head.append(actions)
    wrap.append(head)

    // KPIs
    const kpis = el('div', '', 'modKpis')
    for (const st of SOCIAL_STATUS_LIST) {
      const count = data.posts.filter(p => p.status === st.id && (activeChannel === 'all' || p.channelId === activeChannel)).length
      const box = el('div', '', 'modKpi' + (st.id === 'published' ? ' kpiIn' : st.id === 'draft' ? ' kpiOut' : ''))
      box.append(el('small', st.label), el('strong', String(count)))
      kpis.append(box)
    }
    wrap.append(kpis)

    // Kênh
    const chCard = el('section', '', 'modCard')
    const chTop = el('div', '', 'modHead')
    chTop.append(el('h3', 'Kênh (' + data.channels.length + ')'))
    chCard.append(chTop)

    const chBar = el('div', '', 'pillBar')
    chBar.style.marginTop = '10px'
    chBar.append(btn(`Tất cả (${data.posts.length})`, () => { activeChannel = 'all'; render() }, 'pill' + (activeChannel === 'all' ? ' on' : '')))
    for (const c of data.channels) {
      const cnt = data.posts.filter(p => p.channelId === c.id).length
      const pill = el('span', '', 'pill' + (activeChannel === c.id ? ' on' : ''))
      pill.style.cursor = 'pointer'
      const lbl = el('span', `${c.icon} ${c.name} (${cnt})`)
      lbl.onclick = () => { activeChannel = c.id; render() }
      const ed = btn('✎', e => { e.stopPropagation(); openChannelDialog(c) })
      ed.style.padding = '0 4px'; ed.style.fontSize = '12px'; ed.style.color = 'inherit'
      pill.append(lbl, ed)
      chBar.append(pill)
    }
    chCard.append(chBar)
    wrap.append(chCard)

    // Bộ lọc trạng thái + tìm kiếm trực tiếp (không rebuild toàn trang)
    const filterRow = el('div', '', 'modHead')
    const stBar = el('div', '', 'pillBar')
    const stBtns = new Map()
    for (const [id, lbl] of [['all', 'Tất cả'], ...SOCIAL_STATUS_LIST.map(s => [s.id, s.label])]) {
      const b = btn(lbl, () => {
        activeStatus = id
        for (const [k, node] of stBtns) node.classList.toggle('on', k === activeStatus)
        paintPosts()
      }, 'pill' + (activeStatus === id ? ' on' : ''))
      stBtns.set(id, b)
      stBar.append(b)
    }
    const searchIn = document.createElement('input')
    searchIn.placeholder = '🔍 Tìm bài đăng…'
    searchIn.style.width = 'min(260px, 100%)'
    searchIn.value = searchQuery
    filterRow.append(stBar, searchIn)
    wrap.append(filterRow)

    const listHost = el('div')
    wrap.append(listHost)

    function paintPosts() {
      listHost.replaceChildren()
      const q = searchQuery.trim().toLowerCase()
      const filtered = data.posts
        .filter(p => (activeChannel === 'all' || p.channelId === activeChannel))
        .filter(p => (activeStatus === 'all' || p.status === activeStatus))
        .filter(p => !q || (p.title || '').toLowerCase().includes(q) || (p.content || '').toLowerCase().includes(q))
        .sort((a, b) => (b.day || '').localeCompare(a.day || '') || (b.updatedAt || 0) - (a.updatedAt || 0))

      if (!filtered.length) {
        const emptyCard = el('section', '', 'modCard empty')
        emptyCard.append(el('h3', 'Chưa có bài đăng nào'), btn('＋ Thêm bài đầu tiên', () => openPostDialog(), 'orange'))
        listHost.append(emptyCard)
        return
      }
      const grid = el('div', '', 'postGrid')
      const frag = document.createDocumentFragment()
      for (const p of filtered) {
        const ch = chMap.get(p.channelId) || { icon: '📣', name: 'Kênh đã xóa' }
        const stObj = SOCIAL_STATUS_LIST.find(s => s.id === p.status) || SOCIAL_STATUS_LIST[0]
        const card = el('article', '', 'postItem st-' + p.status)
        const top = el('div', '', 'postTop')
        top.append(el('span', `${ch.icon} ${ch.name}`, 'chBadge'), el('span', stObj.label, 'stBadge st-' + p.status))
        card.append(top, el('h4', p.title, 'postTitle'))
        if (p.content) card.append(el('p', p.content.slice(0, 220) + (p.content.length > 220 ? '…' : ''), 'postNote'))

        const foot = el('div', '', 'postFoot')
        foot.append(el('span', '📅 ' + (fmtDMY(p.day) || 'Chưa đặt ngày') + (p.time ? ' · ' + p.time : '')))
        const acts = el('div', '', 'row')
        acts.style.gap = '6px'
        if (p.link) {
          const a = el('a', 'Mở link ↗')
          a.href = p.link; a.target = '_blank'; a.rel = 'noopener'
          acts.append(a)
        }
        if (p.status !== 'published') {
          acts.append(btn('✓ Đã đăng', () => {
            const fresh = readSocial()
            const target = fresh.posts.find(x => x.id === p.id)
            if (target) { target.status = 'published'; target.updatedAt = Date.now() }
            writeSocial(fresh)
            render()
            toast('Đã đánh dấu đã đăng · ' + p.title)
          }, 'smallbtn primary'))
        }
        acts.append(btn('Sửa', () => openPostDialog(p), 'smallbtn'))
        foot.append(acts)
        card.append(foot)
        frag.append(card)
      }
      grid.append(frag)
      listHost.append(grid)
    }

    searchIn.oninput = () => { searchQuery = searchIn.value; paintPosts() }
    paintPosts()
    root.append(wrap)
  }

  return { render }
}
