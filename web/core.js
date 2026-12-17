'use strict'
const $=id=>document.getElementById(id)
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const clone=x=>JSON.parse(JSON.stringify(x))
const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),x=>x.toString(16).padStart(2,'0')).join('')
const date=(d=new Date())=>new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)
function shift(s,n){let d=new Date(s+'T12:00:00');d.setDate(d.getDate()+n);return date(d)}
const monday=s=>shift(s,-((new Date(s+'T12:00:00').getDay()+6)%7))
const week=' 一二三四五六日'
const when=(p,s)=>shift(p.start,7*(s.week-1)+s.day-1)
const catalog=[
 ['胸','杠铃卧推','哑铃卧推','上斜哑铃卧推','器械推胸','蝴蝶机夹胸','俯卧撑'],
 ['背','哑铃划船','杠铃划船','坐姿划船','高位下拉','引体向上','硬拉'],
 ['腿','高脚杯深蹲','杠铃深蹲','哑铃深蹲','腿举','腿屈伸','腿弯举','提踵'],
 ['肩','哑铃推肩','侧平举','面拉','杠铃推举','俯身飞鸟'],
 ['手臂','哑铃弯举','锤式弯举','绳索下压','窄距俯卧撑','杠铃弯举','哑铃臂屈伸'],
 ['臀','臀推','臀桥','罗马尼亚硬拉','保加利亚分腿蹲','弹力带侧走'],
 ['腹','卷腹','悬垂举腿','仰卧举腿','死虫式','平板支撑'],
 ['有氧','跑步','骑行','健走','跳绳']
]
const codes={'杠铃卧推':'barbell_bench_press','哑铃划船':'dumbbell_row','高脚杯深蹲':'goblet_squat'}
const builtin=catalog.flatMap(([part,...xs],i)=>xs.map((name,j)=>({name,part,code:codes[name]||'ex_'+i+'_'+j,timed:part==='有氧'||name==='平板支撑'})))
function exItem(name){
 let x=exercises().find(e=>e.name===name)
 return {name,code:x.code,sets:x.part==='有氧'?1:3,...(x.timed?{seconds:60}:{reps:10}),restSeconds:90}
}
function seed(){
 const session=(day,title,names)=>({week:1,day,title,items:names.map(exItem)})
 return {format:'training-plan',version:1,title:'三日分化',weeks:1,sessions:[
 session(1,'胸 · 三头 · 腹',['杠铃卧推','哑铃卧推','绳索下压','卷腹']),
 session(3,'背 · 二头 · 腹',['高位下拉','哑铃划船','哑铃弯举','悬垂举腿']),
 session(5,'腿 · 肩 · 臀',['高脚杯深蹲','腿举','哑铃推肩','臀桥'])]}
}
const allowedKeys=(o,str)=>o&&typeof o==='object'&&Object.keys(o).every(k=>str.split(' ').includes(k))
function validate(p){
 const ok=(n,max,min=1)=>Number.isInteger(n)&&n>=min&&n<=max
 const text=(t,n)=>typeof t==='string'&&t.trim()&&t.length<=n
 if(!allowedKeys(p,'format version title weeks sessions')||p.format!=='training-plan'||p.version!==1||!text(p.title,80)||!ok(p.weeks,52)||!Array.isArray(p.sessions)||!ok(p.sessions.length,364))throw Error('需要 v1 计划文件，请检查标题、周数和课程')
 const seen=new Set()
 for(const s of p.sessions){
  if(!allowedKeys(s,'week day title items')||!ok(s.week,p.weeks)||!ok(s.day,7)||!text(s.title,48)||!Array.isArray(s.items)||!ok(s.items.length,32))throw Error('请检查周次、星期、课程名称和动作数量')
  const day=s.week*7+s.day
  if(seen.has(day))throw Error('同一天已有安排，请调整日期')
  seen.add(day)
  for(const x of s.items){
   if(!allowedKeys(x,'code name sets reps seconds restSeconds')||!text(x.name,60)||!text(x.code,64)||!/^[a-z][a-z0-9_]*$/.test(x.code)||!ok(x.sets,30)||!ok(x.restSeconds,3600,0)||('reps' in x)===('seconds'in x)||!('reps'in x?ok(x.reps,999):ok(x.seconds,86400)))throw Error('请检查动作名称、编码、组次、秒数和休息时间')
  }
 }
 return p
}
let auth=JSON.parse(localStorage.getItem('tl.auth')||'null')
const profile=()=>auth?auth.url+'|'+auth.user:'offline'
function load(){return JSON.parse(localStorage.getItem('tl:'+profile())||'{"rows":{},"dirty":{},"draft":null}')}
let db=load(),syncing=false,conflicts=[],statusText='',auto
const rows=k=>Object.values(db.rows).filter(r=>!r.Deleted&&r.Kind===k).map(r=>({...r.Value,id:r.ID}))
const exercises=()=>[...builtin,...rows('exercise')]
function persist(){
 try{localStorage.setItem('tl:'+profile(),JSON.stringify(db))}
 catch(e){alert('本机存储空间不足。此次修改可能未保存，请先导出备份。');throw e}
}
function put(Kind,Value,ID=uid(),Deleted=false){
 const Rev=db.rows[ID]?.Rev||0
 db.rows[ID]={ID,Kind,Rev,Value,Deleted}
 db.dirty[ID]=uid();persist()
 clearTimeout(auto);if(auth)auto=setTimeout(()=>sync(),800)
 return ID
}
function remove(id){put(db.rows[id].Kind,null,id,true)}
async function call(route,body={},cfg=auth){
 if(!cfg)throw Error('请先在「我的」连接服务器')
 const res=await fetch(cfg.url+'/api/'+route,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json','Authorization':'Bearer '+(cfg.token||'')},body:JSON.stringify(body)})
 const result=await res.json()
 if(!res.ok&&res.status!==409)throw Error(result.error||'服务暂不可用')
 return result
}
async function sync(manual=false){
 if(syncing||!auth)return
 const cfg=auth,dirty={...db.dirty}
 syncing=true
 try{
 const result=await call('sync',{Changes:Object.keys(dirty).map(id=>db.rows[id])})
 if(cfg!==auth)return
 conflicts=result.conflicts||[]
 if(conflicts.length){statusText='需要处理 '+conflicts.length+' 项冲突';if(manual)resolveFirst();return}
 for(const [id,x] of Object.entries(result.records)){
  if(db.dirty[id]&&db.dirty[id]!==dirty[id]){
    if(dirty[id])db.rows[id].Rev=x.Rev
    continue
  }
  db.rows[id]=x;delete db.dirty[id]
 }
 if(Object.keys(dirty).length||JSON.stringify(db.rows)!==localStorageRows()){
  db.last=Date.now();persist()
 }else db.last=Date.now()
 statusText=''
 if(manual)toast('已同步')
 }catch(e){if(cfg===auth){statusText=e.message==='Failed to fetch'?'连接中断，已保存在本机':e.message;if(manual)toast(statusText)}}
 finally{syncing=false;if(cfg===auth&&!$('modal').open&&!db.draft&&tab!==1&&!document.querySelector('input:focus,textarea:focus'))render();if($('syncinfo'))$('syncinfo').textContent=syncInfo()}
}
function localStorageRows(){return JSON.stringify(load().rows)}
function syncInfo(){
 if(!auth)return '仅本机 · 可离线使用'
 return (statusText||(db.last?'上次同步 '+new Date(db.last).toLocaleTimeString('zh-CN'):'尚未同步'))+' · 待上传 '+Object.keys(db.dirty).length
}
function resolveFirst(){
 const x=conflicts[0],mine=db.rows[x.ID]
 const describe=r=>r.Deleted?'已删除':JSON.stringify(r.Value,null,2)
 modal('两台设备改了同一项',`<p>先核对差异，再选择保留的版本。</p><h4>本机</h4><pre>${esc(describe(mine))}</pre><h4>服务器</h4><pre>${esc(describe(x))}</pre>${btn('使用本机版本','local','solid')}${btn('使用服务器版本','remote')}`)
 $('local').onclick=()=>{mine.Rev=x.Rev;db.dirty[x.ID]=uid();finish()}
 $('remote').onclick=()=>{db.rows[x.ID]=x;delete db.dirty[x.ID];finish()}
 function finish(){persist();conflicts=[];closeModal();setTimeout(()=>sync(true),100)}
}
function allSets(w){return w.moves.flatMap(m=>m.sets.filter(s=>s.done).map(s=>({...s,part:m.part,name:m.name,timed:m.timed})))}
const workSets=w=>allSets(w).filter(s=>!s.warm&&!s.timed)
const volume=w=>Math.round(workSets(w).reduce((sum,s)=>sum+Number(s.kg)*Number(s.n),0)*100)/100
const historyRows=()=>rows('workout').sort((a,b)=>b.date.localeCompare(a.date)||b.start-a.start)
const duration=w=>w.duration??Math.max(0,Math.floor(((w.paused||Date.now())-w.start-w.pauseMs)/1000))
const fmt=s=>[Math.floor(s/3600),Math.floor(s/60)%60,Math.floor(s%60)].map(x=>String(x).padStart(2,'0')).join(':')
const fmtNum=n=>n.toLocaleString('zh-CN',{maximumFractionDigits:2})
function download(name,obj){
 const raw=JSON.stringify(obj,null,2)
 if(window.TrainingAndroid){TrainingAndroid.saveJson(raw);return}
 const a=document.createElement('a');a.download=name+'.json';a.href=URL.createObjectURL(new Blob([raw],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
