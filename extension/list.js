// 收藏清单：在插件里能归类、改分类、交代写专辑；单独打开成网页时只能看和搜
const ext=!!globalThis.chrome?.storage,store=ext&&chrome.storage.local,$=s=>document.querySelector(s),nap=ms=>new Promise(r=>setTimeout(r,ms))
// 默认用本机 magpie；「模型」里填了别家的就用那家（要兼容 OpenAI 的 chat/completions）
const API='http://127.0.0.1:3425/v1/chat/completions',MODELS=['google-vertex-2/gemini-3.8-flash','google-vertex-2/gemini-3.5-flash'],SHY=80
let cats=[],rows=[],now='',job=null,busy=false,drafted=false,ai=null
const el=(t,p={},...k)=>{const e=Object.assign(document.createElement(t),p);e.append(...k);return e}
const shy=r=>r.cat&&!r.hand&&r.sure<SHY,VIEW={'全部':()=>true,'拿不准':shy,'还没归类':r=>!r.cat,'已写进小红书':r=>r.board}
const link=r=>`https://www.xiaohongshu.com/explore/${r.id}?xsec_token=${encodeURIComponent(r.xsec||'')}&xsec_source=pc_collect`
const ready=()=>rows.filter(r=>r.cat&&!r.again&&!r.board&&!shy(r)),todo=()=>rows.filter(r=>!r.cat||r.again)
async function load(){
  if(!ext){({cats,rows}=window.SEED);return}
  let o=await store.get()
  // 插件文件夹里有 seed.json（事先归好的数据）就先导入，没有就从零开始
  if(!o.cats){const seed=await fetch('seed.json').then(r=>r.json()).catch(()=>null);if(seed){await store.set({cats:seed.cats,me:seed.me,...Object.fromEntries(seed.rows.filter(r=>!o['n:'+r.id]?.cat).map(r=>['n:'+r.id,{...r,...o['n:'+r.id]}]))});o=await store.get()}}
  cats=o.cats||[];job=o.job||null;ai=o.ai||null;rows=Object.keys(o).filter(k=>k.startsWith('n:')&&!o[k].gone).map(k=>o[k]).sort((a,b)=>b.at-a.at)}
function side(){
  const b=(name,n)=>{const e=el('button',{onclick(){now=name;draw();scrollTo(0,0)}},name||'全部',el('i',{textContent:n}));if(name===now)e.className='on';return e},out=[b('',rows.length)]
  for(const v of ['还没归类','拿不准','已写进小红书']){const n=rows.filter(VIEW[v]).length;if(n)out.push(b(v,n))}
  let g='';for(const [group,name] of cats){if(group!==g)out.push(el('h2',{textContent:g=group}));out.push(b(name,rows.filter(r=>r.cat===name).length))}
  $('#side').replaceChildren(...out)}
function card(r){
  const pic=el('div',{className:'p'});if(r.thumb||r.cover)pic.append(el('img',{src:r.thumb||r.cover.replace('http://','https://'),loading:'lazy',alt:'',onerror(){this.remove()}}));if(r.type==='video')pic.append(el('b',{textContent:'视频'}))
  const m=el('div',{className:'m'})
  if(ext){const s=el('select',{title:'改分类',onchange(){r.cat=this.value;r.hand=true;r.again=false;store.set({['n:'+r.id]:r})}});if(!r.cat)s.append(el('option',{value:'',textContent:'还没归类'}));s.append(...cats.map(c=>el('option',{value:c[1],textContent:c[1],selected:c[1]===r.cat})));m.append(s)}else m.append(r.cat)
  if(r.board)m.append(el('span',{textContent:r.bname===r.cat?'✓':'在「'+r.bname+'」',title:'小红书专辑：'+r.bname}))
  return el('div',{className:'c'},el('a',{href:link(r),target:'_blank',rel:'noreferrer',title:r.title},pic,el('div',{className:'t',textContent:r.title||'（没有标题）'}),el('div',{className:'d',textContent:r.what||r.author})),m)}
function draw(){
  side();const words=$('#q').value.toLowerCase().split(/\s+/).filter(Boolean),k=$('#kind').value,f=VIEW[now]||(now?r=>r.cat===now:()=>true)
  const xs=rows.filter(r=>f(r)&&(!k||r.type===k)&&words.every(w=>`${r.title} ${r.what||''} ${r.author} ${r.cat||''}`.toLowerCase().includes(w)))
  $('#grid').replaceChildren(...xs.map(card));$('#none').hidden=!!xs.length;$('#none').textContent=ext&&!rows.length?'还没有收藏。用电脑打开自己的小红书主页，到「收藏 · 笔记」，点左下角的「读取全部收藏」。':'没有符合的收藏';if(!busy&&!job?.ids?.length&&!job?.state)$('#tip').textContent=words.length||k?xs.length+' 条':'';bar()}
function bar(){
  if(!ext)return;const a=todo().length,b=ready().length,w=!!job?.ids?.length
  $('#go').hidden=!a||busy;$('#go').textContent=!cats.length?`先按这 ${a} 条收藏拟分类`:rows.some(r=>r.again)?`重新归类 ${a} 条`:`归类 ${a} 条新收藏`;$('#put').hidden=!b||w||busy;$('#put').textContent=`写进小红书专辑（${b} 条）`;$('#halt').hidden=!w&&!busy;$('#set').hidden=$('#ai').hidden=false
  if(job?.state&&!busy)$('#tip').textContent=job.state}
// 归类：封面缩小后连标题一起给本机 magpie 里的看图模型
async function shrink(u){const b=await createImageBitmap(await (await fetch(u.replace('http://','https://'))).blob()),cut=(w,q)=>{const s=Math.min(1,w/b.width),c=el('canvas',{width:b.width*s,height:b.height*s});c.getContext('2d').drawImage(b,0,0,c.width,c.height);return c.toDataURL('image/jpeg',q)};return[cut(420,.8),cut(240,.7)]}
const rule=()=>`你在帮人整理自己的小红书收藏。看这条笔记的封面、标题和作者，选一个最合适的分类。\n分类（名称：范围）：\n${cats.map(c=>`- ${c[1]}：${c[2]}`).join('\n')}\n以画面上真正的主角为准，标题含糊就看图。几类都沾边时，按范围里写的分法选。\n只输出一个 JSON：{"cat":"分类名","sure":0到100的把握,"what":"不超过22个字，说清这条具体是什么，写出看得见的材质、产品、工具名或做法，不要评价"}`
async function llm(content,read,ms,use=ai){let why;const url=use?.url||API,own=!!use;for(const model of own?[use.model]:MODELS)for(let i=0;i<(own?4:2);i++)try{
    const a=await fetch(url,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+(own?use.key:'magpie')},body:JSON.stringify({model,...(!own&&{temperature:0}),messages:[{role:'user',content}]}),signal:AbortSignal.timeout(ms)})
    if(!a.ok)throw Object.assign(Error(a.status===401||a.status===403?'密钥不对，或没有权限用这个模型':a.status===404?'地址或模型名不对':a.status===429?'这个接口限速或额度用完了':'模型返回 '+a.status),{code:a.status})
    return read(((await a.json()).choices?.[0]?.message?.content||'').replace(/<think>[\s\S]*?<\/think>/g,''))}catch(e){why=e;if([401,403,404].includes(e.code))break;await nap(e.code===429?6000:600)}
  throw Error(/fetch/i.test(why.message)?own?`连不上 ${new URL(url).host}`:'连不上 magpie。看看它开着没有，或者在「模型」里填别家的接口':/timed? ?out/i.test(why.message)?'模型太久没回应':why instanceof SyntaxError?'模型没按格式回答':why.message)}
async function judge(r){
  // 封面地址会过期，取不到就用存下的缩略图
  let big=r.thumb,thumb=r.thumb;try{[big,thumb]=await shrink(r.cover)}catch{}
  const content=[{type:'text',text:`${rule()}\n\n标题：${r.title}\n作者：${r.author}\n形式：${r.type==='video'?'视频':'图文'}`}];if(big)content.push({type:'image_url',image_url:{url:big}})
  const x=await llm(content,t=>{const x=JSON.parse(t.slice(t.indexOf('{'),t.lastIndexOf('}')+1));if(!cats.some(c=>c[1]===x.cat))throw Error('模型给了不存在的分类');return x},45000)
  const k='n:'+r.id,old=(await store.get(k))[k]||r;await store.set({[k]:{...old,again:false,thumb,what:x.what,...(!old.hand&&{cat:x.cat,sure:+x.sure||0})}})}
// 分类表：查格式，同一大类排到一起
const wrong=xs=>!xs.length?'至少写一个分类':xs.some(c=>c.length!==3||!c[0]||!c[1]||!c[2])?'每行写成：大类｜分类名｜范围':xs.some(c=>[...c[1]].length>12)?'小红书的专辑名最多 12 个字':new Set(xs.map(c=>c[1])).size<xs.length?'分类名重复了':''
const tidy=xs=>{const g=[...new Set(xs.map(c=>c[0]))];return[...xs].sort((a,b)=>g.indexOf(a[0])-g.indexOf(b[0]))}
// 拟分类：读这个人全部收藏的标题，写进输入框等本人改；存下之前什么都不变
async function draft(){
  const n=rows.length;$('#set').open=true;if(!n)return $('#said').textContent='还没有收藏可看，先去收藏页读取'
  const many=Math.max(4,Math.min(20,Math.round(Math.sqrt(n)*.75))),mine=cats.filter(c=>rows.some(r=>r.hand&&r.cat===c[1])),line=c=>c.join('｜')
  $('#draft').disabled=$('#save').disabled=true;$('#said').textContent=`正在看 ${n} 条收藏的标题，半分钟到一分钟`
  try{
    const xs=await llm(`你在帮一个人整理自己的小红书收藏。下面是全部 ${n} 条，每行一条：标题 @作者。请按实际收藏的内容拟一份分类，让这个人以后能很快找到东西。

要求：
- 先归成 2 到 5 个大类，下面一共分 ${many} 类左右。收藏多的题材拆细，零散的题材合并，每类大约能装下 ${Math.max(3,Math.round(n/100))} 条以上，不要为一两条单开一类。
- 每条收藏都要有地方放。实在零散的合进一个生活类的分类，写明装什么，不要叫「其他」。
- 分类名越短越好，一般 3 到 8 个字，最多 12 个字（一个英文字母也算一个字），用大白话说具体内容，不能重名。
- 范围写一句话，直接列出这一类里真实出现的材质、产品、工具、品牌或做法，不要用「涵盖」「包含」开头。容易和别的类混的，写清楚怎么分。
${mine.length?`- 这几类里有本人亲手放进去的收藏，大类和名字原样保留：\n${mine.map(line).join('\n')}\n`:''}${cats.length?`- 现在用的分类如下。仍然合适的沿用原名，不合适的可以拆、并、改：\n${cats.map(line).join('\n')}\n`:''}只输出一个 JSON 数组，同一大类的放在一起：[["大类","分类名","范围"]]

${rows.map(r=>`${r.title.slice(0,40)} @${r.author.slice(0,12)}`).join('\n')}`,t=>{const xs=JSON.parse(t.slice(t.indexOf('['),t.lastIndexOf(']')+1)).map(c=>c.map(s=>String(s).replace(/[｜\n]/g,'、').trim())),bad=wrong(xs);if(bad)throw Error('拟出来的分类不合格：'+bad);return xs},120000)
    xs.push(...mine.filter(c=>!xs.some(x=>x[1]===c[1])));$('#cats').value=tidy(xs).map(line).join('\n');drafted=true;$('#said').textContent=`按 ${n} 条收藏拟了 ${xs.length} 类。改好再点「存下」，现在还没生效`
  }catch(e){$('#said').textContent=e.message}
  $('#draft').disabled=$('#save').disabled=false}
let halt=false
async function sort(){
  const list=todo();busy=true;halt=false;let ok=0,bad=0,why='';bar()
  await Promise.all(Array.from({length:8},async()=>{while(list.length&&!halt&&!(bad>7&&!ok)){try{await judge(list.shift());ok++}catch(e){bad++;why=e.message}$('#tip').textContent=`归好 ${ok} 条，还剩 ${list.length} 条`}}))
  busy=false;await load();draw();$('#tip').textContent=bad?`归好 ${ok} 条，${bad} 条没成：${why}`:`归好 ${ok} 条`}
$('#q').oninput=$('#kind').onchange=draw
if(ext){
  $('#go').onclick=()=>cats.length?sort():draft();$('#draft').onclick=draft
  $('#put').onclick=async()=>{const xs=ready(),names=[...new Set(xs.map(r=>r.cat))];if(!confirm(`把 ${xs.length} 条收藏放进小红书的 ${names.length} 个专辑？\n\n没有的专辑会新建，设为仅自己可见。已经在别的专辑里的不动。约 ${Math.ceil(xs.length*3.6/60)} 分钟，期间让收藏页露在外面。`))return
    await store.set({stop:false,job:{ids:xs.map(r=>r.id),state:'等收藏页开始',at:Date.now(),beat:0}});chrome.tabs.create({url:'https://www.xiaohongshu.com/user/profile/'+((await store.get('me')).me||'')+'?tab=fav&subTab=note'})}
  $('#halt').onclick=async()=>{halt=true;const {job}=await store.get('job');if(job?.ids?.length)store.set({stop:true,...(Date.now()-job.beat>60000&&{job:{...job,ids:[],state:'已取消'}})})}
  $('#set').ontoggle=()=>{if(!drafted)$('#cats').value=cats.map(c=>c.join('｜')).join('\n')}
  $('#save').onclick=async()=>{const xs=tidy($('#cats').value.split('\n').map(l=>l.split('｜').map(s=>s.trim())).filter(l=>l.join(''))),bad=wrong(xs);if(bad)return $('#said').textContent=bad
    // 分类没了的回到「还没归类」；存的是新拟的分类，其余的也重看一遍；手动改过的不动
    const o={};for(const r of rows){if(!r.cat)continue;if(!xs.some(c=>c[1]===r.cat))o['n:'+r.id]={...r,cat:'',hand:false,again:drafted};else if(drafted&&!r.hand)o['n:'+r.id]={...r,again:true}}
    drafted=false;await store.set({cats:xs,...o});const m=Object.keys(o).length;$('#said').textContent=`存下了${m?`，${m} 条要重新归类`:''}`}
  // 模型设置：先发一张画着数字的图，读得出来才存
  $('#ai').ontoggle=()=>{$('#url').value=ai?.url||'';$('#key').value=ai?.key||'';$('#model').value=ai?.model||''}
  $('#try').onclick=async()=>{const say=t=>$('#ans').textContent=t,[url,key,model]=['#url','#key','#model'].map(q=>$(q).value.trim())
    if(!url&&!key&&!model){await store.set({ai:null});return say('改回本机 magpie 了')}
    let u;try{u=new URL(url);if(!/^https?:$/.test(u.protocol))throw 0}catch{return say('接口地址要以 http 开头')}
    if(!model)return say('还没填模型名')
    if(!/\/chat\/completions$/.test(u.pathname))u.pathname=u.pathname.replace(/\/+$/,'')+'/chat/completions'
    if(!await chrome.permissions.request({origins:[u.origin+'/*']}).catch(()=>false))return say('要允许访问这个地址才能用')
    $('#try').disabled=true;say('正在试，让它看一张图');const next={url:u.href,key,model},no=String(100+Math.floor(Math.random()*900)),c=el('canvas',{width:240,height:120}),x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,240,120);x.fillStyle='#000';x.font='bold 80px sans-serif';x.fillText(no,40,90)
    try{await llm([{type:'text',text:'图里是哪个数字？只回答这个数字。'},{type:'image_url',image_url:{url:c.toDataURL('image/jpeg',.9)}}],t=>{if(!t.includes(no))throw Error('接口通了，但这个模型看不了图，换一个能看图的')},60000,next);await store.set({ai:next});say('能用，存下了')}catch(e){say(e.message+'。没有存')}
    $('#try').disabled=false}
  let t;chrome.storage.onChanged.addListener(()=>{clearTimeout(t);t=setTimeout(async()=>{if(busy)return;const y=scrollY;await load();draw();scrollTo(0,y)},250)})}
load().then(draw)
