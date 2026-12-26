(function () {
  'use strict'
  var tauri = window.__TAURI__
  if (!tauri) return
  var core = tauri.core
  var toast = document.getElementById('toast')
  var title = document.getElementById('title')
  var body = document.getElementById('body')
  var timer = null

  function clearTimer() {
    if (timer) { clearTimeout(timer); timer = null }
  }

  tauri.event.listen('toast-show', function (event) {
    var payload = event.payload || {}
    title.textContent = payload.title || ''
    body.textContent = payload.body || ''
    clearTimer()
    // 12 秒后自动消失；再次提醒会重置计时。
    timer = setTimeout(function () {
      timer = null
      core.invoke('hide_toast').catch(function () {})
    }, 12000)
    toast.classList.remove('show')
    void toast.offsetWidth
    toast.classList.add('show')
  })

  // 点击提示才打开挂件，不自动展开。
  toast.addEventListener('click', function () {
    clearTimer()
    core.invoke('open_from_toast').catch(function () {})
  })
})()
