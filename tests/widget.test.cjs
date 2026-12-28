const test = require('node:test')
const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const { once } = require('node:events')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { setTimeout: delay } = require('node:timers/promises')

// 仅启动当前项目的调试程序，独立存档和 WebView2 目录，关闭通知和自启。
async function waitFor(check, label) {
  for (let i = 0; i < 100; i++) {
    const result = await check()
    if (result) return result
    await delay(100)
  }
  throw new Error('等待超时 ' + label)
}

async function connect(target, t) {
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await once(ws, 'open')
  t.after(() => ws.close())
  let seq = 0
  return async expression => {
    const id = ++seq
    ws.send(JSON.stringify({ id, method: 'Runtime.evaluate',
      params: { expression, awaitPromise: true, returnByValue: true } }))
    const [event] = await once(ws, 'message', { signal: AbortSignal.timeout(6000) })
    const reply = JSON.parse(event.data)
    assert.equal(reply.id, id)
    if (reply.error || reply.result.exceptionDetails) throw Error(JSON.stringify(reply))
    return reply.result.result.value
  }
}

test('Windows 挂件与设置、提醒、周报联动', { skip: process.platform !== 'win32' || !process.env.RUN_WIDGET_UI, timeout: 60000 }, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reminder4health-ui-'))
  async function cleanup() {
    const target = fs.realpathSync(dir)
    if (path.dirname(target) === fs.realpathSync(os.tmpdir()) && path.basename(target).startsWith('reminder4health-ui-')) {
      // WebView2 进程会稍晚释放缓存文件。
      await delay(1000)
      await fs.promises.rm(target, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    }
  }
  const now = new Date()
  const state = {
    settings: { smartAway: false, notifications: false, fullscreenDnd: false, sound: false, showWork: false, lang: 'zh', closeAction: 'quit' },
    day: { dayKey: [now.getFullYear(), now.getMonth()+1, now.getDate()].join('-'), waterMs: 3600000 },
    runtime: { pcOn: true, nextDueAt: Date.now() }
  }
  const file = path.join(dir, 'state.json')
  fs.writeFileSync(file, JSON.stringify(state))
  const exe = path.resolve(__dirname, '../src-tauri/target/debug/reminder4health.exe')
  const child = spawn(exe, [], { windowsHide: true, stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, REMINDER4HEALTH_STATE: dir, WEBVIEW2_USER_DATA_FOLDER: dir,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=0' } })
  t.after(async () => {
    if (child.exitCode === null) {
      const ended = once(child, 'exit')
      child.kill()
      await ended
    }
    await cleanup()
  })
  const portFile = path.join(dir, 'EBWebView', 'DevToolsActivePort')
  const port = await waitFor(() => fs.existsSync(portFile) && Number(fs.readFileSync(portFile,'utf8').split('\n')[0]), '独立 WebView2 端口')
  const targets = await waitFor(async () => {
    const list = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()
    return list.filter(x => x.url.startsWith('http://tauri.localhost/')).length === 4 && list
  }, '四个页面')
  const page = name => connect(targets.find(x => x.url === 'http://tauri.localhost/' + name), t)
  const main = await page(''), settings = await page('settings.html'), summary = await page('summary.html')
  // 页面目标在 Tauri 注入接口之前就会出现，等四个窗口完成导航。
  for (const view of [main, settings, summary]) {
    await waitFor(async () => {
      try {
        return await view("document.readyState==='complete' && !!window.__TAURI__?.core")
      } catch (err) {
        if (!String(err).includes('context')) throw err
        return false
      }
    }, 'Tauri 接口初始化')
  }
  await main("window.widget=document.querySelector('#reminder4health-widget');window.el=id=>widget.shadowRoot.getElementById(id);window.invoke=__TAURI__.core.invoke;true")
  await waitFor(() => main("!el('card').hidden"), '站立卡片')
  await waitFor(() => main("widget.hasAttribute('data-xiaoman') && el('xiaoman').clientWidth>0"), '默认显示 Bellora')
  assert.equal(await main("!!widget.shadowRoot.querySelector('svg.scene') || widget.hasAttribute('data-following')"), false)
  assert.equal(await main("getComputedStyle(el('pet')).backgroundColor"), 'rgba(0, 0, 0, 0)')
  assert.equal(await main("el('cupCard').hidden"), true)
  const token = await main("invoke('get_state').then(s=>s.day.fullSince)")
  assert.ok(token)
  await main("el('ack').click()")
  await waitFor(() => main("!el('cupCard').hidden"), '排队的满杯卡片')
  await main("el('cup').dispatchEvent(new MouseEvent('click',{bubbles:true}))")
  await waitFor(() => main("el('cupCard').hidden"), '关闭旧卡片')
  const saved = await main("invoke('drink',{fullSince:" + token + "})")
  assert.equal(saved.day.drinks, 1)
  assert.equal(saved.day.standAcks, 1)
  await main("invoke('open_summary')")
  await waitFor(() => summary("document.querySelector('#rows tr:last-child td:nth-child(2)')?.textContent === '1 / 8'"), '周报记水')
  await summary("window.dispatchEvent(new Event('app-page-loaded'))")
  await delay(250)
  assert.equal(await summary("document.querySelectorAll('#rows tr').length"), now.getDay() || 7)
  // 检查松开指针后无按键移动不会调用系统拖动。
  await main(`(()=>{
    const pet=el('pet'), prototype=Object.getPrototypeOf(__TAURI__.window.getCurrentWindow())
    window.dragCalls=0
    const start=prototype.startDragging
    prototype.startDragging=async()=>{window.dragCalls++}
    pet.setPointerCapture=()=>{}
    for (const [type,x,buttons] of [['pointerdown',2,1],['pointerup',2,0],['pointermove',15,0]]) {
      pet.dispatchEvent(new PointerEvent(type,{pointerId:1,clientX:x,buttons}))
    }
    delete pet.setPointerCapture
    prototype.startDragging=start
  })()`)
  assert.equal(await main('dragCalls'), 0)
  await main("invoke('back')")
  assert.equal(await main("!!widget.shadowRoot.querySelector('#menuBtn,#miniBtn,#closeBtn')"), false)
  // 只替换弹出动作，实际创建系统菜单并检查菜单项，避免测试等待用户点击。
  await main(`(()=>{
    const proto=__TAURI__.menu.Menu.prototype
    window.popup=proto.popup
    window.menus=[]
    proto.popup=async function(){ menus.push(await Promise.all((await this.items())
      .filter(item=>item.kind==='MenuItem').map(async item=>[await item.text(),await item.isEnabled()]))) }
    window.rightDrag=dx=>{
      const pet=el('pet')
      pet.setPointerCapture=()=>{}
      for(const [type,x,buttons] of [['pointerdown',100,2],['pointermove',100+dx,2],['pointerup',100+dx,0]]){
        pet.dispatchEvent(new PointerEvent(type,{pointerId:3,button:2,buttons,clientX:x}))
      }
      pet.dispatchEvent(new MouseEvent('contextmenu',{button:2,bubbles:true,cancelable:true}))
      delete pet.setPointerCapture
    }
    rightDrag(60)
  })()`)
  assert.ok(await main("Number(localStorage.getItem('xiaoman.angle'))<0"))
  await main("rightDrag(1)")
  await waitFor(()=>main("menus.length===1"), '右键菜单')
  assert.deepEqual(await main("menus[0]"), [['下班',true],['临时离开',true],['本周小结',true],['设置',true],['重置视角',true],['收起到小杯排',true],['退出程序',true]])
  await main("rightDrag(-60)")
  assert.equal(await main("Number(localStorage.getItem('xiaoman.angle'))"),0)
  await main("el('pet').dispatchEvent(new WheelEvent('wheel',{deltaY:-120}))")
  await waitFor(() => main("widget.style.getPropertyValue('--scale').startsWith('1.05') || Math.abs(Number(widget.style.getPropertyValue('--scale'))-1.05)<0.001"), '滚轮缩放')
  await delay(350)
  await main("invoke('open_settings')")
  await settings("window.el=id=>document.getElementById(id);true")
  await waitFor(() => settings("el('fInterval').value === '30'"), '设置初始化')
  // 清空数字输入框再提交不应该把当前值静默改成最小值。
  for (const [id, key, value] of [['fInterval', 'interval', 30], ['fWaterGoal', 'waterGoal', 8], ['fAwayIdle', 'awayIdleMinutes', 2]]) {
    await settings(`(()=>{const input=el('${id}');input.focus();input.value='';input.dispatchEvent(new Event('change'));input.blur()})()`)
    await waitFor(() => settings(`el('${id}').value==='${value}'`), '保留原数值 ' + id)
    assert.equal(await main(`invoke('get_state').then(s=>s.settings.${key})`), value)
  }
  assert.equal(await settings("el('fFollow').checked"), false)
  assert.equal(await settings("el('fWaterColor').value"), '#328cff')
  await settings("el('waterColors').children[3].click()")
  await waitFor(()=>main("el('miniCups').style.getPropertyValue('--water-color')==='#fa7caa'"), '切换预设水色')
  await settings("el('waterColors').children[0].click()")
  await waitFor(()=>main("invoke('get_state').then(s=>s.settings.waterColor==='#328cff')"), '恢复蓝色')
  await settings("el('fWaterColor').focus();el('fWaterColor').value='bad';el('fWaterColor').blur()")
  assert.equal(await settings("el('fWaterColor').value"), '#328cff')
  await settings("el('fWaterColor').value='#D1874A';el('fWaterColor').dispatchEvent(new Event('input'))")
  await waitFor(()=>main("invoke('get_state').then(s=>s.settings.waterColor==='#d1874a')"), '无需失焦即可保存色值')
  await settings("el('fWaterColor').focus();el('fWaterColor').value='5372EF';el('fWaterColor').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}))")
  await waitFor(()=>main("invoke('get_state').then(s=>s.settings.waterColor==='#5372ef')"), '保存自定义水色')
  assert.equal(await settings("el('fLang').options[0].textContent"), '跟随系统')
  assert.equal(await settings("el('lFollow').textContent"), 'Bellora · 跨应用跟随')
  assert.equal(await main("el('badge')===null"), true)
  assert.equal(await settings("!el('fFont') && el('fName').placeholder==='Bellora'"), true)
  await settings("el('fName').focus();el('fName').value='  栗子  ';el('fName').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}))")
  await waitFor(() => main("widget.shadowRoot.querySelector('[data-i18n=standLabel]').textContent==='栗子提醒你'"), '改名同步提醒')
  assert.equal(await settings("el('deskTitle').textContent"), '栗子的工位')
  await settings("el('resetName').click()")
  await waitFor(() => main("invoke('get_state').then(s=>s.settings.petName==='')"), '恢复默认名')
  // 试演不改变上班、计时或喝水记录，只有“应用搭配”提交四个选项。
  const getLook = () => main("invoke('get_state').then(s=>s.settings.appearance)")
  const original = { pet:'xiaoman', table:'classic', chair:'classic', computer:'classic' }
  assert.deepEqual(await getLook(), original)
  await settings("el('openStudio').click()")
  await waitFor(() => settings("!!el('modelPreview') && !el('studio').hidden && el('modelPreview').width>0"), '搭配试演')
  await settings(`window.choose=(tab,item)=>{
    document.querySelector('button[data-tab="'+tab+'"]').click()
    document.querySelector('button[data-id="'+item+'"]').click()
  };choose('pet','rabbit');el('trySpecial').click();true`)
  assert.equal(await settings("el('motionSelect').value"), 'signature')
  await settings("el('trySpecial').click()")
  assert.equal(await settings("el('motionSelect').value"), 'instinct')
  assert.equal(await settings("el('motionSelect').selectedOptions[0].textContent"), '抽鼻探听')
  await settings("choose('pet','calico');el('facePreview').click()")
  assert.equal(await settings("el('motionSelect').selectedOptions[0].textContent"), '追视扩瞳')
  assert.equal(await settings("!!el('modelPreview').getContext('webgl2')"), true)
  await settings("el('cancelLook').click()")
  assert.deepEqual(await getLook(), original)
  await settings("el('openStudio').click();choose('pet','rabbit');choose('suite','garden');choose('chair','lagoon');choose('computer','orbit')")
  await settings("el('turnPreview').click()")
  assert.equal(await settings("document.querySelector('.lookInfo').textContent"), '主屏卫星绕行，副屏火箭升空')
  assert.equal(await settings("el('pawPreview').textContent"), '手部')
  await settings(`el('pawPreview').click()
    el('motionSelect').value='drink';el('motionSelect').dispatchEvent(new Event('change'))
    el('motionTime').value='500';el('motionTime').dispatchEvent(new Event('input'))`)
  assert.equal(await settings("el('playMotion').textContent"), '播放')
  await settings("choose('pet','penguin');choose('pet','rabbit')")
  assert.equal(await settings("el('motionSelect').value==='drink' && el('motionTime').value==='500' && el('playMotion').textContent==='播放'"),true)
  await settings("el('applyLook').click()")
  await waitFor(() => main("widget.shadowRoot.querySelector('[data-i18n=standLabel]').textContent==='团子提醒你'"), '角色同步')
  assert.deepEqual(await getLook(), { pet:'rabbit',table:'garden',chair:'lagoon',computer:'orbit' })
  assert.equal(await settings("el('fName').placeholder"), '团子')
  assert.equal(await main("invoke('get_state').then(s=>s.day.drinks===1 && s.day.standAcks===1 && s.runtime.pcOn)"), true)
  assert.equal(await main("widget.shadowRoot.querySelector('#card img').getAttribute('src')"), 'portraits/rabbit.webp')
  await settings("el('openStudio').click();choose('pet','xiaoman');choose('suite','classic');el('applyLook').click()")
  await waitFor(() => main("widget.shadowRoot.querySelector('[data-i18n=standLabel]').textContent==='Bellora提醒你'"), '恢复默认伙伴')
  assert.deepEqual(await getLook(), original)
  // 三维预览完成后窗口可能已失去系统焦点，先恢复焦点再模拟手动编辑。
  if (!await settings("document.hasFocus()")) await main("invoke('open_settings')")
  await waitFor(() => settings("document.hasFocus()"), '设置窗口获得焦点')
  await settings("el('fName').focus();el('fName').value='豆包';el('fName').blur()")
  await waitFor(() => main("invoke('get_state').then(s=>s.settings.petName==='豆包')"), '失焦保存名字')
  await settings("el('fFollow').click()")
  await waitFor(() => main("widget.hasAttribute('data-following')"), '开启跨应用跟随')
  assert.equal(await settings("!!el('fBgOpacity')"), false)
  assert.equal(await main("invoke('get_state').then(s=>s.settings.followInput)"), true)
  // 跟随动作只接收本机后端的事件，页面不需要广播模拟输入的权限。
  assert.equal(await main("__TAURI__.event.emit('paw-motion',{}).then(()=>true,()=>false)"), false)
  await delay(250)
  assert.ok(await main("el('xiaoman').width>=el('xiaoman').clientWidth && !!el('xiaoman').getContext('webgl2')"))
  // 从实际三维画布命中显示器，检查收工后仍能通过同一个入口开工。
  await main(`window.tapMonitor=()=>{
    const pet=el('pet'),canvas=el('xiaoman'),rect=canvas.getBoundingClientRect()
    pet.setPointerCapture=()=>{}
    for(const type of ['pointerdown','pointerup']){
      canvas.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:2,
        clientX:rect.left+rect.width*.83,clientY:rect.top+rect.height*.34}))
    }
    delete pet.setPointerCapture
  };true`)
  const pausedUntil = await main("invoke('pause_today').then(s=>s.runtime.pausedUntil)")
  assert.ok(pausedUntil > Date.now())
  for (const on of [false, true]) {
    await main("tapMonitor()")
    await waitFor(() => main("invoke('get_state').then(s=>s.runtime.pcOn===" + on + ")"), '三维显示器开关')
    await delay(150)
    await main("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))")
    assert.equal(await main("invoke('get_state').then(s=>s.day.drinks)"), 1)
    assert.equal(await main("invoke('get_state').then(s=>s.runtime.pausedUntil)"), pausedUntil)
  }
  await main("invoke('resume')")
  // 点显示器会收起设置面板，后面的缩放预览需要重新打开。
  await main("invoke('open_settings')")
  await settings("el('fFollow').click()")
  await waitFor(() => main("!widget.hasAttribute('data-following')"), '关闭跨应用跟随')
  assert.equal(await main("widget.hasAttribute('data-xiaoman') && el('xiaoman').clientWidth>0"), true)
  for (const id of ['statWork','idleField']) assert.equal(await settings("getComputedStyle(el('" + id + "')).display"), 'none')
  await settings("el('fInterval').focus();el('fInterval').value='75'")
  await main("invoke('drink')")
  await delay(200)
  assert.equal(await settings("el('fInterval').value"), '75')
  await settings("el('fInterval').value='30';el('fInterval').blur()")
  await settings("el('fLang').value='en';el('fLang').dispatchEvent(new Event('change'))")
  await waitFor(() => settings("el('fCloseAction').options[1].textContent==='Quit app'"), '英文设置')
  assert.equal(await settings("el('fNotifications').checked"), false)
  assert.equal(await settings("el('deskTitle').textContent"), '豆包’s desk')
  // 点到窗口外会自动收起设置，缩放预览需要在设置可见时测试。
  await main("invoke('open_settings')")
  const width = await main("innerWidth")
  await settings("el('fScale').value='200';el('fScale').dispatchEvent(new Event('input'))")
  await delay(450)
  assert.equal(await main('innerWidth'), width)
  await settings("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))")
  await waitFor(() => main("innerWidth > " + width), '关闭设置重新适配')
  await main("invoke('get_state').then(s=>invoke('update_settings',{settings:{...s.settings,waterOn:false}}))")
  await main("rightDrag(0)")
  await waitFor(()=>main("menus.length===2"), '英文右键菜单')
  assert.deepEqual(await main("menus[1]"), [['Clock out',true],['Take a break',true],['This week',true],['Settings',true],['Reset view',false],['Collapse to cups',false],['Quit app',true]])
  await main("__TAURI__.menu.Menu.prototype.popup=popup;true")
  assert.equal((await main("invoke('set_mini',{mini:true})")).runtime.mini, false)
  for (const [waterGoal, scale] of [[8,1],[20,2],[20,3]]) {
    await main("invoke('get_state').then(s=>invoke('update_settings',{settings:{...s.settings,waterOn:true,waterGoal:" + waterGoal + ",scale:" + scale + "}}))")
    await main("invoke('set_mini',{mini:true})")
    await delay(550)
    assert.equal(await main("getComputedStyle(el('miniCups').querySelector('.mwater')).fill"), 'rgb(83, 114, 239)')
    const bounds = await main("(()=>{let c=el('miniCups').children;return [0,c.length-1].map(i=>{c[i].style.transform='scale(2)';const r=c[i].getBoundingClientRect();return [r.left,r.top,innerWidth-r.right,innerHeight-r.bottom]})})()")
    assert.ok(bounds.flat().every(x => x>=0), JSON.stringify({waterGoal,scale,bounds}))
  }
  await main("el('miniStart').click()")
  await waitFor(() => main("el('miniStart').textContent==='Clock in' && el('miniCups').hidden"), '迷你下班')
  await main("el('miniStart').click()")
  await waitFor(() => main("el('miniStart').textContent==='Clock out' && !el('miniCups').hidden"), '迷你上班')
  assert.equal(await main("invoke('get_state').then(s=>s.day.drinks)"), 2)
  await main("invoke('drink_to',{cup:3})")
  const exit = once(child, 'exit')
  await main("setTimeout(()=>invoke('close_from_button'), 100);true")
  await exit
  assert.equal(JSON.parse(fs.readFileSync(file)).day.drinks, 3)
  assert.equal(JSON.parse(fs.readFileSync(file)).settings.petName, '豆包')
  assert.equal(JSON.parse(fs.readFileSync(file)).settings.waterColor, '#5372ef')
})
