(function () {
  'use strict'
  var invoke = window.__TAURI__.core.invoke
  function text(id, value) { document.getElementById(id).textContent = value }
  function duration(ms, zh) {
    var minutes = Math.floor(ms / 60000)
    var hours = Math.floor(minutes / 60)
    if (hours) return zh ? hours + ' 小时 ' + (minutes % 60) + ' 分' : hours + 'h ' + (minutes % 60) + 'm'
    return zh ? minutes + ' 分钟' : minutes + ' min'
  }
  function language(value) {
    if (value === 'zh' || value === 'en') return value
    return String(navigator.language || 'en').toLowerCase().indexOf('zh') === 0 ? 'zh' : 'en'
  }
  var request = 0
  function load() {
    var current = ++request
    invoke('history_report').then(function (report) {
      if (current !== request) return
      text('error', '')
      var zh = language(report.lang) === 'zh'
      document.documentElement.lang = zh ? 'zh-CN' : 'en'
      text('title', zh ? '本周小结' : 'This week')
      text('streakLabel', zh ? '连续达标' : 'Goal streak')
      text('workLabel', zh ? '本周总在座' : 'Week at desk')
      text('waterTitle', zh ? '每日喝水' : 'Daily water')
      text('dateHead', zh ? '日期' : 'Date')
      text('waterHead', zh ? '喝水杯数' : 'Cups')
      text('workHead', zh ? '在座时长' : 'At desk')
      text('streak', report.streakDays + (zh ? ' 天' : ' days'))
      text('work', duration(report.weekTotalWorkedMs, zh))
      text('goal', zh ? '每天的目标是 ' + report.goal + ' 杯' : 'Daily goal of ' + report.goal + ' cups')
      var rows = document.getElementById('rows')
      rows.replaceChildren()
      report.week.forEach(function (day, index) {
        var row = document.createElement('tr')
        if (index === report.week.length - 1) row.className = 'today'
        var date = document.createElement('td')
        var parts = day.dayKey.split('-')
        date.textContent = parts.length === 3 ? parts[1] + '/' + parts[2] : day.dayKey
        var water = document.createElement('td')
        water.textContent = day.drinks + ' / ' + report.goal
        var progress = document.createElement('progress')
        progress.max = report.goal
        progress.value = day.drinks
        progress.setAttribute('aria-hidden', 'true')
        water.prepend(progress)
        if (day.drinks >= report.goal) water.className = 'met'
        var work = document.createElement('td')
        work.textContent = duration(day.workedMs, zh)
        row.appendChild(date)
        row.appendChild(water)
        row.appendChild(work)
        rows.appendChild(row)
      })
    }).catch(function (error) {
      if (current !== request) return
      text('error', '无法读取小结 / Unable to load report: ' + error)
    })
  }
  // 小结窗口随应用启动提前加载；状态就绪后再读取报告。
  window.addEventListener('app-page-loaded', load)
  window.__TAURI__.event.listen('refresh-summary', load)
  window.__TAURI__.event.listen('state-changed', function () {
    if (!document.hidden) load()
  })
})()
