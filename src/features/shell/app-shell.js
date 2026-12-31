// Vỏ điều phối hệ thống: Backup/Restore, Tài khoản Firebase, Sổ chung, Thông báo, Đồng bộ tất cả & Ghim nổi (lazy)
import { $, el } from '../../shared/dom.js'
import {
  exportDinoBackup, importDinoBackup, onLocalMutation,
  getFamilyId, setFamilyId, getSavedFamilyBooks,
  getDefaultPayer, setDefaultPayer
} from '../../shared/storage.js'
import { getSavedFirebaseConfig, saveFirebaseConfig, parseFirebaseConfigInput } from '../../services/firebase-app.js'
import { signInWithGoogle, signOutFirebaseAuth, connectGoogleCalendarAndTasks } from '../../services/firebase-auth.js'
import {
  initFirebaseSync, pushSnapshotToCloud, scheduleCloudPush,
  getFirebaseState, reconnectFamilySync, syncAllWithCloud
} from '../../services/firebase-sync.js'
import { setGoogleAccessToken, getGoogleTokenState, checkGoogleConnection, trySilentRefreshGoogleToken } from '../../services/google-calendar.js'
import {
  getNotifyPrefs, saveNotifyPrefs, requestNotifyPermission,
  sendDinoNotification, startNotificationWatcher
} from '../../services/notifications.js'
import { pullGoogleTasksAndCalendar } from '../tasks/task-store.js'

export function initAppShell({ reloadAll, renderAll, toast }) {
  const getSnapshot = () => exportDinoBackup()
  const notifyWatcher = startNotificationWatcher({ getSnapshot, toast })
  let pipModule = null

  onLocalMutation((domain, meta) => {
    scheduleCloudPush(getSnapshot, meta)
    pipModule?.refreshDinoPip?.()
  })

  // 1. Backup & Restore JSON
  const exportBtn = $('exportData'), importBtn = $('importData'), importFile = $('importFile')
  if (exportBtn) {
    exportBtn.onclick = () => {
      const blob = new Blob([JSON.stringify(exportDinoBackup(), null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = `dinoky-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      toast('Đã tải xuống bản sao lưu JSON (Việc, Thói quen, Bài đăng, Thu chi).')
    }
  }
  if (importBtn && importFile) {
    importBtn.onclick = () => importFile.click()
    importFile.onchange = async e => {
      const file = e.target.files?.[0]
      e.target.value = ''
      if (!file) return
      try {
        importDinoBackup(JSON.parse(await file.text()))
        reloadAll()
        toast('Đã khôi phục toàn bộ dữ liệu từ bản sao lưu.')
      } catch (err) { toast(err.message || 'Không đọc được tệp sao lưu.') }
    }
  }

  // 2. Link mời sổ thu chi chung (?family=...)
  try {
    const urlFam = new URLSearchParams(location.search).get('family')
    if (urlFam?.trim()) {
      const clean = setFamilyId(urlFam)
      if (clean) {
        history.replaceState(null, '', location.pathname + location.hash)
        setTimeout(() => {
          $('finance')?.click()
          toast(`Đã nhận mã sổ thu chi chung: ${clean}. Đăng nhập để đồng bộ ngay!`)
        }, 500)
      }
    }
  } catch {}

  // 3. Firebase Auth, Sync & Google Calendar/Tasks UI
  const fbBtn = $('fbBtn'), fbBtnText = $('fbBtnText'), fbDialog = $('firebaseDialog')
  const fbStatus = $('fbStatus'), fbSignIn = $('fbSignIn'), fbSignOut = $('fbSignOut'), fbPushNow = $('fbPushNow')
  const fbConfigInput = $('fbConfigInput'), fbConfigDetails = $('fbConfigDetails'), fbErr = $('fbErr')
  const fbPayer = $('fbPayer'), fbFamilyId = $('fbFamilyId'), fbFamilyName = $('fbFamilyName')
  const fbFamilyStatus = $('fbFamilyStatus'), fbFamilyBooks = $('fbFamilyBooks')
  const fbFamilyConnectedActions = $('fbFamilyConnectedActions'), fbFamilyAddBox = $('fbFamilyAddBox')
  const fbAddNewBook = $('fbAddNewBook'), fbCancelAddBook = $('fbCancelAddBook'), fbLeaveFamily = $('fbLeaveFamily')
  let addingFamilyBook = false

  function paintFamilyUi() {
    const curId = getFamilyId()
    const books = getSavedFamilyBooks()
    const curBook = books.find(b => b.id === curId)
    if (fbFamilyStatus) {
      if (curId) {
        fbFamilyStatus.className = 'fbStatusBox'
        fbFamilyStatus.innerHTML = `● <b>Đã kết nối sổ chung:</b> ${curBook?.name ? `${curBook.name} · ` : ''}<code>${curId}</code>`
      } else {
        fbFamilyStatus.className = 'fbStatusBox warn'
        fbFamilyStatus.textContent = 'Chưa kết nối sổ chung (hiện đang dùng Sổ thu chi cá nhân).'
      }
    }
    if (fbFamilyBooks) {
      fbFamilyBooks.replaceChildren()
      fbFamilyBooks.hidden = books.length <= 1 && !curId
      if (books.length > 0) {
        for (const b of books) {
          const active = b.id === curId
          const chip = document.createElement('button')
          chip.type = 'button'
          chip.className = 'pill' + (active ? ' on' : '')
          chip.textContent = (active ? '✓ ' : '') + `${b.name || 'Sổ chung'} (${b.id})`
          chip.onclick = () => {
            if (active) return
            setFamilyId(b.id, b.name)
            addingFamilyBook = false
            reconnectFamilySync()
            paintFamilyUi()
            renderAll()
            toast(`Đã chuyển sang sổ chung: ${b.name || b.id}`)
          }
          fbFamilyBooks.append(chip)
        }
      }
    }
    if (fbFamilyConnectedActions) fbFamilyConnectedActions.hidden = !curId || addingFamilyBook
    if (fbFamilyAddBox) fbFamilyAddBox.hidden = !!curId && !addingFamilyBook
    if (fbCancelAddBook) fbCancelAddBook.hidden = !curId
  }
  const gCalBox = $('gCalBox'), gCalStatus = $('gCalStatus'), fbConnectGoogle = $('fbConnectGoogle'), fbPullGoogle = $('fbPullGoogle')

  function paintGoogleCalUi() {
    if (!gCalBox || !gCalStatus) return
    const gs = getGoogleTokenState()
    gCalBox.className = gs.connected ? 'fbStatusBox' : 'fbStatusBox warn'
    if (gs.connected) {
      gCalStatus.textContent = `Google Calendar & Tasks: Đã kết nối (${gs.email || 'tài khoản Google'}).`
    } else if (gs.needsRefresh) {
      gCalStatus.textContent = `Google Calendar & Tasks: Đã liên kết (${gs.email || 'Google'}) · Phiên đang chờ tự gia hạn.`
    } else {
      gCalStatus.textContent = 'Google Calendar & Tasks: Chưa kết nối.'
    }
    if (fbConnectGoogle) {
      fbConnectGoogle.textContent = gs.connected
        ? 'Kết nối lại Calendar & Tasks'
        : gs.needsRefresh
          ? 'Làm mới kết nối (1 chạm)'
          : 'Kết nối Google Calendar & Tasks'
    }
    if (fbPullGoogle) fbPullGoogle.hidden = !(gs.connected || gs.linked)
  }

  async function runPullFromGoogle() {
    if (gCalStatus) gCalStatus.textContent = 'Đang kéo lịch & việc từ Google…'
    const stats = await pullGoogleTasksAndCalendar()
    reloadAll()
    paintGoogleCalUi()
    const totalNew = stats.addedTasks + stats.addedEvents
    const totalUpd = stats.updatedTasks + stats.updatedEvents
    toast(totalNew || totalUpd ? `Đã đồng bộ từ Google: +${totalNew} mới, ${totalUpd} cập nhật.` : 'Google Calendar & Tasks đã là mới nhất.')
  }

  function paintFirebaseUi(state) {
    if (!fbBtn) return
    fbBtn.classList.toggle('connected', !!state.connected)
    fbBtnText.textContent = state.connected ? (state.user?.displayName?.split(' ').pop() || 'Đã đồng bộ') : 'Đăng nhập'
    if (state.connected) {
      fbStatus.className = 'fbStatusBox'
      fbStatus.textContent = `Đã đăng nhập · ${state.user?.email || ''} (tự động đồng bộ Việc, Thói quen, Bài đăng & Thu chi).`
      fbSignIn.hidden = true; fbSignOut.hidden = false; fbPushNow.hidden = false; fbConfigDetails.hidden = true
    } else if (state.configured) {
      fbStatus.className = 'fbStatusBox warn'
      fbStatus.textContent = 'Bấm "Đăng nhập Google để đồng bộ" để lưu dữ liệu đám mây giữa điện thoại và máy tính.'
      fbSignIn.hidden = false; fbSignOut.hidden = true; fbPushNow.hidden = true; fbConfigDetails.hidden = true
    } else {
      fbStatus.className = 'fbStatusBox warn'
      fbStatus.textContent = 'Chưa cấu hình đồng bộ đám mây.'
      fbSignIn.hidden = true; fbSignOut.hidden = true; fbPushNow.hidden = true
      fbConfigDetails.hidden = false; fbConfigDetails.open = true
    }
    if (state.error) fbErr.textContent = state.error
  }

  const bootFirebase = () => initFirebaseSync({
    onStateChange: state => {
      paintFirebaseUi(state)
      if (state.connected && getGoogleTokenState().needsRefresh) {
        trySilentRefreshGoogleToken(state.user?.email || '').then(ok => { if (ok) paintGoogleCalUi() })
      }
    },
    getLocalSnapshot: getSnapshot,
    onGoogleToken: async ({ accessToken, email }) => {
      if (!accessToken) return
      const wanted = sessionStorage.getItem('dino.pending.gcal') === '1'
      sessionStorage.removeItem('dino.pending.gcal')
      if (wanted) {
        setGoogleAccessToken(accessToken, email)
        paintGoogleCalUi()
        try { if ((await checkGoogleConnection()).ready) await runPullFromGoogle() } catch {}
      }
    },
    onRemoteData: data => {
      notifyWatcher.notifyRemoteFinanceUpdates(data, getDefaultPayer())
      importDinoBackup(data, true)
      reloadAll()
      pipModule?.refreshDinoPip?.()
    }
  })

  if (fbBtn && fbDialog) {
    fbBtn.onclick = () => {
      fbErr.textContent = ''
      addingFamilyBook = false
      const cfg = getSavedFirebaseConfig()
      if (cfg && !fbConfigInput.value) fbConfigInput.value = JSON.stringify(cfg, null, 2)
      if (fbPayer) fbPayer.value = getDefaultPayer()
      if (fbFamilyId) fbFamilyId.value = ''
      if (fbFamilyName) fbFamilyName.value = ''
      paintFirebaseUi(getFirebaseState())
      paintGoogleCalUi()
      if (getGoogleTokenState().needsRefresh) {
        trySilentRefreshGoogleToken(getFirebaseState().user?.email || '').then(ok => { if (ok) paintGoogleCalUi() })
      }
      paintFamilyUi()
      fbDialog.showModal()
    }
    if (fbPayer) fbPayer.onchange = () => { setDefaultPayer(fbPayer.value); toast('Vai trò mặc định: ' + fbPayer.value) }
    if (fbAddNewBook) {
      fbAddNewBook.onclick = () => {
        addingFamilyBook = true
        if (fbFamilyId) fbFamilyId.value = ''
        if (fbFamilyName) fbFamilyName.value = ''
        paintFamilyUi()
        fbFamilyId?.focus()
      }
    }
    if (fbCancelAddBook) {
      fbCancelAddBook.onclick = () => { addingFamilyBook = false; paintFamilyUi() }
    }
    if (fbLeaveFamily) {
      fbLeaveFamily.onclick = () => {
        if (!confirm('Chuyển máy này về Sổ thu chi cá nhân? (Dữ liệu sổ chung trên mây vẫn được giữ nguyên)')) return
        setFamilyId('')
        addingFamilyBook = false
        reconnectFamilySync()
        paintFamilyUi()
        renderAll()
        toast('Đã chuyển về sổ thu chi cá nhân.')
      }
    }
    $('fbGenFamily').onclick = () => {
      const bytes = new Uint8Array(8); crypto.getRandomValues(bytes)
      fbFamilyId.value = 'GD-' + Array.from(bytes, b => b.toString(36).toUpperCase().padStart(2, '0')).join('').slice(0, 12)
    }
    $('fbSaveFamily').onclick = () => {
      const clean = setFamilyId(fbFamilyId.value, fbFamilyName?.value || '')
      if (!clean) { toast('Hãy nhập mã sổ chung hoặc bấm "Tạo mã mới".'); return }
      fbFamilyId.value = ''
      if (fbFamilyName) fbFamilyName.value = ''
      addingFamilyBook = false
      reconnectFamilySync()
      paintFamilyUi()
      renderAll()
      toast(`✅ Đã kết nối sổ thu chi chung: ${clean}`)
    }
    $('fbCopyInvite').onclick = async () => {
      const clean = getFamilyId()
      if (!clean) { toast('Hãy kết nối một sổ thu chi chung trước nhé.'); return }
      const link = `${location.origin}${location.pathname}?family=${encodeURIComponent(clean)}`
      try { await navigator.clipboard.writeText(link); toast('Đã sao chép link mời sổ thu chi chung!') }
      catch { prompt('Sao chép link mời:', link) }
    }
    $('fbClose').onclick = () => fbDialog.close()
    $('fbSaveCfg').onclick = async () => {
      fbErr.textContent = ''
      try {
        saveFirebaseConfig(parseFirebaseConfigInput(fbConfigInput.value))
        await bootFirebase(); paintFirebaseUi(getFirebaseState())
        toast('Đã lưu cấu hình Firebase.')
      } catch (e) { fbErr.textContent = e.message }
    }
    $('fbClearCfg').onclick = async () => {
      await signOutFirebaseAuth(); saveFirebaseConfig(null); fbConfigInput.value = ''
      paintFirebaseUi(getFirebaseState()); toast('Đã xóa cấu hình Firebase.')
    }
    fbSignIn.onclick = async () => {
      fbErr.textContent = ''
      try { await signInWithGoogle(); toast('Đã đăng nhập Google và kết nối Firebase!') }
      catch (e) { fbErr.textContent = e.message || 'Không đăng nhập được Google.' }
    }
    fbSignOut.onclick = async () => {
      setGoogleAccessToken(null, '', 0, { disconnect: true }); await signOutFirebaseAuth(); paintGoogleCalUi(); toast('Đã đăng xuất.')
    }
    if (fbConnectGoogle) {
      fbConnectGoogle.onclick = async () => {
        fbErr.textContent = ''
        try {
          const gs = getGoogleTokenState()
          const emailHint = gs.email || getFirebaseState().user?.email || ''
          // Thử gia hạn ngầm trước nếu đã từng liên kết
          if (gs.needsRefresh && await trySilentRefreshGoogleToken(emailHint)) {
            paintGoogleCalUi()
            await runPullFromGoogle()
            return
          }
          const res = await connectGoogleCalendarAndTasks({ loginHint: emailHint, forceConsent: !gs.linked })
          if (res?.redirected) return
          setGoogleAccessToken(res.accessToken, res.email); paintGoogleCalUi()
          const check = await checkGoogleConnection()
          if (check.ready) await runPullFromGoogle()
          else fbErr.textContent = check.error || 'Chưa xác nhận được quyền Calendar/Tasks.'
        } catch (e) { fbErr.textContent = e.message || 'Không kết nối được Google Calendar & Tasks.' }
      }
    }
    if (fbPullGoogle) fbPullGoogle.onclick = async () => { fbErr.textContent = ''; try { await runPullFromGoogle() } catch (e) { fbErr.textContent = e.message } }
    fbPushNow.onclick = async () => {
      fbErr.textContent = ''
      try { await pushSnapshotToCloud(getSnapshot()); toast('Đã đồng bộ lên Firebase thành công!') }
      catch (e) { fbErr.textContent = e.message || 'Chưa đồng bộ được.' }
    }
  }

  // 4. Nút Đồng bộ tất cả (1 chạm trên header)
  const syncAllBtn = $('syncAllBtn')
  if (syncAllBtn) {
    let syncing = false
    syncAllBtn.onclick = async () => {
      if (syncing) return
      syncing = true
      syncAllBtn.disabled = true
      syncAllBtn.classList.add('isSpinning')
      try {
        const res = await syncAllWithCloud(getSnapshot())
        if (getGoogleTokenState().connected || getGoogleTokenState().linked) {
          try { await pullGoogleTasksAndCalendar() } catch {}
        }
        reloadAll()
        toast(`✅ Đã đồng bộ xong! (${res.tasksCount} việc · ${res.financeCount} thu chi${res.familyId ? ' · Sổ chung' : ''})`)
      } catch (e) {
        toast('⚠️ Chưa đồng bộ được: ' + (e.message || 'kiểm tra mạng.'))
      } finally {
        syncing = false
        syncAllBtn.disabled = false
        syncAllBtn.classList.remove('isSpinning')
      }
    }
  }

  // 5. Ghim nổi mini (Lazy-load task-pip.js CHỈ khi người dùng bấm 📌)
  const pipBtn = $('pipBtn')
  if (pipBtn) {
    if (!('documentPictureInPicture' in window)) {
      pipBtn.hidden = true
    } else {
      pipBtn.onclick = async () => {
        try {
          if (!pipModule) pipModule = await import('../tasks/task-pip.js')
          await pipModule.toggleDinoPip({
            getSnapshot,
            reload: reloadAll,
            toast,
            onStateChange: open => {
              pipBtn.classList.toggle('connected', open)
              pipBtn.title = open ? 'Đang ghim nổi — bấm để đóng' : 'Ghim nổi cửa sổ Dino mini'
            }
          })
        } catch (e) { toast(e.message || 'Không mở được khung ghim nổi.') }
      }
    }
  }

  // 6. Cài đặt Thông báo nhắc nhở
  const notifyBtn = $('notifyBtn'), notifyDialog = $('notifyDialog'), notifyStatusBox = $('notifyStatusBox'), notifyToggleBtn = $('notifyToggleBtn')
  function paintNotifyUi() {
    if (!notifyBtn) return
    const prefs = getNotifyPrefs()
    const perm = ('Notification' in window) ? Notification.permission : 'unsupported'
    const active = prefs.enabled && perm === 'granted'
    notifyBtn.classList.toggle('connected', active)
    notifyBtn.title = active ? 'Thông báo nhắc nhở: Đang bật' : 'Thông báo nhắc nhở: Đang tắt'
    if (notifyStatusBox) {
      notifyStatusBox.className = active ? 'fbStatusBox' : 'fbStatusBox warn'
      notifyStatusBox.textContent = perm === 'unsupported' ? 'Trình duyệt này chưa hỗ trợ thông báo hệ thống.'
        : perm === 'denied' ? 'Quyền thông báo đang bị chặn. Hãy bấm biểu tượng ổ khóa trên thanh địa chỉ để cho phép.'
          : active ? 'Thông báo nhắc nhở đang BẬT.' : 'Thông báo đang tắt. Bấm nút bên dưới để bật nhắc nhở.'
    }
    if (notifyToggleBtn) {
      notifyToggleBtn.textContent = active ? '🔕 Tắt thông báo' : '🔔 Bật thông báo nhắc nhở'
      notifyToggleBtn.className = active ? '' : 'orange'
    }
  }
  if (notifyBtn && notifyDialog) {
    paintNotifyUi()
    notifyBtn.onclick = () => {
      const p = getNotifyPrefs()
      $('nBefore15').checked = !!p.before15m; $('nAtTime').checked = !!p.atTime
      $('nFamilyExp').checked = !!p.familyExpense; $('nSound').checked = !!p.sound
      $('nMorning').value = p.morningTime || ''; $('nEvening').value = p.eveningTime || ''
      paintNotifyUi(); notifyDialog.showModal()
    }
    $('notifyClose').onclick = () => notifyDialog.close()
    notifyToggleBtn.onclick = async () => {
      const p = getNotifyPrefs()
      if (p.enabled && Notification.permission === 'granted') {
        saveNotifyPrefs({ enabled: false }); paintNotifyUi(); toast('Đã tắt thông báo nhắc nhở.'); return
      }
      try {
        const perm = await requestNotifyPermission()
        if (perm === 'granted') {
          saveNotifyPrefs({ enabled: true }); paintNotifyUi()
          sendDinoNotification('Dinoky đã bật nhắc nhở!', 'Dinoky sẽ tự nhắc việc đến giờ và thông báo sổ thu chi gia đình.')
          toast('Đã bật thông báo nhắc nhở!')
        } else { paintNotifyUi(); toast('Chị chưa cấp quyền thông báo cho Dino.') }
      } catch (e) { toast(e.message || 'Không bật được thông báo.') }
    }
    $('notifyTestBtn').onclick = async () => {
      try {
        if ((await requestNotifyPermission()) === 'granted') sendDinoNotification('Thử thông báo từ Dinoky', 'Chuông báo & thông báo đang hoạt động tốt!')
        else toast('Hãy bấm Cho phép thông báo để thử nhé.')
      } catch (e) { toast(e.message || 'Không gửi được thông báo thử.') }
    }
    $('notifySaveBtn').onclick = () => {
      saveNotifyPrefs({
        before15m: $('nBefore15').checked, atTime: $('nAtTime').checked,
        familyExpense: $('nFamilyExp').checked, sound: $('nSound').checked,
        morningTime: $('nMorning').value || '', eveningTime: $('nEvening').value || ''
      })
      paintNotifyUi(); notifyWatcher.checkNow(); notifyDialog.close()
      toast('Đã lưu cài đặt thông báo nhắc nhở.')
    }
  }

  bootFirebase()

  window.addEventListener('storage', e => {
    if (['dino.tasks.v1', 'dino.habits.v1', 'dino.social.v1', 'dino.finance.v1'].includes(e.key)) reloadAll()
  })

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}) })
  }
}
