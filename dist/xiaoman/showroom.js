import { appearance, animals, instincts, suites } from './catalog.js'
import { clips, createPreview } from './preview.js'

const labels={
  zh:['伙伴与工位','取消','应用搭配','伙伴','套装','桌子','椅子','电脑','试演动作','播放','暂停','原视角','看屏幕','演示数据 · 拖动旋转','混搭','恢复原版','回放进度','半速','无法加载三维预览','近景','试动作','手部'],
  en:['Desk studio','Cancel','Apply','Buddy','Set','Desk','Chair','PC','Preview motion','Play','Pause','Reset','Screen','Demo data · Drag to rotate','Custom','Original','Playback position','Slow','3D preview unavailable','Close-up','Try it','Paws']
}
const categories=['pet','suite','table','chair','computer']
const pieces=categories.slice(2)
const selectedSuite=look=>pieces.every(key=>look[key]===look.table)?look.table:null

export function createShowroom(root,close,images={}){
  const standalone=!close
  root.classList.add('studio')
  root.innerHTML=`
    <div class="studioHead">
      <button type="button" id="cancelLook"></button>
      <h1 id="studioTitle"></h1>
      <button type="button" id="applyLook"></button>
    </div>
    <div class="viewer">
      <div class="platform">
        <canvas id="modelPreview"></canvas>
        <span class="demoNote"></span>
        <div class="viewTools"><button type="button" id="facePreview"></button><button type="button" id="pawPreview"></button><button type="button" id="turnPreview"></button><button type="button" id="resetPreview"></button></div>
      </div>
      <div class="transport">
        <select id="motionSelect"></select>
        <button type="button" id="playMotion"></button>
        <input type="range" min="0" max="1000" value="0" id="motionTime">
        <button type="button" id="slowMotion" aria-pressed="false">½×</button>
      </div>
    </div>
    <div class="choices">
      <div class="currentLook"><b id="actorName"></b><span id="setName"></span></div>
      <div class="tabButtons" role="group"></div>
      <div class="swatches"></div>
      <p class="lookInfo"></p>
    </div>`
  const find=s=>root.querySelector(s)
  const player=find('#playMotion'),clock=find('#motionTime'),actions=find('#motionSelect')
  const choices=find('.swatches'),tabs=find('.tabButtons')
  const cancel=find('#cancelLook'),apply=find('#applyLook')
  const slow=find('#slowMotion')
  let draft,tab,lang,words,waterColor
  const preview=createPreview(find('canvas'),(progress,playing)=>{
    clock.value=String(Math.round(1000*progress))
    const label=words[playing?10:9]
    if(player.textContent!==label)player.textContent=label
  })

  function options(){
    actions.replaceChildren()
    for(const [key,name] of Object.entries(clips)){
      if((key==='signature'||key==='instinct')&&draft.pet==='xiaoman')continue
      const text=key==='signature'?animals[draft.pet][4+lang]:key==='instinct'?instincts[draft.pet][lang]:name[lang]
      actions.add(new Option(text,key))
    }
  }
  function draw(compare=false){
    const keep=compare?actions.value:''
    options()
    if(keep&&[...actions.options].some(o=>o.value===keep))actions.value=keep
    try{
      preview.change(draft,waterColor,compare?actions.value:null)
      find('.transport').hidden=find('.viewTools').hidden=false
      find('.demoNote').textContent=words[13]
    }catch(err){
      find('.demoNote').textContent=words[18]
      find('.transport').hidden=true
      find('.viewTools').hidden=true
      console.error(err)
    }
    const actor=animals[draft.pet],suite=selectedSuite(draft)
    find('#actorName').textContent=actor[lang]+' · '+actor[2+lang]
    find('#setName').textContent=suite?suites[suite][lang]:words[14]
    refresh()
  }
  function refresh(){
    for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.tab===tab))
    for(const b of choices.children){
      if(!b.dataset.id){
        b.disabled=find('.transport').hidden
        continue
      }
      const active=(tab==='suite'?selectedSuite(draft):draft[tab])===b.dataset.id
      b.setAttribute('aria-pressed',String(active))
    }
    const describe=(key,i)=>suites[draft[key]][2+2*i+lang]
    const full=selectedSuite(draft)
    const instinct=instincts[draft.pet]?.[lang]
    const info=tab==='pet'?animals[draft.pet][4+lang]+(instinct?' · '+instinct:'')+' · '+
      (full?suites[full][6+lang]:pieces.map((key,i)=>words[5+i]+' '+suites[draft[key]][lang]).join(' / '))
      :tab==='suite'?pieces.map(describe).join(' · '):describe(tab,pieces.indexOf(tab))
    find('.lookInfo').textContent=info
  }
  function selectTab(next){
    tab=next
    choices.replaceChildren()
    choices.dataset.tab=tab
    const pet=tab==='pet'
    for(const [key,names] of Object.entries(pet?animals:suites)){
      const b=document.createElement('button')
      b.type='button'
      b.dataset.id=key
      const img=new Image()
      img.alt=''
      const icon=(pet?'':tab+'-')+key+'.webp'
      img.src=images[icon]||'portraits/'+icon
      const label=document.createElement('span')
      label.textContent=names[lang]
      b.title=pet?names[2+lang]:names[lang]
      b.setAttribute('aria-label',pet?names[lang]+' · '+names[2+lang]:names[lang])
      b.append(img,label)
      b.addEventListener('click',()=>{
        if(b.getAttribute('aria-pressed')==='true')return
        if(tab==='suite')for(const piece of pieces)draft[piece]=key
        else draft[tab]=key
        draw(true)
      })
      choices.appendChild(b)
    }
    if(pet){
      const demo=document.createElement('button')
      demo.type='button';demo.id='trySpecial';demo.textContent=words[20]
      demo.addEventListener('click',()=>{
        actions.value=draft.pet==='xiaoman'?'stretch':actions.value==='signature'?'instinct':'signature'
        preview.show(actions.value,true)
      })
      choices.appendChild(demo)
    }
    refresh()
  }
  function open(settings,language){
    words=labels[language]
    lang=language==='en'?1:0
    draft=appearance(settings.appearance)
    waterColor=settings.waterColor||'#328cff'
    root.hidden=false
    find('#studioTitle').textContent=words[0]
    cancel.textContent=standalone?words[15]:words[1]
    apply.textContent=standalone?(lang?'简体中文':'English'):words[2]
    find('#resetPreview').textContent=words[11]
    find('#turnPreview').textContent=words[12]
    find('#facePreview').textContent=words[19]
    find('#pawPreview').textContent=words[21]
    find('.demoNote').textContent=words[13]
    tabs.setAttribute('aria-label',words[0])
    actions.setAttribute('aria-label',words[8])
    clock.setAttribute('aria-label',words[16])
    slow.setAttribute('aria-label',words[17])
    tabs.replaceChildren()
    categories.forEach((key,i)=>{
      const button=document.createElement('button')
      button.type='button';button.dataset.tab=key;button.textContent=words[i+3]
      button.addEventListener('click',()=>selectTab(key))
      tabs.appendChild(button)
    })
    selectTab('pet')
    draw()
  }
  function leave(value){
    preview.hide()
    root.hidden=true
    close(value)
  }
  cancel.addEventListener('click',()=>{
    if(!standalone)return leave()
    draft=appearance()
    preview.rotate(0)
    draw()
  })
  apply.addEventListener('click',()=>{
    if(!standalone)return leave(draft)
    const code=lang?'zh':'en'
    document.documentElement.lang=code
    open({appearance:draft,waterColor},code)
  })
  actions.addEventListener('change',()=>preview.show(actions.value,true))
  player.addEventListener('click',()=>preview.toggle())
  clock.addEventListener('input',()=>preview.seek(clock.valueAsNumber/1000))
  slow.addEventListener('click',()=>{
    const half=slow.getAttribute('aria-pressed')==='false'
    slow.setAttribute('aria-pressed',String(half))
    preview.rate(half?.5:1)
  })
  find('#resetPreview').addEventListener('click',()=>preview.rotate(0))
  find('#turnPreview').addEventListener('click',()=>{
    actions.value='idle'
    preview.rotate('screen')
  })
  find('#facePreview').addEventListener('click',()=>preview.rotate('face'))
  find('#pawPreview').addEventListener('click',()=>preview.rotate('paws'))
  return {open,cancel:()=>leave()}
}
