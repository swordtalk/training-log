'use strict'
let tab=0,month=date().slice(0,7),selected=date(),filter='',search='',planID='',mode='计划',notice
let actions=[]
const iconPaths=[
'M3 8v8M6 5v14M18 5v14M21 8v8M6 12h12',
'M5 3h14v18H5zM9 7h6M9 12h6M9 17h3',
'M3 6h18v15H3zM7 3v6M17 3v6M3 11h18M8 15h2M14 15h2',
'M4 20V10h3v10zM11 20V4h3v16zM18 20V8h3v12z',
'M4 21a8 7 0 0 1 16 0M12 3a4 4 0 1 0 .01 0']
const icon=i=>`<svg viewBox="0 0 24 24" width="23" height="23" stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="${iconPaths[i]}"/></svg>`
function btn(t,fn,c=''){
 const a=typeof fn==='string'?`id="${fn}"`:`data-a="${actions.push(fn)-1}"`
 return `<button ${a} class="${c}">${t}</button>`
}
const field=(label,id,v='',type='text',attr='')=>`<label>${label}<input id="${id}" type="${type}" value="${esc(v)}" ${attr}></label>`
function toast(msg){$('toast').textContent=msg;clearTimeout(notice);notice=setTimeout(()=>$('toast').textContent='',3500)}
function closeModal(){if($('modal').open)$('modal').close();$('modal').innerHTML=''}
function modal(title,html){$('modal').innerHTML=`<div class="between"><h2>${esc(title)}</h2>${btn('×',closeModal,'x')}</div>`+html;if(!$('modal').open)$('modal').showModal();$('modal').scrollTop=0}
function ask(title,tip,ok,label='确认'){modal(title,`<p>${esc(tip)}</p>${btn(label,()=>{closeModal();return ok()},'solid wide')}`)}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-a]');if(!b||b.disabled)return
 const task=actions[+b.dataset.a];if(!task)return
 b.disabled=true;Promise.resolve().then(task).catch(e=>{toast(e.message);if($('modal').open){$('modal').querySelector('.error')?.remove();const p=document.createElement('p');p.className='error';p.textContent=e.message;$('modal').append(p);p.scrollIntoView()}}).finally(()=>b.disabled=false)
})
function go(i){tab=i;render();scrollTo(0,0)}
function render(){
 closeModal();actions=[]
 const titles=['训练','动作','日历','统计','我的']
 $('top').innerHTML=`<div class="brand"><i>${icon(0)}</i>训练簿</div>${btn(`<span class="dot"></span>${esc(conflicts.length?'同步冲突':auth?Object.keys(db.dirty).length?'待同步':'同步设置':'本机模式')}`,()=>go(4),'status')}`
 $('nav').innerHTML=titles.map((x,i)=>btn(icon(i)+x,()=>go(i),i===tab?'on':'')).join('')
 $('app').innerHTML=[home,catalogPage,calendar,stats,profilePage][tab]()
 if(tab===1)fillLibrary()
 tick()
}
function current(){
 const ps=rows('plan')
 return ps.find(p=>p.id===planID)||ps.sort((a,b)=>b.changed-a.changed)[0]||{plan:seed(),start:monday(date())}
}
const sessionLine=s=>`<div><b>${esc(s.title)}</b><small>第 ${s.week} 周 · 周${week[s.day]}　${s.items.length} 个动作</small></div>`
function home(){
 if(db.draft)return training()
 let p=current(),list=rows('plan'),d=date(),s=p.plan.sessions.find(x=>when(p,x)===d)
 const recent=historyRows()[0]
 return `<div class="between"><h1>训练</h1><small>${d.replaceAll('-',' / ')}</small></div>
 <div class="dash"><div class="hero"><div class="eyebrow">${s?'今日安排':'自由训练'}</div><h2>${s?esc(s.title):'今天练什么？'}</h2>
 <p>${s?s.items.map(x=>esc(x.name)).join(' · '):recent?'上次训练　'+esc(recent.title)+' · '+recent.date:'从空训练开始，或挑一堂计划课。'}</p>
 ${btn(s?'开始今日训练　→':'＋ 新建空训练',()=>start(s),'light')}
 </div><div class="shortcuts">${btn('✦　AI 编排',()=>ai(p),'accent')}${btn('＋　新建计划',()=>editPlan({plan:{...seed(),title:'新计划',sessions:[]},start:monday(date())}))}${btn('↓　导入计划',importPlan)}${btn('▤　计划广场',library)}</div></div>
 <div class="tabs">${['计划','动作模板','我的计划'].map(x=>btn(x,()=>{mode=x;render()},mode===x?'sel':'')).join('')}</div>
 ${mode==='我的计划'?list.map(x=>btn(`<b>${esc(x.plan.title)}</b><small>${esc(x.start)} · ${x.plan.weeks} 周</small>`,()=>{planID=x.id;mode='计划';render()},'card row')).join('')||empty('保存或导入计划后，可在这里切换。'):
 mode==='动作模板'?seed().sessions.map(c=>courseCard(c)).join('')+btn('从最近一次训练创建模板',fromRecent,'card row'):
 `<div class="card"><div class="between"><div><h2>${esc(p.plan.title)}</h2><small>${p.id?'我的计划':'内置示例'} · ${esc(p.start)} 起 · ${p.plan.weeks} 周</small></div>${btn('编辑计划',()=>editPlan(p),'pale')}</div>
 <div class="tools">${btn('导出',()=>download('plan',p.plan))}${btn('发布',()=>publish(p))}${btn('AI 修改',()=>ai(p))}${p.prev?btn('撤销修改',()=>preview(p.prev,p,'恢复上一版本')):''}${p.id?btn('删除',()=>ask('删除计划','历史训练不会删除。',()=>{remove(p.id);planID='';render()}),'red'):''}</div></div>
 <div class="grid">${p.plan.sessions.map(c=>courseCard(c,p)).join('')}</div>`}
 ${rows('proposal').map(x=>btn('查看 Agent 草稿 · '+esc(x.plan.title),()=>preview(x.plan,null,'Agent 草稿',x.id),'card row')).join('')}
 ${s?btn('＋ 新建空训练',()=>start(),'pale wide'):''}`
}
function courseCard(s,p){return btn(`${sessionLine(s)}<span>${p?when(p,s).slice(5):''}　›</span>`,()=>modal(s.title,details(s)+btn('开始训练',()=>start(s),'solid wide')),'card row')}
function details(s){return s.items.map(x=>`<div class="line"><b>${esc(x.name)}</b><span>${x.sets} × ${x.seconds?x.seconds+' 秒':x.reps+' 次'}</span></div>`).join('')}
const empty=t=>`<p class="empty">${esc(t)}</p>`
function makeMove(x){
 let last=historyRows().flatMap(w=>w.moves).find(m=>m.name===x.name)
 const old=last?.sets.filter(s=>s.done&&!s.warm)||[]
 return {name:x.name,code:x.code,part:exercises().find(e=>e.name===x.name)?.part||'其他',timed:!!x.seconds,rest:x.restSeconds,
 sets:Array.from({length:x.sets},(_,i)=>({n:x.seconds||x.reps,kg:old[i]?.kg??'',done:false,prev:old[i]?(x.seconds?old[i].n+' 秒':(old[i].kg||0)+'×'+old[i].n):'—'}))}
}
function start(s,day=date()){
 if(db.draft){toast('请先完成当前训练');go(0);return}
 db.draft={title:s?.title||'自由训练',date:day,start:Date.now(),pauseMs:0,moves:s?s.items.map(makeMove):[]}
 persist();go(0);if(!s)picker(x=>{db.draft.moves.push(makeMove(exItem(x.name)));persist();render()})
}
function updateDraft(){persist();const sum=$('vol');if(sum)sum.textContent=workSets(db.draft).length+' 组 · '+fmtNum(volume(db.draft))+' kg'}
function tick(){
 let w=db.draft;if(!w||!$('clock'))return
 $('clock').textContent=fmt(duration(w))
 const rest=Math.ceil((w.until-Date.now())/1000)
 $('rest').hidden=!(rest>0);$('seconds').textContent=rest>0?rest:''
}
setInterval(tick,500)
function training(){
 let w=db.draft
 return `<div class="between"><h1>${w.id?'修订记录':'训练中'}</h1>${btn('放弃',()=>ask('放弃本次修改？','未保存的本次内容将丢弃。',()=>{db.draft=null;persist();render()}),'red')}</div>
 <div class="card"><div class="between"><div><h2 id="clock"></h2><small id="vol">${workSets(w).length} 组 · ${fmtNum(volume(w))} kg</small></div>
 ${w.id?'':btn(w.paused?'继续':'暂停',()=>{if(w.paused){w.pauseMs+=Date.now()-w.paused;w.paused=0}else w.paused=Date.now();persist();render()},'pale')}</div>
 <div class="split">${field('训练名称','wtitle',w.title)}${field('日期','wdate',w.date,'date')}</div></div>
 <div id="rest" hidden>组间休息　<b id="seconds"></b> 秒　${btn('跳过',()=>{w.until=0;persist();tick()})}</div>
 <div class="grid">${w.moves.map((m,i)=>`<div class="card"><div class="between"><h3>${esc(m.name)}</h3>${btn('移除',()=>ask('移除动作？',m.name,()=>{w.moves.splice(i,1);persist();render()}),'red')}</div>
 <div class="set muted"><span>组</span><span>上次</span><span>${m.timed?'计时':'总 kg'}</span><span>${m.timed?'秒':'次数'}</span><span>完成</span></div>
 ${m.sets.map((r,j)=>`<div class="set ${r.done?'checked':''}">${btn(r.warm?'热':j+1,()=>{r.warm=!r.warm;persist();render()})}<span>${esc(r.prev)}</span>
 ${m.timed?'—':setInput(i,j,'kg',r.kg)}${setInput(i,j,'n',r.n)}
 ${btn(r.done?'✓':'○',()=>{
 if(!(Number.isInteger(+r.n)&&+r.n>0&&+r.n<=86400&&+r.kg>=0&&+r.kg<10000))throw Error('请检查次数和重量')
 r.done=!r.done;w.until=r.done&&!w.id?Date.now()+m.rest*1000:0;persist();render()
 },'check')}</div>`).join('')}
 <div class="tools">${btn('＋ 添加组',()=>{m.sets.push({...m.sets.at(-1),done:false,prev:'—'});persist();render()})}
 ${m.sets.length>1?btn('减一组',()=>{if(!m.sets.at(-1).done||confirm('移除最后一组？')){m.sets.pop();persist();render()}}):''}
 ${btn('休息 '+Number(m.rest)+'s',()=>{const n=prompt('组间休息秒数',m.rest);if(n!==null&&Number.isInteger(+n)&&+n>=0&&+n<=3600){m.rest=+n;persist();render()}})}</div></div>`).join('')}</div>
 <p class="hint">点组号标记热身。自重动作重量留空。修改数字后请重新勾选。</p>
 <div class="bottom">${btn('＋ 添加动作',()=>picker(x=>{w.moves.push(makeMove(exItem(x.name)));persist();render()}),'pale')}${btn('结束并保存',complete,'solid')}</div>`
}
function setInput(i,j,k,v){return `<input type="number" inputmode="${k==='n'?'numeric':'decimal'}" aria-label="第${j+1}组${k==='n'?'次数或秒数':'重量'}" data-set="${i},${j},${k}" value="${esc(v)}">`}
document.addEventListener('input',e=>{
 let t=e.target,w=db.draft;if(!w)return
 if(t.dataset.set){const [i,j,k]=t.dataset.set.split(','),r=w.moves[i].sets[j];r[k]=t.value;r.done=false;t.parentNode.classList.remove('checked');t.parentNode.querySelector('.check').textContent='○';w.until=0}
 else if(t.id==='wtitle')w.title=t.value
 else if(t.id==='wdate')w.date=t.value
 else return
 updateDraft()
})
function complete(){
 let w=db.draft
 if(!allSets(w).length||!w.title.trim()||!w.date)throw Error('请填写名称和日期，并勾选已完成的组')
 const seconds=duration(w)
 modal('训练小结',`<h1>${fmtNum(volume(w))} kg</h1><p>${workSets(w).length} 个力量工作组。未勾选的组不会保存。</p>${field('训练时长（分钟，可校正）','minutes',Math.round(seconds/6)/10,'number')}${btn('确认保存',()=>{
 let min=Number($('minutes').value);if(!(min>=0&&min<=1440))throw Error('时长需在 0–1440 分钟之间')
 if(w.id&&db.rows[w.id]?.Rev!==w.base)throw Error('原记录在其他设备上有变动，请核对后重新编辑')
 w.moves=w.moves.map(m=>({...m,sets:m.sets.filter(r=>r.done)})).filter(m=>m.sets.length)
 w.duration=Math.round(min*60);selected=w.date;month=selected.slice(0,7);db.draft=null
 const {id,base,...record}=w;put('workout',record,id);go(2);toast('已保存到日历')
 },'solid wide')}`)
}

function catalogPage(){return `<div class="between"><h1>动作库</h1>${btn('＋ 自建动作',newExercise,'pale')}</div>${libraryUI()}`}
function libraryUI(){return `<input id="search" placeholder="搜索动作或器械" value="${esc(search)}"><div class="tabs">${['',...catalog.map(c=>c[0])].map(k=>btn(k||'全部',()=>{filter=k;fillLibrary();document.querySelectorAll('.tabs button').forEach(b=>b.classList.toggle('sel',b.textContent===(k||'全部')))},filter===k?'sel':'')).join('')}</div><div class="grid" id="matches"></div>`}
let choose
function fillLibrary(){
 $('search').oninput=e=>{search=e.target.value;fillLibrary()}
 $('matches').innerHTML=exercises().filter(x=>(!filter||filter===x.part)&&x.name.includes(search.trim())).map(x=>btn(`<i>${esc(x.part)}</i><b>${esc(x.name)}</b><span>＋</span>`,()=>$('modal').open?choose(x):ask(x.name,db.draft?'加入当前训练':'用这个动作开始训练',()=>{if(!db.draft)start({title:x.name,items:[exItem(x.name)]});else{db.draft.moves.push(makeMove(exItem(x.name)));persist();go(0)}}),'card exercise')).join('')||empty('没有匹配的动作')
}
function picker(fn){choose=fn;search=filter='';modal('选择动作',libraryUI());fillLibrary()}
function newExercise(){
 modal('自建动作',field('动作名','name')+`<select id="part">${catalog.map(c=>'<option>'+c[0]+'</option>').join('')}</select>`+btn('添加',()=>{
 const name=$('name').value.trim(),part=$('part').value
 if(!name||name.length>60||exercises().some(e=>e.name===name))throw Error('名称为空、过长或已存在')
 put('exercise',{name,part,code:'custom_'+uid(),timed:part==='有氧'});filter=search='';render()
 },'solid wide'))
}
function calendar(){
 const first=month+'-01',startDay=monday(first),ws=historyRows(),p=current()
 function jump(n){const d=new Date(first+'T12:00:00');d.setMonth(d.getMonth()+n);selected=date(d);month=selected.slice(0,7);render()}
 return `<div class="between"><h1>${month.replace('-',' 年 ')} 月</h1><div>${btn('‹',()=>jump(-1),'pale')}${btn('今天',()=>{selected=date();month=selected.slice(0,7);render()})}${btn('›',()=>jump(1),'pale')}</div></div>
 <div class="card calendar">${[...'一二三四五六日'].map(t=>'<small>'+t+'</small>').join('')}${Array.from({length:42},(_,i)=>{
 const d=shift(startDay,i),day=ws.filter(w=>w.date===d),c=p.id&&p.plan.sessions.find(s=>when(p,s)===d)
 return btn(`${Number(d.slice(-2))}<small>${day.length?day.length+' 练':c?'计划':''}</small>`,()=>{selected=d;render()},'day '+(selected===d?'selected':day.length?'trained':!d.startsWith(month)?'fade':''))
 }).join('')}</div>
 <div class="between"><h3>${selected}</h3>${btn('＋ 补录训练',()=>start(null,selected),'pale')}</div>
 ${p.id?p.plan.sessions.filter(s=>when(p,s)===selected).map(s=>courseCard(s,p)).join(''):''}
 ${ws.filter(w=>w.date===selected).map(w=>btn(`<div><b>${esc(w.title)}</b><small>${fmt(duration(w))} · ${workSets(w).length} 组</small></div><b>${fmtNum(volume(w))} kg　›</b>`,()=>showWorkout(w),'card row')).join('')||empty('这一天还没有完成的训练。')}`
}
function showWorkout(w){
 modal(w.title,`<p>${esc(w.date)} · ${fmt(duration(w))} · ${fmtNum(volume(w))} kg</p>${w.moves.map(m=>`<div class="line"><b>${esc(m.name)}</b><span>${m.sets.map(r=>(r.warm?'热身 ':'')+(m.timed?+r.n+' 秒':(+r.kg||0)+' kg × '+Number(r.n))).join('<br>')}</span></div>`).join('')}
 <div class="tools">${btn('编辑',()=>{if(db.draft)throw Error('请先结束当前训练');db.draft={...clone(w),base:db.rows[w.id].Rev};persist();go(0)},'solid')}${btn('删除',()=>ask('删除训练？','删除将同步至其他设备。',()=>{remove(w.id);render()}),'red')}</div>`)
}
function stats(){
 const ws=historyRows(),recent=ws.filter(w=>w.date>=monday(date())&&w.date<=date()),sets=ws.flatMap(workSets),bs=rows('body').sort((a,b)=>b.date.localeCompare(a.date)),best={}
 for(const s of sets)best[s.name]=Math.max(best[s.name]||0,+s.kg)
 const ring=(n,t,l,c)=>`<div><div class="ring" style="--fill:${Math.min(100,100*n/t)}%;--tone:${c}"><b>${n}</b></div><small>${l} / ${t}</small></div>`
 return `<h1>训练统计</h1><div class="grid"><div class="card"><h3>本周目标</h3><div class="rings">
 ${ring(recent.length,5,'运动','#db644e')}${ring(Math.floor(recent.reduce((a,w)=>a+duration(w),0)/60),150,'分钟','#dda63c')}${ring(recent.filter(w=>workSets(w).length).length,3,'力量','#3865cc')}</div></div>
 <div class="card"><h3>训练容量</h3><h1>${fmtNum(Math.round(ws.reduce((a,w)=>a+volume(w),0)*100)/100)} <small>kg</small></h1><small>共 ${ws.length} 次训练 · ${sets.length} 个工作组</small>
 <div class="bars">${ws.slice(0,12).reverse().map(w=>`<span title="${esc(w.date)} · ${volume(w)}kg" style="height:${Math.max(3,100*volume(w)/Math.max(1,...ws.slice(0,12).map(volume)))}%"></span>`).join('')}</div></div>
 <div class="card"><h3>近 10 次力量训练 · 部位</h3>${catalog.slice(0,7).map(([part])=>{
 let n=ws.filter(w=>workSets(w).length).slice(0,10).filter(w=>workSets(w).some(s=>s.part===part)).length
 return `<div class="part">${part}<progress max="10" value="${n}"></progress>${n}</div>`}).join('')}</div>
 <div class="card"><h3>动作最佳重量</h3>${Object.entries(best).map(([name,v])=>`<div class="line">${esc(name)} <b>${v} kg</b></div>`).join('')||empty('完成训练后在这里查看。')}</div>
 <div class="card"><div class="between"><h3>体重与体脂</h3>${btn('＋ 记录',body,'pale')}</div>
 ${bs.map(b=>`<div class="line">${esc(b.date)} <b>${+b.kg} kg　${b.fat?+b.fat+'%':''}</b>${btn('×',()=>ask('删除测量？',b.date,()=>{remove(b.id);render()}))}</div>`).join('')}</div></div>`
}
function body(){modal('身体记录',field('日期','bd',date(),'date')+field('体重 kg','kg','','number')+field('体脂 %（选填）','fat','','number')+btn('保存',()=>{
 let kg=+$('kg').value,fat=+$('fat').value;if(!(kg>0&&kg<1000&&fat>=0&&fat<=100&&$('bd').value))throw Error('请检查数值')
 put('body',{kg,fat,date:$('bd').value});render()
},'solid wide'))}
function editPlan(p){
 const x=clone(p.plan)
 function draw(){
 modal('编排课程',field('计划名称','pt',x.title)+field('开始周（自动对齐周一）','ps',p.start,'date')+field('总周数','pw',x.weeks,'number')+
 x.sessions.map((s,i)=>`<div class="line"><span>第 ${s.week} 周 · 周${week[s.day]}　${esc(s.title)}</span>${btn('编辑',()=>course(s,i))}${btn('移除',()=>{x.sessions.splice(i,1);draw()},'red')}</div>`).join('')+
 btn('＋ 加一堂课',()=>course({week:1,day:1,title:'新课程',items:[]},x.sessions.length),'pale wide')+
 btn('预览并保存',()=>preview(x,p,'保存计划'),'solid wide'))
 $('pt').oninput=e=>x.title=e.target.value;$('ps').onchange=e=>{if(e.target.value)p.start=monday(e.target.value)};$('pw').oninput=e=>x.weeks=+e.target.value
 }
 function course(original,i){
 const s=clone(original)
 function show(){
 modal('编辑课程',field('课程名称','ct',s.title)+`<div class="split">${field('第几周','cw',s.week,'number')}${field('星期几（1–7）','cd',s.day,'number')}</div>`+
 s.items.map((m,j)=>`<div class="line"><b>${esc(m.name)}</b>${btn('上移',()=>{if(j){s.items.splice(j,1);s.items.splice(j-1,0,m);show()}})}${btn('移除',()=>{s.items.splice(j,1);show()},'red')}</div><div class="split">${field('组','s'+j,m.sets,'number')}${field(m.seconds?'秒':'次','r'+j,m.seconds||m.reps,'number')}${field('休息秒数','t'+j,m.restSeconds,'number')}</div>`).join('')+
 btn('＋ 选择动作',()=>picker(a=>{s.items.push(exItem(a.name));show()}),'pale wide')+btn('应用到草稿',()=>{validate({...x,sessions:[s]});x.sessions[i]=s;draw()},'solid wide')+btn('返回计划',draw,'wide'))
 $('ct').oninput=e=>s.title=e.target.value;$('cw').oninput=e=>s.week=+e.target.value;$('cd').oninput=e=>s.day=+e.target.value
 s.items.forEach((m,j)=>{const key=m.seconds?'seconds':'reps';$('s'+j).oninput=e=>m.sets=+e.target.value;$('r'+j).oninput=e=>m[key]=+e.target.value;$('t'+j).oninput=e=>m.restSeconds=+e.target.value})
 }show()
 }draw()
}
function fromRecent(){
 const w=historyRows()[0];if(!w)throw Error('请先完成一次训练')
 const items=w.moves.map(m=>({name:m.name,code:m.code,sets:m.sets.length,restSeconds:m.rest,...(m.timed?{seconds:+m.sets[0].n}:{reps:+m.sets[0].n})}))
 preview({...seed(),title:w.title,sessions:[{title:w.title,week:1,day:1,items}]},null,'单课模板 · 使用每项首组目标')
}
function planHTML(p){return p.sessions.map(s=>`<h3>第 ${s.week} 周 · 周${week[s.day]}　${esc(s.title)}</h3>${details(s)}`).join('')}
function preview(x,p,title,proposal){
 validate(x)
 const old=p?.id?db.rows[p.id]:null
 const prior=p?.plan
 const changed=x.sessions.filter(s=>!prior?.sessions.some(o=>JSON.stringify(o)===JSON.stringify(s))).length
 const match=rows('plan').some(v=>v.id!==p?.id&&JSON.stringify(v.plan)===JSON.stringify(x))
 modal(title,`<p>${esc(x.title)} · ${x.weeks} 周 · ${x.sessions.length} 堂课，新增或变动 ${changed} 堂。${match?'已有相同计划，将另存副本。':''}</p>
 ${prior?'<details><summary>对照原计划</summary>'+planHTML(prior)+'</details>':''}
 ${planHTML(x)}${field('生效周（按周一对齐）','start',p?.start||monday(date()),'date')}
 ${btn(p?.id?'确认修改':'保存为我的计划',()=>{
 if(!$('start').value)throw Error('请选择开始日期')
 if(p?.id&&(p.changed!==db.rows[p.id]?.Value?.changed||old?.Rev!==db.rows[p.id]?.Rev))throw Error('计划已更新，请重新查看')
 const start=monday($('start').value)
 planID=put('plan',{plan:x,start,changed:Date.now(),prev:p?.id?prior:null},p?.id)
 if(proposal)remove(proposal)
 mode='计划';go(0);toast('计划已保存')
 },'solid wide')}`)
}
function importPlan(){
 modal('导入计划',`<p>选择 v1 计划文件，或粘贴 JSON。普通文字可交给 AI 编排。</p><input id="file" type="file" accept=".json,application/json"><textarea id="raw" placeholder="粘贴计划 JSON"></textarea>`+btn('校验并预览',()=>{let x;try{x=JSON.parse($('raw').value)}catch{throw Error('无法读取 JSON，请检查格式')}preview(x,null,'导入预览')},'solid wide')+btn('用 AI 解析文字',()=>ai(current(),$('raw').value),'pale wide'))
 $('file').onchange=async e=>{const f=e.target.files[0];if(!f)return;if(f.size>1048576){toast('文件不能超过 1 MB');return}$('raw').value=await f.text()}
}
function ai(p,text=''){
 modal('AI 编排',`<p>以「${esc(p.plan.title)}」为基础。先预览，再应用。</p><textarea id="prompt" placeholder="例如，排四周，把第二周周三移到周四">${esc(text)}</textarea>
 <small>本地快捷指令支持“排四周”“第二周周三移到周四”“杠铃卧推改成4组8次”。</small>`+
 btn('本地解析',()=>{
 const t=$('prompt').value.replace(/周日/g,'周7').replace(/[一二三四五六七八九]/g,k=>'一二三四五六七八九'.indexOf(k)+1)
 const x=clone(p.plan);let done=false
 const n=t.match(/排(?:成)?(\d+)周/)
 if(n&&+n[1]>=x.weeks&&+n[1]<=52){let base=x.sessions.filter(s=>s.week===1);for(let w=x.weeks+1;w<=+n[1];w++)x.sessions.push(...clone(base).map(s=>({...s,week:w})));x.weeks=+n[1];done=true}
 const m=t.match(/第(\d+)周周(\d).*?(?:到|至)周(\d)/)
 if(m){const s=x.sessions.find(s=>s.week===+m[1]&&s.day===+m[2]);if(!s)throw Error('没有找到这一天的课程');s.day=+m[3];done=true}
 const k=$('prompt').value.match(/(\d+)\s*组\s*(\d+)\s*次/)
 if(k)for(const s of x.sessions)for(const a of s.items)if(a.reps&&$('prompt').value.includes(a.name)){a.sets=+k[1];a.reps=+k[2];done=true}
 if(!done)throw Error('未识别快捷指令。可以使用下方模型编排。')
 preview(x,p,'本地解析 · 请核对变更范围')
 },'pale wide')+`<p>使用模型会将指令与当前计划发给服务器配置的模型，不附带训练日志。生成期间请稍候。</p>`+
 btn('发送给模型并生成草稿',async()=>{const Prompt=$('prompt').value.trim();if(!Prompt)throw Error('请填写要求');let input=$('prompt');let x=await call('ai',{Prompt,Plan:p.plan});if($('prompt')===input)preview(x,p,'AI 草稿 · 请核对')},'solid wide'))
}
function publish(p){
 if(!auth)throw Error('请先在「我的」登录，再发布到站内')
 modal('发布到本服务器',`<p>所有站内账号均可查看和复制。只发布以下计划快照，不包含实际成绩。请确认有权分享，标题及动作中没有个人信息。</p><h2>${esc(p.plan.title)}</h2>${planHTML(p.plan)}`+btn('确认发布到站内',async()=>{await call('publish',{Plan:p.plan});closeModal();toast('已发布')},'solid wide'))
}
async function library(){
 const list=await call('library')
 modal('站内计划广场',list.map(x=>`<div class="card"><h3>${esc(x.plan.title)}</h3><p>${x.plan.weeks} 周 · ${x.plan.sessions.length} 堂课</p>${btn('预览与复制',()=>preview(x.plan,null,'复制到我的计划'),'solid')}${x.mine?btn('撤回',()=>ask('撤回发布？','已被复制的副本将保留。',async()=>{await call('withdraw',{ID:x.id});await library()}),'red'):''}</div>`).join('')||empty('还没有发布的计划。'))
}

function profilePage(){
 return `<h1>我的</h1><div class="grid"><div class="card"><h2>${auth?esc(auth.user):'本机训练簿'}</h2><p id="syncinfo">${esc(syncInfo())}</p>
 ${auth?`<small>${esc(auth.url)}</small><div class="tools">${btn(conflicts.length?'核对冲突':'立即同步',()=>sync(true),'solid')}${btn('退出账号',logout)}</div>`:btn('连接自建服务器',login,'solid wide')}
 </div><div class="card"><h3>数据管理</h3><p>备份包含当前资料库的训练与身体记录，请妥善保存。</p>
 ${btn('导出本机备份',()=>download('training-backup',{type:'tl-backup-1',records:Object.values(db.rows).filter(r=>!r.Deleted)}),'pale wide')}
 ${btn('导入备份（仅补充缺少的记录）',restore,'wide')}</div>
 <div class="card"><h3>计划工具</h3>${btn('AI 编排',()=>ai(current()),'wide pale')}${btn('导入计划',importPlan,'wide')}
 ${auth?btn('外部 Agent 授权',agentKey,'wide'):''}</div>
 <div class="card"><h3>关于训练簿</h3><p>v0.1.0 α　·　个人自托管</p><small>本机可离线使用。联网后自动尝试同步，训练草稿只保留在开练设备。卸载应用或清除浏览数据前请备份。</small></div></div>`
}
function login(){
 const native=location.hostname==='appassets.androidplatform.net'
 modal('连接服务器',(native?field('服务地址（HTTPS）','url','https://'):'')+field('账号','user')+field('密码','pass','','password')+
 `<label class="opt"><input type="checkbox" id="merge">将本机已保存记录合并到此账号</label><p>不勾选时，本机数据独立保留，退出账号后可见。训练草稿不跨账号转移。</p>`+
 btn('登录',async()=>{
 let url=native?$('url').value.trim().replace(/\/+$/,''):location.origin
 if(native&&(!url.startsWith('https://')||new URL(url).origin!==url))throw Error('请填写 HTTPS 站点地址，不含路径')
 let user=$('user').value.trim(),merge=$('merge').checked
 let r=await call('login',{User:user,Password:$('pass').value},{url})
 const local=db;auth={url,user,token:r.token};localStorage.setItem('tl.auth',JSON.stringify(auth));db=load()
 if(merge)for(const row of Object.values(local.rows))if(!row.Deleted&&!db.rows[row.ID])put(row.Kind,row.Value,row.ID)
 statusText='';planID='';render();await sync(true)
 },'solid wide'))
}
function logout(){ask('退出登录','该账号的本机记录和待同步数据将保留至下次登录。',async()=>{
 let cfg=auth;localStorage.removeItem('tl.auth');auth=null;db=load();conflicts=[];statusText='';planID='';render()
 try{await call('logout',{},cfg)}catch{toast('本机已退出，服务器会话尚未失效')}
})}
function restore(){
 modal('导入训练簿备份','<input type="file" id="backup" accept=".json,application/json">'+btn('检查备份',async()=>{
 const f=$('backup').files[0];if(!f||f.size>8<<20)throw Error('选择小于 8 MB 的备份')
 const obj=JSON.parse(await f.text())
 if(obj.type!=='tl-backup-1'||!Array.isArray(obj.records))throw Error('文件不是训练簿备份')
 const records=obj.records.filter(x=>!Object.hasOwn(db.rows,x.ID))
 for(const r of records){
 if(!/^[a-f0-9]{24}$/.test(r.ID)||!['plan','workout','exercise','body','proposal'].includes(r.Kind)||!r.Value)throw Error('备份格式错误')
 if(['plan','proposal'].includes(r.Kind))validate(r.Value.plan)
 if(r.Kind==='plan'){
   if(!/^\d{4}-\d{2}-\d{2}$/.test(r.Value.start)||isNaN(Date.parse(r.Value.start)))throw Error('无效计划日期')
   if(r.Value.prev)validate(r.Value.prev)
 }
 if(r.Kind==='exercise'&&(!r.Value.name||typeof r.Value.name!=='string'))throw Error('动作名称无效')
 if(r.Kind==='workout'){
   const w=r.Value
   if(!Number.isFinite(volume(w))||typeof w.date!=='string'||typeof w.title!=='string'||!Number.isFinite(w.duration)||!w.moves.every(m=>typeof m.name==='string'&&typeof m.part==='string'&&Number.isInteger(m.rest)&&m.sets.every(r=>Number.isFinite(+r.kg)&&Number.isFinite(+r.n))))throw Error('训练记录无效')
 }
 }
 ask('合并备份','将添加 '+records.length+' 条记录，已存在的记录不修改。请只导入自己的备份。',()=>{for(let r of records)put(r.Kind,r.Value,r.ID);render();toast('导入完成')})
 },'solid wide'))
}
function agentKey(){modal('外部 Agent 授权','<p>密钥可读取此账号所有已同步计划、提交新草稿，无法读取训练日志或发布。重新生成将让旧密钥失效。仅交给可信客户端。</p>'+
 btn('生成新密钥',async()=>{const r=await call('agent-key');modal('密钥仅显示一次',field('请安全保存','token',r.key))},'pale wide')+
 btn('撤销授权',async()=>{await call('revoke-key');closeModal();toast('授权已撤销')},'red wide'))}
window.addEventListener('online',()=>sync())
window.addEventListener('focus',()=>sync())
window.addEventListener('storage',e=>{if(e.key==='tl.auth'||e.key==='tl:'+profile())location.reload()})
setInterval(()=>{if(!document.hidden)sync()},45000)
render();sync()
