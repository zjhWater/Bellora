import { appearance, animals, suites, portrait } from './xiaoman/catalog.js'

// 设置面板独立窗口：读取/保存设置，与主窗口通过 state-changed 同步。
(function () {
  'use strict'
  var core = window.__TAURI__.core
  var eventApi = window.__TAURI__.event
  var invoke = core.invoke
  var listen = eventApi.listen

  var TEXT = {
    zh: {
      notifications: '系统通知', follow: '跟随系统', hide: '隐藏到托盘', quit: '退出程序', failed: '设置保存失败',
      lang: '语言', statWork: '今日工作',
      interval: '提醒间隔', unitMinute: '分钟', sound: '提示音', volume: '提示音量',
      waterOn: '喝水提醒', unitCup: '杯', workRecord: '工作记录',
      waterColor: '蓄水颜色', colorHint: '输入六位十六进制色值，自动保存',
      colors: ['蓝色（恢复默认）', '薄荷绿', '紫罗兰', '樱花粉', '琥珀橙'],
      workRecordAuto: '累计开机且在座的时长', autoStart: '开机自启',
      smartAway: '智能休息', awayIdle: '空闲阈值',
      followInput: '{name} · 跨应用跟随', followHint: '开工后，{name}跟随其他应用里的键鼠动作。只在本机处理，不保存输入内容。',
      smartAwayHint: '空闲后自动离座，新输入自动回来；锁屏期间不计时',
      fullscreenDnd: '全屏时勿扰',
      fullscreenHint: '全屏时不弹卡片、不发通知、不响提示音；退出全屏后各补一次提醒',
      idleActions: '随机小动作', idleActionsHint: '工作中每隔 3–8 分钟转笔、看手机或做招牌动作，遵循系统的减少动态效果设置',
      closeAction: '菜单关闭操作', size: '画面大小', petName: '名字',
      nameHint: '最多 12 个字符，按回车或移开焦点保存。', resetName: '恢复默认', deskTitle: '{name}的工位',
      resume: '恢复提醒',
      durHM: function (h, m) { return h + ' 小时 ' + m + ' 分' },
      durMin: function (m) { return m + ' 分钟' },
      hintAway: '已离开电脑', hintOffWork: '今天已收工', hintOff: '点显示器开始工作',
      hintPaused: '已暂停到今天结束', hintNext: function (c) { return '下次提醒 ' + c }
    },
    en: {
      notifications: 'Notifications', follow: 'System', hide: 'Hide to tray', quit: 'Quit app', failed: 'Could not save settings',
      lang: 'Language', statWork: 'Worked',
      interval: 'Remind every', unitMinute: 'min', sound: 'Sound', volume: 'Volume',
      waterOn: 'Water', unitCup: 'cups', workRecord: 'Work log',
      waterColor: 'Water color', colorHint: 'A six-digit hex color saves automatically',
      colors: ['Blue (reset)', 'Mint', 'Violet', 'Pink', 'Amber'],
      workRecordAuto: 'desk time since boot', autoStart: 'Launch at login',
      smartAway: 'Smart away', awayIdle: 'Idle threshold',
      followInput: '{name} · Follow across apps', followHint: 'While working, {name} mirrors typing and mouse activity in other apps. Processed locally with no input history.',
      smartAwayHint: 'Away after idle, back on new input; no timing while locked',
      fullscreenDnd: 'Do not disturb in fullscreen',
      fullscreenHint: 'No cards, notifications or chimes in fullscreen; each reminder is shown once after leaving fullscreen',
      idleActions: 'Idle gestures', idleActionsHint: 'Pen twirls, phone checks and special moves every 3–8 minutes. Respects reduced motion.',
      closeAction: 'Close action', size: 'Size', petName: 'Name',
      nameHint: 'Up to 12 characters. Press Enter or click outside to save.', resetName: 'Reset', deskTitle: '{name}’s desk',
      resume: 'Resume',
      durHM: function (h, m) { return h + 'h ' + m + 'm' },
      durMin: function (m) { return m + ' min' },
      hintAway: 'Away from desk', hintOffWork: 'Done for today', hintOff: 'Click monitor to start',
      hintPaused: 'Paused until end of day', hintNext: function (c) { return 'Next reminder ' + c }
    }
  }

  var st = null
  var settingsBusy = false
  var pendingSettings = null

  var ids = ['fLang', 'fInterval', 'fSound', 'fNotifications', 'fVolume', 'fVolumeVal', 'fWaterOn', 'fWaterGoal',
    'drinkCount', 'waterColors', 'fWaterColor', 'fShowWork', 'fAutoStart', 'fSmartAway', 'fFollow',
    'fAwayIdle', 'fFullscreenDnd', 'fIdleActions', 'fCloseAction', 'fScale', 'fScaleVal', 'fName', 'resetName',
    'idleField', 'statWork', 'statWorkVal', 'resumeBtn', 'hint']
  var el = {}
  ids.forEach(function (id) { el[id] = document.getElementById(id) })

  function langTag() {
    var l = st && st.settings.lang
    if (l === 'zh' || l === 'en') return l
    return String(navigator.language || 'en').toLowerCase().indexOf('zh') === 0 ? 'zh' : 'en'
  }
  function t(key) { return (TEXT[langTag()] || TEXT.zh)[key] }
  function clampInt(v, min, max, fb) {
    if (v === '') return fb
    var n = Number(v)
    if (!isFinite(n)) return fb
    return Math.min(max, Math.max(min, Math.round(n)))
  }
  function fmtDuration(ms) {
    var m = Math.floor(ms / 60000), h = Math.floor(m / 60)
    return h ? t('durHM')(h, m % 60) : t('durMin')(m)
  }
  function clockText(ts) {
    var d = new Date(ts)
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')
  }

  function applyLang() {
    var map = {
      lNotifications: 'notifications', lLang: 'lang', lWork: 'statWork', lInterval: 'interval',
      uMin: 'unitMinute', uMin2: 'unitMinute', lSound: 'sound', lVolume: 'volume',
      lWater: 'waterOn', uCup: 'unitCup', lShowWork: 'workRecord', lWorkAuto: 'workRecordAuto',
      lWaterColor: 'waterColor',
      lAutoStart: 'autoStart', lSmart: 'smartAway', lIdle: 'awayIdle',
      lSmartHint: 'smartAwayHint', lDnd: 'fullscreenDnd', lDndHint: 'fullscreenHint',
      lFollow: 'followInput', lFollowHint: 'followHint',
      lIdleActions: 'idleActions', lIdleActionsHint: 'idleActionsHint',
      lClose: 'closeAction', lScale: 'size', lName: 'petName',
      deskTitle: 'deskTitle', resetName: 'resetName', nameHint: 'nameHint'
    }
    var look = appearance(st.settings.appearance)
    var index = langTag() === 'zh' ? 0 : 1
    var defaultName = animals[look.pet][index]
    var suite = look.table === look.chair && look.chair === look.computer
      ? suites[look.table][index] : ['混搭', 'Custom'][index]
    document.getElementById('lookLabel').textContent = animals[look.pet][index + 2] + ' · ' + suite
    var avatar = document.getElementById('avatar')
    if (avatar.getAttribute('src') !== portrait(look.pet)) avatar.src = portrait(look.pet)
    el.fName.placeholder = defaultName
    Object.keys(map).forEach(function (id) {
      var node = document.getElementById(id)
      if (node) node.textContent = t(map[id]).replace('{name}', function () { return st.settings.petName || defaultName })
    })
    el.fLang.options[0].textContent = t('follow')
    el.fCloseAction.options[0].textContent = t('hide')
    el.fCloseAction.options[1].textContent = t('quit')
    el.resumeBtn.textContent = t('resume')
    document.documentElement.lang = langTag() === 'zh' ? 'zh-CN' : 'en'
  }

  // 数值输入在提交前保留草稿，后台计时快照只刷新其他字段。
  function render() {
    if (!st) return
    var s = st.settings, rt = st.runtime
    applyLang()
    el.fLang.value = s.lang === 'zh' || s.lang === 'en' ? s.lang : 'auto'
    if (document.activeElement !== el.fInterval) el.fInterval.value = String(clampInt(s.interval, 5, 180, 30))
    el.fSound.checked = !!s.sound
    el.fNotifications.checked = s.notifications !== false
    el.fVolume.value = String(clampInt(s.volume, 0, 100, 70))
    el.fVolumeVal.textContent = clampInt(s.volume, 0, 100, 70) + '%'
    el.fWaterOn.checked = !!s.waterOn
    renderWaterColor(s.waterColor)
    if (document.activeElement !== el.fWaterGoal) el.fWaterGoal.value = String(clampInt(s.waterGoal, 1, 20, 8))
    el.drinkCount.textContent = String(st.day.drinks)
    el.fShowWork.checked = !!s.showWork
    el.statWork.hidden = !s.showWork
    el.statWorkVal.textContent = fmtDuration(st.day.workedMs)
    el.fAutoStart.checked = !!s.autoStart
    el.fSmartAway.checked = !!s.smartAway
    el.fFollow.checked = !!s.followInput
    if (document.activeElement !== el.fAwayIdle) el.fAwayIdle.value = String(clampInt(s.awayIdleMinutes, 1, 10, 2))
    el.idleField.hidden = !s.smartAway
    el.fFullscreenDnd.checked = !!s.fullscreenDnd
    el.fIdleActions.checked = s.idleActions !== false
    el.fCloseAction.value = s.closeAction === 'quit' ? 'quit' : 'hide'
    var pct = clampInt(Math.round(s.scale * 100), 50, 300, 100)
    el.fScale.value = String(pct)
    el.fScaleVal.textContent = pct + '%'
    if (document.activeElement !== el.fName) el.fName.value = s.petName || ''
    var now = Date.now()
    var paused = rt.pausedUntil && now < rt.pausedUntil
    el.resumeBtn.hidden = !paused || !rt.pcOn
    if (rt.away) el.hint.textContent = t('hintAway')
    else if (!rt.pcOn) el.hint.textContent = rt.offWork ? t('hintOffWork') : t('hintOff')
    else if (paused) el.hint.textContent = t('hintPaused')
    else if (rt.nextDueAt) el.hint.textContent = t('hintNext')(clockText(rt.nextDueAt))
    else el.hint.textContent = ''
  }

  function readForm() {
    return Object.assign({}, st.settings, {
      lang: el.fLang.value,
      interval: clampInt(el.fInterval.value, 5, 180, st.settings.interval),
      sound: el.fSound.checked,
      notifications: el.fNotifications.checked,
      volume: clampInt(el.fVolume.value, 0, 100, 70),
      waterOn: el.fWaterOn.checked,
      waterGoal: clampInt(el.fWaterGoal.value, 1, 20, st.settings.waterGoal),
      showWork: el.fShowWork.checked,
      autoStart: el.fAutoStart.checked,
      smartAway: el.fSmartAway.checked,
      followInput: el.fFollow.checked,
      awayIdleMinutes: clampInt(el.fAwayIdle.value, 1, 10, st.settings.awayIdleMinutes),
      fullscreenDnd: el.fFullscreenDnd.checked,
      idleActions: el.fIdleActions.checked,
      closeAction: el.fCloseAction.value === 'quit' ? 'quit' : 'hide',
      scale: clampInt(el.fScale.value, 50, 300, 100) / 100
    })
  }

  function pushSettings(next) {
    st.settings = next
    pendingSettings = next
    el.idleField.hidden = !next.smartAway
    flushSettings()
  }
  function flushSettings() {
    if (settingsBusy || !pendingSettings) return
    var next = pendingSettings
    pendingSettings = null
    settingsBusy = true
    invoke('update_settings', { settings: next }).then(function (snapshot) {
      document.getElementById('saveError').hidden = true
      if (pendingSettings) snapshot.settings = pendingSettings
      st = snapshot
    }).catch(function (err) {
      var error = document.getElementById('saveError')
      error.textContent = t('failed') + ' · ' + err
      error.hidden = false
      if (!pendingSettings) loadState()
    }).finally(function () {
      settingsBusy = false
      render()
      flushSettings()
    })
  }

  var numericFields = { fInterval: 'interval', fWaterGoal: 'waterGoal', fAwayIdle: 'awayIdleMinutes' }
  ;['fLang', 'fInterval', 'fSound', 'fNotifications', 'fWaterOn', 'fWaterGoal', 'fShowWork', 'fAutoStart',
    'fFollow', 'fSmartAway', 'fAwayIdle', 'fFullscreenDnd', 'fIdleActions', 'fCloseAction'].forEach(function (id) {
    el[id].addEventListener('change', function () {
      if (!st) return
      var next = readForm()
      var key = numericFields[id]
      if (key) {
        this.value = String(next[key])
        if (next[key] === st.settings[key]) return
      }
      pushSettings(next)
    })
  })
  ;['fVolume', 'fScale'].forEach(function (id) {
    el[id].addEventListener('input', function () { if (st) pushSettings(readForm()) })
  })

  var waterColors = ['#328cff', '#25ba9d', '#9768ed', '#fa7caa', '#f9a526']
  waterColors.forEach(function (color) {
    var button = document.createElement('button')
    button.type = 'button'
    button.style.setProperty('--swatch', color)
    button.addEventListener('click', function () { saveWaterColor(color) })
    el.waterColors.appendChild(button)
  })

  function renderWaterColor(color) {
    waterColors.forEach(function (value, i) {
      var button = el.waterColors.children[i]
      button.title = t('colors')[i]
      button.setAttribute('aria-label', button.title)
      button.setAttribute('aria-pressed', String(color === value))
    })
    el.fWaterColor.title = t('colorHint')
    el.fWaterColor.style.setProperty('--swatch', color)
    if (document.activeElement !== el.fWaterColor) el.fWaterColor.value = color
  }

  function saveWaterColor(color) {
    if (!st || color === st.settings.waterColor) return
    pushSettings(Object.assign({}, st.settings, { waterColor: color }))
    renderWaterColor(color)
  }
  // 输入完整色值就提交，切换窗口时不依赖输入框收到失焦事件。
  function commitWaterColor() {
    var field = el.fWaterColor
    if (field.validity.valid) saveWaterColor('#' + field.value.replace(/^#/, '').toLowerCase())
  }
  el.fWaterColor.addEventListener('input', commitWaterColor)
  el.fWaterColor.addEventListener('blur', function () {
    if (st) this.value = st.settings.waterColor
  })
  el.fWaterColor.addEventListener('keydown', function (event) {
    if (event.key !== 'Enter' || event.isComposing) return
    if (this.reportValidity()) {
      commitWaterColor()
      this.blur()
    }
  })

  function saveName() {
    if (!st) return
    var name = Array.from(el.fName.value.trim()).slice(0, 12).join('').trimEnd()
    el.fName.value = name
    if (name === (st.settings.petName || '')) return
    pushSettings(Object.assign({}, st.settings, { petName: name }))
    applyLang()
  }
  el.fName.addEventListener('blur', saveName)
  window.addEventListener('blur', function () {
    if (document.activeElement === el.fName) el.fName.blur()
  })
  el.fName.addEventListener('keydown', function (event) {
    if (event.key === 'Enter' && !event.isComposing) el.fName.blur()
  })
  el.resetName.addEventListener('click', function () {
    el.fName.value = ''
    saveName()
  })

  el.resumeBtn.addEventListener('click', function () {
    invoke('resume').then(function (snapshot) { st = snapshot; render() }).catch(function () {})
  })

  listen('state-changed', function (event) {
    var settings = st && st.settings
    st = event.payload
    if (settingsBusy && settings) st.settings = settings
    render()
  })

  function loadState() {
    invoke('get_state').then(function (snapshot) {
      st = snapshot
      render()
    }).catch(function (err) {
      console.error('get_state', err)
    })
  }
  var studio, openStudio = document.getElementById('openStudio')
  var home = document.getElementById('settingsHome')
  var showroom = document.getElementById('studio')
  openStudio.addEventListener('click', async function () {
    if (!st) return
    if (!studio) {
      var module = await import('./xiaoman/showroom.js')
      studio = module.createShowroom(showroom, function (look) {
        home.hidden = false
        if (look) pushSettings(Object.assign({}, st.settings, { appearance: look }))
        render()
        openStudio.focus()
      })
    }
    home.hidden = true
    studio.open(st.settings, langTag())
    window.scrollTo(0, 0)
    document.getElementById('cancelLook').focus()
  })

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
      if (!showroom.hidden) return studio.cancel()
      document.activeElement.blur()
      invoke('close_settings').catch(console.error)
    }
  })
  window.addEventListener('app-page-loaded', loadState)
  // 配置窗口随应用启动提前加载；状态就绪事件负责首次读取。
})()
