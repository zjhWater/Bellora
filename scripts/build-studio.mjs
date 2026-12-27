// 只打包试演所需的模块和本地模型缩略图，双击 HTML 即可离线预览。
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, posix } from 'node:path'
import { fileURLToPath } from 'node:url'

const root=fileURLToPath(new URL('../',import.meta.url))
const dist=join(root,'dist')
const text=name=>readFileSync(join(dist,name),'utf8')
const uri=(type,data)=>'data:'+type+';base64,'+Buffer.from(data).toString('base64')
const imports={},images={}
function pack(name){
  const key='studio/'+name
  if(!imports[key]){
    const source=text(name).replace(/from\s*'([.][.\w/-]*\.js)'/g,(_,ref)=>{
      const file=posix.join(posix.dirname(name),ref)
      return "from '"+pack(file)+"'"
    })
    imports[key]=uri('text/javascript',source)
  }
  return key
}
const entry=pack('xiaoman/showroom.js')
for(const file of readdirSync(join(dist,'portraits'))){
  if(file.endsWith('.webp'))images[file]=uri('image/webp',readFileSync(join(dist,'portraits',file)))
}
const html=`<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Reminder4Health · 伙伴与工位</title>
<style>${text('theme.css')}\n${text('showroom.css')}</style>
<script type="importmap">${JSON.stringify({imports})}</script>
<body>
<main id="showroom" class="standalone"></main>
<script type="module">
import {createShowroom} from '${entry}'
const studio=createShowroom(document.querySelector('#showroom'),null,${JSON.stringify(images)})
studio.open({appearance:{pet:'rabbit',chair:'garden',table:'garden',computer:'garden'}},'zh')
</script>
<!--
${readFileSync(join(root,'LICENSE'),'utf8')}
${text('vendor/THREE-LICENSE.txt')}
-->
</body></html>`
const output=join(root,'src-tauri','target','release','Reminder4Health-Studio.html')
mkdirSync(dirname(output),{recursive:true})
writeFileSync(output,html)
console.log(output)
