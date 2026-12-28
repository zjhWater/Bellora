import { appearance, petName, portrait } from './xiaoman/catalog.js'
import { animationRules, createSittingClock } from './xiaoman/rules.js'

// 主挂件负责窗口、交互和提醒，计时与存档由 Rust 管理。
(function () {
  'use strict'

  var core = window.__TAURI__.core
  var eventApi = window.__TAURI__.event
  var appWindow = window.__TAURI__.window.getCurrentWindow()
  var invoke = core.invoke
  var listen = eventApi.listen

  var CUP_MS = 60 * 60 * 1000
  var GROW_MS = 5 * 60 * 1000
  var AUTO_HIDE_MS = 60 * 1000
  var MINI_HEIGHT = 88

  var TEXT = {
    zh: {
      closeHide: '隐藏到托盘',
      closeQuit: '退出程序',
      standLabel: '{name}提醒你', cardTitle: '起来伸个懒腰吧',
      ack: '我起来啦',
      snooze: '再过 5 分钟',
      pauseToday: '今天不再提醒',
      cupTitle: '喝口水，歇一歇',
      drank: '已喝一杯',
      gotIt: '知道了',
      miniCollapse: '收起到小杯排',
      settings: '设置', resetView: '重置视角',
      deskHint: '右键打开菜单 · 按住右键左右拖动旋转',
      petLabel: '久坐提醒',
      dayOn: '上班', dayOff: '下班', away: '临时离开', week: '本周小结', skip: '跳过动画',
      chairLabel: '回来工作',
      cupLabel: '喝一杯',
      miniBack: '回来',
      miniExpand: '展开挂件',
      titleAway: '离开中 · 点椅子回来',
      titleOffWork: '今天已收工 · 点显示器重新上班',
      titleOff: '点显示器或电源键上班',
      titlePaused: '今天暂停起身提醒 · 可在设置中恢复',
      titleNext: function (c) { return '下次提醒 ' + c + ' · 点{name}离开，点显示器下班' },
      titleIdle: '点{name}离开 · 点显示器下班',
      titleWater: function (d, g) { return ' · 水 ' + d + '/' + g + ' 杯' },
      cupN: function (i) { return '第 ' + i + ' 杯水' }
    },
    en: {
      closeHide: 'Hide to tray',
      closeQuit: 'Quit app',
      standLabel: 'A note from {name}', cardTitle: 'Let’s stretch a little',
      ack: 'I stood up!',
      snooze: 'In 5 minutes',
      pauseToday: 'Not today',
      cupTitle: 'Time for a sip of water',
      drank: 'I drank a cup',
      gotIt: 'Got it',
      miniCollapse: 'Collapse to cups',
      settings: 'Settings', resetView: 'Reset view',
      deskHint: 'Right-click for menu · Right-drag to rotate',
      petLabel: 'Stand-up reminder',
      dayOn: 'Clock in', dayOff: 'Clock out', away: 'Take a break', week: 'This week', skip: 'Skip animation',
      chairLabel: 'Back to work',
      cupLabel: 'Drink a cup',
      miniBack: 'Back',
      miniExpand: 'Expand widget',
      titleAway: 'Away — click the chair to come back',
      titleOffWork: 'Done for today — click the monitor to start again',
      titleOff: 'Click the monitor to start your day',
      titlePaused: 'Stand-up reminders paused today · resume in Settings',
      titleNext: function (c) { return 'Next reminder ' + c + ' · click {name} to leave, the monitor to clock out' },
      titleIdle: 'Click {name} to leave · click the monitor to clock out',
      titleWater: function (d, g) { return ' · water ' + d + '/' + g },
      cupN: function (i) { return 'Cup ' + i }
    }
  }

  var host = document.createElement('div')
  host.id = 'reminder4health-widget'
  var shadow = host.attachShadow({ mode: 'open' })
  shadow.append(document.getElementById('widget').content.cloneNode(true))
  document.body.appendChild(host)

  var stack = shadow.getElementById('stack')
  var pet = shadow.getElementById('pet')
  var card = shadow.getElementById('card')
  var cupCard = shadow.getElementById('cupCard')
  var miniBar = shadow.getElementById('miniBar')
  var miniStart = shadow.getElementById('miniStart')
  var miniBack = shadow.getElementById('miniBack')
  var miniCups = shadow.getElementById('miniCups')
  var miniRestore = shadow.getElementById('miniRestore')
  var miniGear = shadow.getElementById('miniGear')
  var chair = shadow.getElementById('chair')
  var pc = shadow.getElementById('pc')
  var cup = shadow.getElementById('cup')

  var st = null
  var overlay = null          // 'card' | 'cup' | null
  var hideTimer = null
  var lastFit = ''
  var fitTimer = null
  var fitPending = false
  var fitBusy = false
  var panelVisible = false
  var fullscreenQuiet = false
  var pendingCup = null
  var cupToken = null
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  var nextGestureAt = Date.now() + animationRules.gestureDelay()
  var sittingClock = createSittingClock()
  var previousSitting
  var companion = null, loading = false, followActive = false, unavailable = false
  var followLocked = false
  var canvas = shadow.getElementById('xiaoman')
  var inputError = false
  var gesture = '', lastSlump = '0', slump = 0

  function followError() {
    inputError = true
    if (st) renderControls()
    syncCompanion()
  }

  function syncCompanion() {
    if (!st) return
    var rt = st.runtime
    var show = !miniOn() && !document.hidden
    if (show && !companion && !loading && !unavailable) {
      loading = true
      import('./xiaoman/animation.js').then(function (module) {
        companion = module.createXiaoman(canvas)
        syncCompanion()
      }).catch(function (err) {
        console.error('Bellora 场景加载失败', err)
        unavailable = true
        host.setAttribute('data-unavailable', '')
        renderControls()
      }).finally(function () { loading = false })
    }
    if (!st.settings.followInput) inputError = false
    var animate = show && !reducedMotion.matches && !fullscreenQuiet && !followLocked
    var active = !!(companion && !unavailable && animate && st.settings.followInput &&
      !inputError && rt.pcOn && !rt.offWork && !rt.away && !overlay)
    if (companion && !unavailable) {
      var useRegion = show && !overlay && !panelVisible && !pet.matches(':focus-within')
      companion.sync(show, active, st, {
        layout: useRegion ? [innerWidth, innerHeight, devicePixelRatio, st.settings.scale,
          rt.pcOn, rt.away, st.settings.waterOn].join('/') : '',
        animate: animate, night: animationRules.night(new Date().getHours()),
        gesture: gesture, slump: slump
      })
      gesture = ''
      host.setAttribute('data-xiaoman', '')
    }
    host.toggleAttribute('data-following', active)
    if (active === followActive) return
    followActive = active
    invoke('follow_scene', { active: active }).catch(followError)
  }
  listen('paw-motion', function (event) {
    if (followActive) companion.motion(event.payload)
  })
  listen('follow-error', followError)
  listen('follow-locked', function (event) {
    followLocked = event.payload
    syncCompanion()
  })
  reducedMotion.addEventListener('change', syncCompanion)

  function clampInt(value, min, max, fallback) {
    var n = Number(value)
    if (!isFinite(n)) return fallback
    n = Math.round(n)
    return Math.min(max, Math.max(min, n))
  }

  function langTag() {
    var l = st && st.settings.lang
    if (l === 'zh' || l === 'en') return l
    var n = String((navigator.language) || 'en').toLowerCase()
    return n.indexOf('zh') === 0 ? 'zh' : 'en'
  }

  function t(key) {
    var dict = TEXT[langTag()] || TEXT.zh
    return dict[key] !== undefined ? dict[key] : TEXT.zh[key]
  }

  function withName(text) {
    return text.replace('{name}', function () {
      return petName(st.settings,langTag())
    })
  }

  function miniOn() {
    return !!(st && st.settings.waterOn && st.runtime.mini)
  }

  // ---------- 提示音 ----------

  var audio = null

  function unlockAudio() {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext
      if (!Ctx) return
      if (!audio) audio = new Ctx()
      if (audio.state === 'suspended') audio.resume()
    } catch (err) {}
  }

  function volumePct() {
    return st ? clampInt(st.settings.volume, 0, 100, 70) : 70
  }

  function playChime() {
    if (!st || !st.settings.sound) return
    if (volumePct() <= 0) return
    unlockAudio()
    if (!audio || audio.state !== 'running') return
    try {
      var t0 = audio.currentTime
      var peak = Math.max(0.02, 0.9 * volumePct() / 100)
      ;[880, 660].forEach(function (freq, i) {
        var at = t0 + i * 0.17
        var osc = audio.createOscillator()
        var gain = audio.createGain()
        osc.type = 'triangle'
        osc.frequency.value = freq
        gain.gain.setValueAtTime(0.0001, at)
        gain.gain.exponentialRampToValueAtTime(peak, at + 0.012)
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.24)
        osc.connect(gain)
        gain.connect(audio.destination)
        osc.start(at)
        osc.stop(at + 0.26)
      })
    } catch (err) {}
  }

  // ---------- 文案 / 数字 ----------

  function applyLang() {
    var dict = TEXT[langTag()] || TEXT.zh
    var avatar = card.querySelector('img')
    var image = portrait(appearance(st.settings.appearance).pet)
    if (avatar.getAttribute('src') !== image) avatar.src = image
    host.setAttribute('lang', langTag() === 'zh' ? 'zh-CN' : 'en')
    Array.prototype.forEach.call(shadow.querySelectorAll('[data-i18n]'), function (el) {
      var v = dict[el.getAttribute('data-i18n')]
      if (typeof v === 'string') el.textContent = withName(v)
    })
    Array.prototype.forEach.call(shadow.querySelectorAll('[data-i18n-title]'), function (el) {
      var v = dict[el.getAttribute('data-i18n-title')]
      if (typeof v === 'string') el.title = v
    })
    Array.prototype.forEach.call(shadow.querySelectorAll('[data-i18n-aria]'), function (el) {
      var v = dict[el.getAttribute('data-i18n-aria')]
      if (typeof v === 'string') el.setAttribute('aria-label', v)
    })
    Array.prototype.forEach.call(miniCups.children, function (node, i) {
      node.setAttribute('aria-label', t('cupN')(i + 1))
    })
  }

  function clockText(ts) {
    var d = new Date(ts)
    var hh = String(d.getHours()).padStart(2, '0')
    var mm = String(d.getMinutes()).padStart(2, '0')
    return hh + ':' + mm
  }

  function waterSuffix() {
    return st.settings.waterOn ? t('titleWater')(st.day.drinks, st.settings.waterGoal) : ''
  }

  // ---------- 渲染 ----------

  function renderControls() {
    var rt = st.runtime
    var paused = rt.pausedUntil && Date.now() < rt.pausedUntil
    chair.textContent = rt.away ? t('chairLabel') : (langTag() === 'zh' ? '离座' : 'Leave')
    pc.textContent = t(rt.pcOn ? 'dayOff' : 'dayOn')
    chair.hidden = !rt.pcOn
    cup.hidden = !st.settings.waterOn
    if (turn) return
    var title
    if (companion?.shifting) title = t('skip')
    else if (rt.away) title = t('titleAway')
    else if (!rt.pcOn) title = rt.offWork ? t('titleOffWork') : t('titleOff')
    else if (paused) title = t('titlePaused')
    else if (rt.nextDueAt) title = t('titleNext')(clockText(rt.nextDueAt))
    else title = t('titleIdle')
    pet.title = withName(title) + waterSuffix() + '\n' + t('deskHint')
    if (unavailable) pet.title = langTag() === 'zh' ? '三维显示不可用，可使用按钮' : '3D unavailable. Use the controls.'
    else if (inputError) pet.title = langTag() === 'zh' ? '键鼠跟随不可用，请重新开启' : 'Input unavailable. Toggle follow to retry.'
  }

  function ensureCups(n) {
    if (miniCups.childElementCount === n) return
    miniCups.textContent = ''
    for (var i = 0; i < n; i++) {
      var b = document.createElement('button')
      b.type = 'button'
      b.className = 'minicup empty'
      b.setAttribute('data-i', String(i))
      b.setAttribute('aria-label', t('cupN')(i + 1))
      b.innerHTML = '<svg viewBox="0 0 24 26" aria-hidden="true">' +
        '<polygon class="mglass" points="3,2 21,2 18.5,24 5.5,24"/>' +
        '<g clip-path="url(#miniClip)"><rect class="mwater" x="3" y="2" width="18" height="22"/></g>' +
        '</svg>'
      b.addEventListener('click', onCupClick)
      miniCups.appendChild(b)
    }
  }

  function renderMini(now) {
    if (!miniOn()) return
    var rt = st.runtime
    miniStart.textContent = t(rt.pcOn ? 'dayOff' : 'dayOn')
    miniStart.toggleAttribute('data-off', !rt.pcOn)
    miniBack.hidden = !rt.pcOn || !rt.away || rt.autoAway
    miniBack.textContent = t('miniBack')
    miniCups.hidden = !rt.pcOn || !miniBack.hidden
    var goal = clampInt(st.settings.waterGoal, 1, 20, 8)
    ensureCups(goal)
    var level = st.settings.waterOn ? Math.min(1, st.day.waterMs / CUP_MS) : 0
    var grow = 1
    if (st.day.fullSince) grow = 1 + Math.max(0, Math.min(1, (now - st.day.fullSince) / GROW_MS))
    var kids = miniCups.children
    for (var i = 0; i < kids.length; i++) {
      var b = kids[i]
      var w = b.querySelector('.mwater')
      var active = i === st.day.drinks
      var lvl = active ? level : 0
      b.className = 'minicup' + (i < st.day.drinks ? ' done' : !active ? ' empty' : lvl >= 1 ? ' full' : '')
      w.style.transform = 'scaleY(' + lvl.toFixed(4) + ')'
      w.style.opacity = lvl <= 0.001 ? '0' : '1'
      b.style.transform = 'scale(' + (active ? grow : 1).toFixed(3) + ')'
    }
  }

  function render() {
    if (!st) return
    var s = st.settings
    var rt = st.runtime
    var mini = miniOn()

    if (!s.waterOn || !st.day.fullSince || !rt.pcOn || rt.away || mini) pendingCup = null
    if (overlay === 'cup' && (!s.waterOn || !rt.pcOn || rt.away || mini || cupToken !== st.day.fullSince)) {
      hideCupCard()
    }
    if (overlay === 'card' && (mini || !rt.pcOn || rt.away || rt.pausedUntil > Date.now())) hideCard()

    host.toggleAttribute('data-mini', mini)
    miniBar.hidden = !mini
    var scale = Math.min(3, Math.max(0.5, Number(s.scale) || 1))
    host.style.setProperty('--scale', String(mini ? miniScale() : scale))


    applyLang()
    shadow.getElementById('waterProgress').textContent = (langTag() === 'zh' ? '今日饮水  ' : 'Cups today  ') + st.day.drinks + ' / ' + s.waterGoal
    var now = Date.now()
    miniCups.style.setProperty('--water-color', s.waterColor)
    renderMini(now)

    var active = !mini && rt.pcOn && !rt.away && !rt.offWork && !document.hidden
    var paused = rt.pausedUntil && now < rt.pausedUntil
    var sitting = sittingClock(st, now)
    var level = active && !paused ? animationRules.slump(sitting, s.interval * 60000, previousSitting) : '0'
    previousSitting = sitting
    slump = level === 'rub' ? 2 : Number(level)
    if (active && !overlay && !reducedMotion.matches) {
      if (level === 'rub' && level !== lastSlump) gesture = 'rub'
      else if (s.idleActions && now >= nextGestureAt) {
        var moves = appearance(s.appearance).pet === 'xiaoman' ? ['pen', 'phone'] : ['signature', 'pen', 'instinct', 'phone']
        gesture = moves[Math.floor(Math.random() * moves.length)]
        nextGestureAt = now + animationRules.gestureDelay()
      }
    } else nextGestureAt = now + animationRules.gestureDelay()
    lastSlump = level
    syncCompanion()
    renderControls()
    fit()
  }

  // ---------- 卡片 / 面板 ----------

  function showCard() {
    if (!st) return
    if (miniOn()) { playChime(); return }
    if (overlay === 'cup') {
      pendingCup = cupToken
      hideCupCard()
    }
    overlay = 'card'
    card.hidden = false
    card.classList.remove('show')
    void card.offsetWidth
    card.classList.add('show')
    playChime()
    if (hideTimer) clearTimeout(hideTimer)
    hideTimer = setTimeout(function () {
      hideTimer = null
      hideCard()
    }, AUTO_HIDE_MS)
    gesture = 'stretch'
    render()
  }

  // 满杯轻量卡片：直接记录一杯或仅关掉本次提示；同一时刻只显示一张卡片
  function showCupCard() {
    if (!st) return
    if (miniOn()) { playChime(); return }
    if (!st.day.fullSince || !st.settings.waterOn || st.runtime.away || !st.runtime.pcOn) return
    if (fullscreenQuiet || overlay === 'card') {
      pendingCup = st.day.fullSince
      return
    }
    cupToken = st.day.fullSince
    overlay = 'cup'
    cupCard.hidden = false
    cupCard.classList.remove('show')
    void cupCard.offsetWidth
    cupCard.classList.add('show')
    playChime()
    render()
  }

  function hideCupCard() {
    cupToken = null
    cupCard.hidden = true
    cupCard.classList.remove('show')
    if (overlay === 'cup') overlay = null
    if (st) render()
  }

  function hideCard() {
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = null }
    card.hidden = true
    card.classList.remove('show')
    if (overlay === 'card') {
      overlay = null
      var queued = pendingCup
      pendingCup = null
      if (queued && st && st.day.fullSince === queued && !miniOn()) {
        showCupCard()
        return
      }
    }
    if (st) render()
  }

  function closeOverlays() {
    pendingCup = null
    hideCard()
    hideCupCard()
    closePanel()
  }

  function openPanel() {
    if (!st) return
    hideCard()
    hideCupCard()
    // 设置面板改为独立窗口，在挂件旁边打开，不遮挡挂件。
    invoke('open_settings').catch(function (err) {
      console.error('open_settings', err)
    })
  }

  function closePanel() {
    invoke('close_settings').catch(function (err) {
      console.error('close_settings', err)
    })
  }


  // ---------- 窗口尺寸：内容变化后请求后端调整（保持右下角锚点） ----------

  function miniWidth() {
    return 190 + clampInt(st.settings.waterGoal, 1, 20, 8) * 28
  }

  function miniScale() {
    return Math.min(3, Math.max(0.5, Number(st.settings.scale) || 1),
      Math.min(900, window.screen.availWidth || 900) / miniWidth())
  }

  function miniWindowSize() {
    var scale = miniScale()
    return [Math.ceil(miniWidth() * scale), Math.ceil(MINI_HEIGHT * scale)]
  }

  function contentSize() {
    var width = 0
    var nodes = [pet, card, cupCard, miniBar]
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i]
      if (!node || node.hidden) continue
      width = Math.max(width, node.getBoundingClientRect().width)
    }
    var height = stack.getBoundingClientRect().height
    // stack 已包含上下内边距。
    return [Math.ceil(width) + 16, Math.ceil(height)]
  }

  // 合并短时间内的布局请求。调整期间内容若有变化，完成后再量一次。
  function fit() {
    if (!st || fitTimer !== null) return
    if (fitBusy) {
      fitPending = true
      return
    }
    fitTimer = setTimeout(resizeToContent, 100)
  }

  async function resizeToContent() {
    fitTimer = null
    stack.style.transform = ''
    var size = miniOn() ? miniWindowSize() : contentSize()
    if (panelVisible && !overlay) {
      var preview = Math.min(1, innerWidth / size[0], innerHeight / size[1])
      stack.style.transformOrigin = 'right bottom'
      stack.style.transform = 'scale(' + preview + ')'
      return
    }
    var width = Math.min(900, Math.max(120, size[0]))
    var height = Math.min(900, Math.max(60, size[1]))
    var key = width + 'x' + height
    if (key === lastFit) return
    fitBusy = true
    try {
      await invoke('resize_window', { width, height })
      lastFit = key
    } catch (err) {
      console.error('resize_window', err)
    } finally {
      fitBusy = false
      if (fitPending) {
        fitPending = false
        fit()
      }
    }
  }

  // 命令完成后后端统一广播 state-changed，避免用返回值再次渲染相同快照。
  function call(command, args) {
    invoke(command, args || {}).catch(function (err) {
      console.error(command, err)
    })
  }

  function toggleMini(on) {
    call('set_mini', { mini: on })
  }
  window.addEventListener('pointerdown', unlockAudio, { once: true, capture: true })
  window.addEventListener('resize', function () { fit(); syncCompanion() })
  pet.addEventListener('focusin', syncCompanion)
  pet.addEventListener('focusout', function () { queueMicrotask(syncCompanion) })

  // ---------- 交互 ----------

  function onCupClick(event) {
    event.stopPropagation()
    if (!st || !st.settings.waterOn) return
    var i = Number(event.currentTarget.getAttribute('data-i'))
    if (i < st.day.drinks) return
    call('drink_to', { cup: i + 1 })
  }

  shadow.getElementById('ack').addEventListener('click', function () {
    hideCard()
    call('ack')
  })
  shadow.getElementById('snooze').addEventListener('click', function () {
    hideCard()
    call('snooze')
  })
  shadow.getElementById('pauseToday').addEventListener('click', function () {
    hideCard()
    closePanel()
    call('pause_today')
  })

  shadow.getElementById('cupDrink').addEventListener('click', function () {
    if (!cupToken) return
    var since = cupToken
    hideCupCard()
    call('drink', { fullSince: since })
  })
  shadow.getElementById('cupGotIt').addEventListener('click', hideCupCard)
  miniGear.addEventListener('click', openPanel)

  // 使用系统菜单，靠近屏幕边缘或缩小挂件时也能完整展开。
  var deskMenu
  async function createDeskMenu() {
    var api = window.__TAURI__.menu
    var power = await api.MenuItem.new({ text: t('dayOn'), action: function () { activate('pc') } })
    var away = await api.MenuItem.new({ text: t('away'), action: function () { activate('chair') } })
    var week = await api.MenuItem.new({ text: t('week'), action: function () { invoke('open_summary').catch(console.error) } })
    var settings = await api.MenuItem.new({ text: t('settings'), action: openPanel })
    var reset = await api.MenuItem.new({ text: t('resetView'), action: function () {
      if (companion) companion.setAngle(0, false)
    } })
    var mini = await api.MenuItem.new({ text: t('miniCollapse'), action: function () {
      if (!st.settings.waterOn) return
      closeOverlays()
      toggleMini(!miniOn())
    } })
    var close = await api.MenuItem.new({ text: t('closeHide'), action: function () {
      closeOverlays()
      invoke('close_from_button').catch(console.error)
    } })
    var menu = await api.Menu.new({ items: [power, away, { item: 'Separator' }, week, settings, reset, mini, { item: 'Separator' }, close] })
    return { menu, power, away, week, settings, reset, mini, close }
  }

  async function showDeskMenu() {
    if (!st) return
    try {
      if (!deskMenu) deskMenu = createDeskMenu()
      var items = await deskMenu
      await Promise.all([
        items.power.setText(t(st.runtime.pcOn ? 'dayOff' : 'dayOn')),
        items.away.setText(t(st.runtime.away ? 'miniBack' : 'away')),
        items.away.setEnabled(st.runtime.pcOn),
        items.week.setText(t('week')),
        items.settings.setText(t('settings')),
        items.reset.setText(t('resetView')),
        items.reset.setEnabled(!miniOn() && !!companion && companion.angle !== 0),
        items.mini.setText(t(miniOn() ? 'miniExpand' : 'miniCollapse')),
        items.mini.setEnabled(st.settings.waterOn),
        items.close.setText(t(st.settings.closeAction === 'quit' ? 'closeQuit' : 'closeHide'))
      ])
      await items.menu.popup()
    } catch (err) {
      console.error('打开工位菜单失败', err)
      openPanel()
    }
  }

  // 右键按下时捕获指针，拖出窗口也能转。松手时区分菜单和旋转。
  var turn = null
  pet.addEventListener('pointerenter', function () {
    if (st && !turn) renderControls()
  })
  pet.addEventListener('contextmenu', function (event) {
    event.preventDefault()
    if (event.button !== 2 && !turn) showDeskMenu()
  })
  pet.addEventListener('pointerdown', function (event) {
    if (event.button !== 2) return
    pet.removeAttribute('title')
    turn = { id: event.pointerId, x: event.clientX, angle: companion ? companion.angle : 0, moved: false }
    pet.setPointerCapture(event.pointerId)
  })
  pet.addEventListener('pointermove', function (event) {
    if (!turn || turn.id !== event.pointerId || !companion || !(event.buttons & 2)) return
    var dx = event.clientX - turn.x
    if (!turn.moved && Math.abs(dx) < 4) return
    turn.moved = true
    pet.style.cursor = 'ew-resize'
    companion.setAngle(turn.angle - dx * 180 / Math.max(1, canvas.clientWidth), true)
  })
  function endTurn(event) {
    if (!turn || turn.id !== event.pointerId) return
    var moved = turn.moved
    turn = null
    pet.style.cursor = ''
    if (moved) companion.setAngle(companion.angle, false)
    else if (event.type === 'pointerup' && event.button === 2) showDeskMenu()
  }
  pet.addEventListener('pointerup', endTurn)
  pet.addEventListener('pointercancel', endTurn)
  pet.addEventListener('lostpointercapture', endTurn)

  miniStart.addEventListener('click', function () { activate('pc') })
  miniBack.addEventListener('click', function () { activate('chair') })
  miniBar.addEventListener('contextmenu', function (event) {
    event.preventDefault()
    showDeskMenu()
  })

  miniRestore.addEventListener('click', function (event) {
    event.stopPropagation()
    toggleMini(false)
  })

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && !companion?.skipShift()) closeOverlays()
  })

  document.addEventListener('pointerdown', function (event) {
    var path = event.composedPath()
    if (overlay && !path.includes(card) && !path.includes(cupCard) && !path.includes(pet)) closeOverlays()
  }, true)

  pet.addEventListener('wheel', function (event) {
    if (!st || !event.deltaY || miniOn()) return
    event.preventDefault()
    call('adjust_scale', { step: event.deltaY < 0 ? 1 : -1 })
  }, { passive: false })

  // 窗口拖动：按下后移动超过 4px 才交给系统拖动；短按保留点击语义
  function bindWindowDrag(node, canStart) {
    var drag = null
    node.addEventListener('pointerdown', function (event) {
      if (event.button !== 0) return
      if (canStart && !canStart(event)) return
      drag = { x: event.clientX, y: event.clientY, pointerId: event.pointerId }
      // 捕获指针，避免快速移动或移出挂件后丢失 pointermove/up。
      if (node.setPointerCapture) node.setPointerCapture(event.pointerId)
    })
    node.addEventListener('pointermove', function (event) {
      if (!drag || event.pointerId !== drag.pointerId) return
      if (!(event.buttons & 1)) { drag = null; return }
      if (Math.abs(event.clientX - drag.x) + Math.abs(event.clientY - drag.y) < 4) return
      drag = null
      appWindow.startDragging().catch(function (err) {
        console.error('start_dragging', err)
      })
    })
    function release(event) {
      if (drag && event.pointerId === drag.pointerId) drag = null
    }
    node.addEventListener('pointercancel', release)
    node.addEventListener('lostpointercapture', release)
    node.addEventListener('pointerup', function (event) {
      if (!drag || event.pointerId !== drag.pointerId) return
      var start = drag
      release(event)
      if (node !== pet || Math.abs(event.clientX - start.x) + Math.abs(event.clientY - start.y) >= 4) return
      if (companion && !unavailable) {
        if (companion.skipShift()) return
        activate(companion.pick(start.x, start.y))
      }
    })
  }

  bindWindowDrag(pet, function (event) { return !event.target.closest('button') })

  bindWindowDrag(miniBar, function (event) {
    return !event.target.closest('button, .miniacts')
  })

  function activate(target) {
    if (!st || !target) return
    if (target === 'pc') {
      closeOverlays()
      call('power', { on: !st.runtime.pcOn })
    } else if (target === 'cup' && st.settings.waterOn) {
      call('drink', { fullSince: st.day.fullSince || null })
    } else if (target === 'chair' && st.runtime.away) {
      call('back')
    } else if ((target === 'pet' || target === 'chair') && st.runtime.pcOn && !st.runtime.away) {
      closeOverlays()
      call('away')
    }
  }
  ;[pc, chair, cup].forEach(function (node) {
    node.addEventListener('click', function () { activate(node.id) })
  })

  function onTimerEvent(kind) {
    if (kind === 'Remind' || kind === 'RetryRemind') {
      showCard()
    } else if (kind === 'ReminderHide') {
      hideCard()
    } else if (kind === 'CupFull' || kind === 'CupRetry') {
      showCupCard()
    }
  }

  listen('fullscreen-quiet', function (event) {
    fullscreenQuiet = event.payload
    syncCompanion()
    if (fullscreenQuiet && overlay === 'cup') {
      pendingCup = cupToken
      hideCupCard()
    } else if (!fullscreenQuiet && pendingCup && overlay !== 'card') {
      pendingCup = null
      showCupCard()
    }
  })

  listen('settings-visible', function (event) {
    panelVisible = event.payload
    syncCompanion()
    fit()
  })

  listen('state-changed', function (event) {
    st = event.payload
    render()
  })

  document.addEventListener('visibilitychange', function () {
    render()
  })

  listen('timer-event', function (event) {
    onTimerEvent(event.payload)
  })

  window.addEventListener('app-page-loaded', function () {
    invoke('get_state').then(function (snapshot) {
      st = snapshot
      render()
    }).catch(function (err) {
      console.error('get_state', err)
    })
  })
})()
