// Nhập liệu giọng nói tiếng Việt, cài đặt micro & khung Xem trước bản nháp (#draftPlan)
import { $, el, btn } from '../../shared/dom.js'
import { todayVN } from '../../shared/date-vn.js'
import { QUADRANT_NAMES, classifyTasks, briefMode, categoryOf, quadrant, taskTarget } from './task-domain.js'

export function initTaskVoice({ isBusy, draftNoteBox }) {
  let voice = null
  let reviewDraft = null
  let reviewFrame = 0
  let voiceOriginal = ''

  const input = $('cmd')
  const voiceStatus = $('voiceStatus')
  const mic = $('mic')
  const fallback = $('deviceVoice')
  const devices = navigator.mediaDevices
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition
  const dlg = $('audioDialog'), listMic = $('deviceList'), infoMic = $('audioInfo'), meter = $('volumeMeter'), testBtn = $('testAudio')
  const canMic = !!devices?.getUserMedia && document.featurePolicy?.allowsFeature('microphone') !== false
  const blockedMic = 'Trình duyệt đang chặn micro. Hãy cho phép micro trong quyền của trang hoặc mở lịch bằng Chrome.'
  const keyMic = 'lich.micro'
  let chosen = '', sessionMic = 0, streamMic, ctxMic, timerMic, frameMic
  try { chosen = localStorage.getItem(keyMic) || '' } catch {}

  function endAudio() {
    sessionMic++
    clearTimeout(timerMic)
    cancelAnimationFrame(frameMic)
    streamMic?.getTracks().forEach(t => t.stop())
    streamMic = null
    ctxMic?.close().catch(() => {})
    ctxMic = null
    meter.value = 0
    testBtn.textContent = 'Thử micro'
  }

  function resizeDraft() {
    input.style.height = 'auto'
    input.style.height = Math.min(document.querySelector('.expanded') ? innerHeight * 0.45 : Math.max(72, innerHeight * 0.25), input.scrollHeight + 2) + 'px'
  }

  function micState(active, label = 'Nói tiếng Việt') {
    mic.classList.toggle('on', active)
    mic.title = label
    mic.setAttribute('aria-label', label)
    mic.setAttribute('aria-pressed', String(active))
    $('send').disabled = active
    $('chat').classList.toggle('listening', active)
    $('stopLabel').hidden = !active
    $('stopLabel').textContent = label
  }

  function stopVoice() {
    endAudio()
    const prev = voice
    voice = null
    voiceStatus.textContent = ''
    micState(false)
    fallback.hidden = true
    $('draftPlan').hidden = !reviewDraft || reviewDraft.raw !== input.value.trim()
    if (prev) try { prev.abort() } catch {}
  }

  function focusEntry() {
    stopVoice()
    input.focus({ preventScroll: true })
  }

  const reasonMic = e => ({
    NotAllowedError: 'Chưa có quyền dùng micro. Cho phép trang và trình duyệt truy cập micro trong cài đặt thiết bị.',
    NotFoundError: 'Không tìm thấy micro. Kiểm tra kết nối thiết bị.',
    OverconstrainedError: 'Micro đã chọn không còn kết nối. Hãy chọn lại.',
    NotReadableError: 'Không mở được micro. Thử đóng ứng dụng khác đang dùng thiết bị.'
  })[e.name] || 'Không mở được micro. Kiểm tra thiết bị trong cài đặt âm thanh.'

  async function openMic(id, n) {
    const s = await devices.getUserMedia({ audio: id ? { deviceId: { exact: id } } : true })
    if (n !== sessionMic) { s.getTracks().forEach(t => t.stop()); return }
    streamMic = s
    return s
  }

  async function refreshMic(id, n) {
    if (!devices?.enumerateDevices) return
    const inputs = (await devices.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default')
    if (n !== sessionMic || !dlg.open) return
    listMic.replaceChildren(new Option('Mặc định của hệ thống', ''))
    inputs.forEach((d, i) => listMic.add(new Option(d.label || 'Micro ' + (i + 1), d.deviceId)))
    if (inputs.some(d => d.deviceId === id)) listMic.value = id
    else if (id && !streamMic) { listMic.add(new Option('Micro đã lưu · cần kiểm tra', id)); listMic.value = id }
  }

  $('micSetup').onclick = () => {
    stopVoice()
    dlg.showModal()
    infoMic.textContent = canMic ? 'Bấm Thử micro và chọn Cho phép để hiện tên thiết bị.' : blockedMic
    testBtn.disabled = !canMic
    refreshMic(chosen, sessionMic).catch(() => {})
  }
  dlg.onclose = () => { if (!voice) endAudio() }
  $('cancelAudio').onclick = $('closeAudio').onclick = () => dlg.close()
  $('saveAudio').onclick = () => {
    chosen = listMic.value
    dlg.close()
    try { localStorage.setItem(keyMic, chosen); voiceStatus.textContent = 'Đã chọn ' + listMic.selectedOptions[0].text + ' trên trình duyệt này.' }
    catch { voiceStatus.textContent = 'Chỉ áp dụng lựa chọn trong lần mở này.' }
  }
  listMic.onchange = () => { endAudio(); infoMic.textContent = 'Bấm Thử micro để kiểm tra thiết bị vừa chọn.' }
  devices?.addEventListener?.('devicechange', () => refreshMic(listMic.value, sessionMic).catch(() => {}))

  testBtn.onclick = async () => {
    if (ctxMic) { endAudio(); infoMic.textContent = 'Đã dừng thử.'; return }
    endAudio()
    const n = sessionMic, id = listMic.value
    try {
      ctxMic = new (window.AudioContext || window.webkitAudioContext)()
      ctxMic.resume().catch(() => {})
      testBtn.textContent = 'Dừng thử'
      infoMic.textContent = 'Đang chờ quyền dùng micro…'
      const s = await openMic(id, n)
      if (!s) return
      refreshMic(id, n).catch(() => {})
      const a = ctxMic.createAnalyser()
      ctxMic.createMediaStreamSource(s).connect(a)
      const data = new Float32Array(a.fftSize)
      let heard = false
      infoMic.textContent = 'Hãy nói thử và quan sát thanh âm lượng.'
      function sample() {
        if (n !== sessionMic) return
        a.getFloatTimeDomainData(data)
        let sum = 0
        for (const v of data) sum += v * v
        meter.value = Math.min(100, 500 * Math.sqrt(sum / data.length))
        if (meter.value > 3 && !heard) { heard = true; infoMic.textContent = 'Đã nhận âm thanh. Đang thử micro…' }
        frameMic = requestAnimationFrame(sample)
      }
      sample()
      timerMic = setTimeout(() => { endAudio(); infoMic.textContent = heard ? 'Micro đã nhận âm thanh.' : 'Chưa nhận được âm thanh. Kiểm tra nút tắt tiếng hoặc chọn micro khác.' }, 10000)
    } catch (e) { if (n === sessionMic) { endAudio(); infoMic.textContent = reasonMic(e) } }
  }

  function pickWords(result) {
    const first = result[0]?.transcript?.trim() || ''
    const key = t => t.toLowerCase().replace(/\b(?:lenice|landing[ -]*page|lan(?:ding| đinh| đing) (?:pây|pết|pây giơ))\b/iu, '#').replace(/[.,!?]+$/, '')
    if (!key(first).includes('#')) return first
    for (const alt of Array.from(result).slice(1)) {
      const other = alt.transcript?.trim() || ''
      if (/\blanding[ -]*page\b/iu.test(other) && key(other) === key(first)) return other
    }
    return first
  }

  function cleanSpeech(text) {
    text = text.replace(/\blanding[ -]*page\b/giu, 'Landing Page')
      .replace(/(^|[\s,;])((?:nhắc\s+(?:(?:cho\s+)?(?:chị|tôi|mình|em)\s+)?việc|làm|sửa|thiết kế|tạo|cập nhật|kiểm tra|hoàn thiện)[\s,:]+)lenice(?=[\s.,!?;]|$)/giu, '$1$2Landing Page')
      .replace(/\b(?:lan đinh|lan đing|landing|lending) (?:pây giơ|page|pết|pây)(?=[\s.,!?;]|$)/giu, 'Landing Page')
    return text.trim().replace(/^(?:này|mày) mai(?=\s)/iu, 'Ngày mai').replace(/\b(hộp|hợp) nhóm(?=[\s.,!?]|$)/giu, 'họp nhóm')
  }

  function draft(prefix, text) {
    const cleaned = cleanSpeech(text)
    voiceOriginal = cleaned !== text.trim() ? [prefix.trimEnd(), text.trim()].filter(Boolean).join(' ').slice(0, 700) : ''
    const full = [prefix.trimEnd(), cleaned].filter(Boolean).join(' ')
    input.value = full.slice(0, 700)
    resizeDraft()
    input.scrollTop = input.scrollHeight
    return full.length > 700
  }

  function showVoicePlan(quiet = false) {
    cancelAnimationFrame(reviewFrame)
    const raw = input.value.trim(), line = raw.replace(/[.!?]+$/u, ''), box = $('draftPlan')
    box.hidden = true
    const previous = reviewDraft
    reviewDraft = null
    if (!line || briefMode(line) || /^(?:Dino(?: ơi)?[,! ]+)?(?:dời|đổi lịch|chuyển lịch|lùi lịch) /iu.test(line)) return
    try {
      const items = classifyTasks(raw)
      if (!items.length) return
      const keys = items.map(j => JSON.stringify(j))
      const jobs = items.map((j, i) => (keys[i] === previous?.keys[i] ? previous.all[i] : j))
      const draftObj = (reviewDraft = { raw, keys, all: jobs, jobs: jobs.filter(j => !j.omit) })
      const header = el('strong', '')
      const count = () => { header.textContent = 'Xem trước · ' + draftObj.jobs.length + ' việc · Chưa lưu' }
      count()
      const list = document.createDocumentFragment()
      list.append(header)
      jobs.forEach((j, i) => {
        const row = el('div', '', 'reviewRow')
        const field = (type, label, value, edit) => {
          const x = el(type === 'select' ? 'select' : 'input', '')
          if (type === 'select') QUADRANT_NAMES.forEach((name, n) => x.add(new Option(name, n)))
          else x.type = type
          x.value = value
          x.setAttribute('aria-label', label + ' ' + (i + 1))
          x.oninput = () => edit(x.value)
          row.append(x)
          return x
        }
        const dest = el('small', '')
        const update = () => { dest.textContent = taskTarget(j); sel.value = quadrant(j, todayVN()) }
        const title = field('text', 'Tên việc', j.title, v => { j.title = v.trim(); j.meta.group = categoryOf(j.title); update() })
        title.maxLength = 180
        const sel = field('select', 'Nhóm ma trận', quadrant(j, todayVN()), v => { j.meta.quad = +v; j.meta.p = [1, 2, 3, 3][+v]; j.meta.star = +v === 0 })
        const day = field('date', 'Ngày', j.day, v => { j.day = v; update() })
        field('time', 'Giờ', j.time, v => { j.time = v; if (v && !j.day) day.value = j.day = todayVN(); update() })
        const omit = btn('', () => { j.omit = !j.omit; draftObj.jobs = jobs.filter(x => !x.omit); draw(); count() })
        function draw() {
          omit.textContent = j.omit ? 'Phục hồi' : 'Bỏ'
          omit.setAttribute('aria-label', omit.textContent + ' dòng ' + (i + 1))
          row.classList.toggle('omitted', !!j.omit)
          row.querySelectorAll('input,select').forEach(x => { x.disabled = !!j.omit })
        }
        row.append(dest, omit)
        draw(); update(); list.append(row, draftNoteBox(j, i))
      })
      if (jobs.length > 1) list.append(btn('Gửi các dòng đã chọn', () => { if (!isBusy() && !voice) $('chat').requestSubmit() }, 'orange'))
      box.replaceChildren(list)
      box.hidden = false
    } catch (error) {
      if (!quiet) voiceStatus.textContent = error.message + ' Chưa lưu.'
      else if (line) { box.textContent = error.message; box.hidden = false }
    }
  }

  const reviewMsg = 'Chị có thể sửa hoặc nói tiếp. Bấm Gửi để lưu.'
  function feedback(msg, alternative = false) {
    stopVoice()
    voiceStatus.textContent = msg
    fallback.hidden = !alternative
    if (msg === reviewMsg) {
      showVoicePlan()
      if (voiceOriginal && !$('draftPlan').hidden) {
        const original = voiceOriginal, undo = el('button', 'Dùng lại lời gốc')
        undo.type = 'button'
        undo.onclick = () => { input.value = original; resizeDraft(); input.dispatchEvent(new Event('input')); input.focus() }
        $('draftPlan').append(el('div', 'Nghe được “' + original + '”'), undo)
      }
    }
  }

  function speechHelp(msg) {
    const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && navigator.platform === 'MacIntel')
    const help = mobile ? 'Mở bằng Chrome trên Android hoặc Safari trên iPhone. Chị cũng có thể chạm ô nhập và dùng micro bàn phím.' : /Windows/i.test(navigator.userAgent) ? 'Ô nhập đã sẵn sàng. Nhấn Windows + H để đọc hoặc thử nút micro trong Chrome.' : 'Mở Dino trong Chrome hoặc dùng đọc chính tả của bàn phím.'
    feedback(msg + ' ' + help, true)
    if (!mobile) input.focus()
  }

  const trackSupport = !!Speech && !/Android|iPhone|iPad|iPod|Electron|Edg\//i.test(navigator.userAgent) && Number(navigator.userAgent.match(/Chrome\/(\d+)/)?.[1]) >= 135
  $('fileGroup').hidden = !trackSupport
  $('audioHint').textContent = Speech
    ? 'Nhận tiếng Việt bằng trình duyệt. ' + (trackSupport ? 'Chị có thể chọn micro ở trên.' : 'Nút Nói dùng micro mặc định của trình duyệt.')
    : 'Trình duyệt này chưa hỗ trợ nhận giọng nói. Chị vẫn có thể dùng đọc chính tả trên bàn phím.'
  fallback.onclick = () => { focusEntry(); voiceStatus.textContent = /Windows/.test(navigator.userAgent) ? 'Nhấn Windows + H để đọc vào ô này, hoặc gõ nội dung.' : 'Dùng micro trên bàn phím hoặc gõ nội dung.' }

  async function browserTalk(file = null) {
    voiceOriginal = ''
    stopVoice()
    if (!Speech) return speechHelp('Trình duyệt này chưa hỗ trợ nhận giọng nói.')
    if (document.hidden) return feedback('Mở lại trang Dino để nói.')
    const initial = input.value, revision = sessionMic
    let active = null, retryTimer, deadline, watch, stopping = false, limited = false, failures = 0, restarts = 0, track, source
    const current = () => voice === job
    const job = {
      abort() { clearTimeout(retryTimer); clearTimeout(deadline); clearTimeout(watch); const prev = active; active = null; if (prev) try { prev.abort() } catch {} },
      finish() {
        if (stopping || !current()) return
        stopping = true; clearTimeout(retryTimer); clearTimeout(watch)
        if (!active) return complete()
        voiceStatus.textContent = 'Đang hoàn tất câu…'
        watch = setTimeout(complete, 2200)
        try { active.stop() } catch { complete() }
      }
    }
    voice = job
    micState(true, 'Dừng')
    const complete = () => {
      if (!current()) return
      feedback(limited ? 'Đã đạt 700 ký tự. Kiểm tra phần cuối trước khi gửi.' : input.value !== initial ? reviewMsg : 'Chưa nghe rõ. Chị thử nói lại nhé.')
    }
    function connect() {
      if (!current() || stopping) return
      if (document.hidden) return stopVoice()
      const prefix = input.value
      let r, gotWords = false
      const valid = () => current() && active === r
      const disconnect = (code = 'end') => {
        if (!valid()) return
        clearTimeout(watch); active = null
        try { r.abort() } catch {}
        if (stopping || limited) return complete()
        if (document.hidden) return stopVoice()
        if (code === 'not-allowed' || code === 'service-not-allowed') return speechHelp('Chưa có quyền nhận giọng nói.')
        if (code === 'audio-capture') return feedback('Không thu được âm thanh. Chị kiểm tra lại micro trong Cài đặt micro.')
        if (code === 'language-not-supported') return speechHelp('Trình duyệt chưa nhận được tiếng Việt.')
        if (file) return code === 'end' || code === 'no-speech' ? complete() : speechHelp('Không nhận được âm thanh từ tệp.')
        if (!['end', 'network', 'no-speech', 'speech-timeout'].includes(code)) return speechHelp('Dịch vụ nhận giọng nói đã ngắt.')
        failures = gotWords ? 0 : failures + 1
        if (failures > 2 || ++restarts > 8) return input.value !== initial ? complete() : speechHelp(code === 'network' ? 'Không kết nối được dịch vụ giọng nói.' : 'Chưa nhận được lời nói.')
        voiceStatus.textContent = 'Đang nối lại micro… Chữ đã nhận được giữ nguyên.'
        retryTimer = setTimeout(connect, code === 'network' ? failures * 550 + 250 : 300)
      }
      try {
        r = new Speech(); active = r
        r.lang = 'vi-VN'; r.maxAlternatives = 4; r.interimResults = true; r.continuous = true
        r.onstart = () => { if (!valid() || stopping) return; clearTimeout(watch); voiceStatus.textContent = file ? 'Đang nhận bản ghi…' : 'Đang nghe tiếng Việt · Bấm Dừng khi nói xong.'; if (source) source.start(ctxMic.currentTime + 0.3) }
        r.onresult = e => { if (!valid()) return; const text = Array.from(e.results, x => pickWords(x)).filter(Boolean).join(' '); if (!text) return; gotWords = true; limited = draft(prefix, text); if (limited) job.finish() }
        r.onerror = e => disconnect(e.error)
        r.onend = () => disconnect()
        watch = setTimeout(() => disconnect('timeout'), 15000)
        if (track) r.start(track); else r.start()
      } catch { if (active === r && r) disconnect('failed'); else speechHelp('Không mở được nhận dạng tiếng Việt.') }
    }
    voiceStatus.textContent = file ? 'Đang mở bản ghi…' : 'Đang mở micro…'
    deadline = setTimeout(job.finish, 90000)
    try {
      if (file) {
        if (!trackSupport || file.size > 12 * 1024 * 1024) return feedback('Chọn tệp dưới 12 MB trong Chrome trên máy tính.')
        const ctx = (ctxMic = new AudioContext())
        await ctx.resume(); if (!current()) return
        const audio = await ctx.decodeAudioData(await file.arrayBuffer()); if (!current()) return
        if (audio.duration > 28 || audio.duration < 0.35) return feedback('Chọn bản ghi dài từ 1 đến 28 giây.')
        source = ctx.createBufferSource(); source.buffer = audio
        const out = ctx.createMediaStreamDestination(); source.connect(out)
        streamMic = out.stream; track = streamMic.getAudioTracks()[0]
        if (!track || track.readyState !== 'live') return feedback('Không mở được âm thanh mẫu.')
        source.onended = () => { if (current() && !stopping) retryTimer = setTimeout(job.finish, 1200) }
      } else if (chosen && trackSupport && canMic) {
        const s = await openMic(chosen, revision); if (!s || !current()) return
        track = s.getAudioTracks()[0]
      }
      connect()
    } catch (e) { if (current()) feedback(file ? 'Không đọc được tệp. Thử WAV hoặc MP3.' : reasonMic(e)) }
  }

  $('audioFile').onchange = e => { const file = e.target.files[0]; e.target.value = ''; if (!file) return; dlg.close(); browserTalk(file) }
  mic.onclick = () => (voice ? voice.finish() : browserTalk())

  input.addEventListener('input', () => {
    if (voice) stopVoice()
    voiceStatus.textContent = ''
    resizeDraft()
    cancelAnimationFrame(reviewFrame)
    reviewFrame = requestAnimationFrame(() => showVoicePlan(true))
  })
  input.addEventListener('pointerdown', () => { if (voice) stopVoice() })
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!voice) $('chat').requestSubmit() }
    if (e.key === 'Escape' && voice) stopVoice()
  })
  document.addEventListener('visibilitychange', () => { if (document.hidden && voice) stopVoice() })
  window.addEventListener('pagehide', stopVoice)

  if (location.hash.startsWith('#dictate=')) {
    try {
      const draftText = decodeURIComponent(location.hash.slice(9)).trim().slice(0, 700)
      if (draftText && !input.value) { input.value = draftText; focusEntry(); resizeDraft(); showVoicePlan(true); voiceStatus.textContent = 'Kiểm tra nội dung rồi nhấn Gửi để lưu.' }
    } catch {}
    history.replaceState(null, '', location.pathname + location.search)
  }

  return {
    isActive: () => !!voice,
    getReviewDraft: () => reviewDraft,
    clearReviewDraft: () => {
      cancelAnimationFrame(reviewFrame)
      reviewDraft = null
      const p = $('draftPlan')
      if (p) { p.hidden = true; p.replaceChildren() }
      voiceStatus.textContent = ''
    },
    focusEntry,
    resizeDraft,
    showVoicePlan
  }
}
