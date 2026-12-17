'use strict'

// A rest belongs to a specific set. Editing a different row must not stop it.
const float=document.createElement('aside')
float.id='restFloat'
float.hidden=true
float.innerHTML=`<div id="restDial" role="timer" aria-label="组间休息，可拖动">
 <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="45"/><circle id="arc" cx="50" cy="50" r="45" pathLength="100"/></svg>
 <strong id="seconds"></strong><span id="restLabel">休息 · 秒</span></div>
 <div class="restButtons"><button aria-label="减少10秒">−10</button><button aria-label="增加10秒">+10</button></div>
 <button id="skipRest">跳过休息</button>`
document.body.append(float)
const remaining=w=>Math.max(0,(w.until||0)-(w.paused||Date.now()))
function onChecked(w,m,r){
 if(w.id)return
 if(!r.done){cancelSource(w,r);return}
 r.key ||= uid()
 w.restSource=r.key
 w.restSpan=m.rest*1000
 w.until=(w.paused||Date.now())+w.restSpan
}
function cancelSource(w,r){
 if(w.restSource&&r.key===w.restSource)w.until=0
}
function togglePause(w){
 if(w.paused){
  const lapse=Date.now()-w.paused
  w.pauseMs+=lapse
  if(w.until)w.until+=lapse
  w.paused=0
 }else w.paused=Date.now()
}
function adjustRest(delta){
 const w=db.draft
 if(!w||!remaining(w))return
 const next=Math.max(0,Math.min(3600000,remaining(w)+delta*1000))
 w.restSpan=Math.max(w.restSpan||0,next)
 w.until=next?(w.paused||Date.now())+next:0
 persist();tick()
}
$('skipRest').onclick=()=>adjustRest(-3600)
float.querySelectorAll('.restButtons button').forEach((b,i)=>b.onclick=()=>adjustRest(i?10:-10))
function positionFloat(x,y){
 const W=document.documentElement.clientWidth,H=window.innerHeight
 float.style.left=Math.max(4,Math.min(x,W-float.offsetWidth-4))+'px'
 float.style.top=Math.max(4,Math.min(y,H-float.offsetHeight-6))+'px'
}
let drag
const dial=$('restDial')
dial.onpointerdown=e=>{
 dial.setPointerCapture(e.pointerId)
 const r=float.getBoundingClientRect()
 drag=[e.clientX-r.x,e.clientY-r.y]
}
dial.onpointermove=e=>{if(drag)positionFloat(e.clientX-drag[0],e.clientY-drag[1])}
dial.onlostpointercapture=()=>drag=null
window.addEventListener('resize',()=>{if(!float.hidden)positionFloat(float.offsetLeft,float.offsetTop)})
function updateRest(){
 const w=db.draft
 const ms=w&&!w.id?remaining(w):0
 if(!ms){float.hidden=true;return}
 if(float.hidden){
  float.hidden=false
  positionFloat(float.style.left?float.offsetLeft:(innerWidth-float.offsetWidth)/2,float.style.top?float.offsetTop:5)
 }
 $('seconds').textContent=Math.ceil(ms/1000)
 $('restLabel').textContent=w.paused?'已暂停':'休息 · 秒'
 $('arc').style.strokeDashoffset=100-100*Math.min(1,ms/(w.restSpan||90000))
}
function tick(){
 if(db.draft&&$('clock'))$('clock').textContent=fmt(duration(db.draft))
 updateRest()
}
setInterval(tick,200)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick()})
function restSettings(m){
 let seconds=m.rest
 modal('组间休息',`<p>调整「${esc(m.name)}」之后各组的休息时间。设为 0 可关闭。</p>
 <div class="restConfig"><button id="shorter">−10 秒</button><b id="preset"></b><button id="longer">+10 秒</button></div>
 ${btn('保存',()=>{m.rest=seconds;persist();render()},'solid wide')}`)
 const set=n=>{$('preset').textContent=(seconds=Math.min(3600,Math.max(0,n)))+' 秒'}
 $('shorter').onclick=()=>set(seconds-10)
 $('longer').onclick=()=>set(seconds+10)
 set(seconds)
}

// Both direct numeric entry and tap controls use the same edit path.
function setInput(i,j,k,v){
 const m=db.draft.moves[i],name=k==='kg'?'重量':m.timed?'秒数':'次数'
 const label=esc(m.name)+'第'+(j+1)+'组'+name
 return `<div class="stepper"><input type="number" step="any" inputmode="${k==='n'?'numeric':'decimal'}" aria-label="${label}" data-set="${i},${j},${k}" value="${esc(v)}">
 <button data-step="-1" aria-label="减少${label}">−</button><button data-step="1" aria-label="增加${label}">＋</button></div>`
}
function setTarget(t){
 const [i,j,k]=t.dataset.set.split(','),m=db.draft.moves[i]
 return {i,j:+j,k,m,r:m.sets[j]}
}
function editSet(t){
 const {r,k}=setTarget(t)
 r[k]=t.value
 if(r.done)cancelSource(db.draft,r)
 r.done=false
 const row=t.closest('.set')
 row.classList.remove('checked');row.querySelector('.check').textContent='○'
 updateDraft();tick()
}
function copyTo(t,dir){
 const {m,i,j,k,r}=setTarget(t)
 const value=+t.value
 if(!t.value||!Number.isFinite(value)||(k==='kg'?value<0||value>=10000:!Number.isInteger(value)||value<1||value>86400)){
  toast('请先输入有效数值');return
 }
 let n=0
 m.sets.forEach((target,index)=>{
  if((index-j)*dir<=0||target.done||!!target.warm!==!!r.warm)return
  target[k]=t.value
  document.querySelector(`[data-set="${i},${index},${k}"]`).value=t.value;n++
 })
 updateDraft()
 toast(n?'已填入 '+n+' 组':'该方向没有同类未完成组')
}
function showCopies(t){
 const {k,m,j}=setTarget(t)
 const toolbar=document.createElement('div')
 toolbar.id='copyTools'
 const label=k==='kg'?'重量':m.timed?'秒数':'次数'
 toolbar.innerHTML=`<small>第 ${j+1} 组 · ${label}</small><button>↑ 向上填</button><button>↓ 向下填</button>`
 toolbar.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>copyTo(t,i?1:-1))
 $('copyTools')?.remove()
 t.closest('.set').after(toolbar)
}
document.addEventListener('focusin',e=>{if(e.target.dataset?.set)showCopies(e.target)})
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-step]')
 if(!b)return
 const t=b.parentNode.querySelector('input')
 const {k,m}=setTarget(t)
 const step=k==='kg'?2.5:m.timed?10:1
 t.value=Math.min(k==='kg'?9999.99:86400,Math.max(k==='kg'?0:1,Math.round(((+t.value||0)+step*Number(b.dataset.step))*100)/100))
 editSet(t);showCopies(t)
})

// Keep a single ordered selection when filtering or searching.
let selection=new Map(),pickerState=null
function resetPicker(){pickerState=null}
$('modal').addEventListener('cancel',e=>{
 if(pickerState?.back){e.preventDefault();pickerState.back()}
 else resetPicker()
})
$('modal').addEventListener('close',releaseMotion)
function catalogPage(){
 return `<div class="between"><h1>动作库</h1>${btn('＋ 自建动作',newExercise,'pale')}</div>${libraryUI()}`
}
function libraryUI(){
 return `<input id="search" placeholder="搜索动作或器械" value="${esc(search)}"><div class="tabs" id="parts">${['',...catalog.map(c=>c[0])].map(k=>btn(k||'全部',()=>{
 filter=k;fillLibrary();$('parts').querySelectorAll('button').forEach(b=>b.classList.toggle('sel',b.textContent===(k||'全部')))
 },filter===k?'sel':'')).join('')}</div><div id="matches"></div>
 <div id="pickFooter"><span id="pickCount"></span><button id="clearPick">清空</button><button id="acceptPick" class="solid"></button></div>`
}
function picker(fn,back,limit=Infinity,label='添加动作'){
 search=filter=''
 modal('选择动作',libraryUI())
 pickerState={fn,back,limit,label,items:new Map()}
 if(back)$('modal').querySelector('.x').onclick=e=>{e.stopPropagation();back()}
 fillLibrary()
}
function pickTraining(){
 picker(items=>{db.draft.moves.push(...items.map(makeMove));persist();render()})
}
function fillLibrary(){
 const state=pickerState,items=state?state.items:selection
 const refresh=()=>{
  $('pickCount').textContent='已选 '+items.size+' 项'
  $('acceptPick').textContent=state?.label||(db.draft?'添加到训练':'开始训练')
  $('acceptPick').disabled=!items.size
  $('matches').querySelectorAll('.selectMove').forEach(b=>{
   const n=Array.from(items.keys()).indexOf(b.dataset.code)
   b.setAttribute('aria-pressed',n>=0)
   b.querySelector('span').textContent=n>=0?n+1:'＋'
  })
 }
 $('search').oninput=e=>{search=e.target.value;fillLibrary()}
 const list=exercises().filter(x=>(!filter||filter===x.part)&&x.name.includes(search.trim()))
 $('matches').innerHTML=list.map((x,i)=>`<article class="moveCard">
 ${motionCard(x)}
 <button class="selectMove" data-code="${esc(x.code)}" data-index="${i}"><b>${esc(x.name)}</b><span></span></button>
 </article>`).join('')||empty('没有匹配的动作')
 $('matches').onclick=e=>{
  const b=e.target.closest('.selectMove')
  if(!b)return
  const x=list[+b.dataset.index]
  if(items.has(x.code))items.delete(x.code)
  else if(state&&items.size>=state.limit){$('pickCount').textContent='最多再选 '+state.limit+' 项';return}
  else items.set(x.code,x)
  refresh()
 }
 $('clearPick').onclick=()=>{items.clear();refresh()}
 $('acceptPick').onclick=()=>{
  if(!items.size)return
  const picked=Array.from(items.values()).map(x=>exItem(x.name))
  items.clear()
  if(state)state.fn(picked)
  else if(!db.draft)start({title:picked.length===1?picked[0].name:'自由训练',items:picked})
  else{db.draft.moves.push(...picked.map(makeMove));persist();go(0)}
 }
 refresh();releaseMotion()
}

function templateShelf(){
 const custom=rows('template').sort((a,b)=>b.changed-a.changed)
 function card(t){
  return `<article class="card template"><div class="between"><h3>${esc(t.title)}</h3><small>${t.items.length} 动作</small></div>
  <p>${t.items.map(a=>esc(a.name)).join(' · ')}</p>
  <div class="between">${btn(t.id?'编辑':'复制并编辑',()=>templateEditor(t),'pale')}
  ${t.id?btn('删除',()=>ask('删除模板？','已完成的训练和计划不会改变。',()=>{remove(t.id);render()}),'red'):''}
  ${btn('开始训练',()=>start(t),'solid')}</div></article>`
 }
 return `<div class="between"><h3>我的模板</h3>${btn('＋ 新建模板',()=>templateEditor(),'solid')}</div>
 <div class="grid">${custom.map(card).join('')}</div>
 ${btn('从最近一次训练创建模板',()=>templateFrom(historyRows()[0]),'wide pale')}
 <h3>内置模板</h3><div class="grid">${seed().sessions.map(card).join('')}</div>`
}
function validateTemplate(t){
 validate({format:'training-plan',version:1,title:t.title,weeks:1,sessions:[{week:1,day:1,title:t.title,items:t.items}]})
}
function templateFrom(w){
 if(!w?.moves.length)throw Error('请先添加动作或完成一次训练')
 const items=w.moves.map(m=>{
  const r=m.sets.find(s=>!s.warm)||m.sets[0]
  return {name:m.name,code:m.code,sets:Math.min(m.sets.length,30),restSeconds:m.rest,...(m.timed?{seconds:+r.n}:{reps:+r.n})}
 })
 templateEditor({title:w.title,items})
}
function templateEditor(t={title:'',items:[]}){
 const items=clone(t.items)
 let title=t.title
 function show(){
  modal(t.id?'编辑模板':'新建动作模板',field('模板名称','templateName',title,'text','maxlength="48" placeholder="例如：周末上肢"')+
   items.map((m,j)=>`<div class="templateEdit"><div class="between"><b>${j+1}. ${esc(m.name)}</b><div>
   ${j>0?btn('上移',()=>{items.splice(j,1);items.splice(j-1,0,m);show()}):''}
   ${btn('移除',()=>{items.splice(j,1);show()},'red')}</div></div>
   <div class="split">${field('组数','count'+j,m.sets,'number')}${field('seconds' in m?'秒 / 组':'次 / 组','amount'+j,m.seconds??m.reps,'number')}${field('休息秒数','break'+j,m.restSeconds,'number')}</div></div>`).join('')+
   (items.length<32?btn('＋ 多选动作',()=>picker(batch=>{items.push(...batch);show()},show,32-items.length,'加入模板'),'wide pale'):'')+
   `<small>可设置 1–30 组，休息 0–3600 秒。开练时参考该动作的上次重量。</small>`+
   btn('保存模板',()=>save(false),'solid wide')+
   (!db.draft?btn('保存并开始训练',()=>save(true),'pale wide'):''))
  $('templateName').oninput=e=>title=e.target.value
  items.forEach((m,j)=>{
   $('count'+j).oninput=e=>m.sets=+e.target.value
   const unit='seconds' in m?'seconds':'reps'
   $('amount'+j).oninput=e=>m[unit]=+e.target.value
   $('break'+j).oninput=e=>m.restSeconds=+e.target.value
  })
 }
 function save(train){
  if(!title.trim())throw Error('请输入模板名称')
  if(!items.length)throw Error('请先选择动作')
  if(t.id&&db.rows[t.id]?.Value?.changed!==t.changed)throw Error('模板已变更，请重新打开')
  const val={title:title.trim(),items,changed:Date.now()}
  validateTemplate(val)
  put('template',val,t.id)
  mode='动作模板'
  if(train)start(val)
  else {render();toast('已保存动作模板')}
 }
 show()
}
