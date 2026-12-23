// 收藏页左下角的小面板：读收藏、按清单页交代的任务写专辑。一条笔记一条记录，键是 n:<笔记 ID>
(()=>{
const store=chrome.storage.local,nap=(a,b=a)=>new Promise(r=>setTimeout(r,a+Math.random()*(b-a)))
let n=0;const ask=(d,a={})=>new Promise((r,j)=>{const k=++n,stop=setTimeout(()=>end({err:'小红书页面没有回应，刷新后再试'}),25000),end=x=>{clearTimeout(stop);removeEventListener('message',f);x.err?j(Error(x.err)):r(x.ok)},f=e=>{if(e.source===window&&e.data?.favGot?.n===k)end(e.data.favGot)};addEventListener('message',f);postMessage({favAsk:{do:d,n:k,...a}},location.origin)})
const box=document.createElement('div'),ui=box.attachShadow({mode:'open'})
ui.innerHTML=`<style>div{position:fixed;left:20px;bottom:20px;z-index:9999;width:232px;padding:14px 16px;border-radius:14px;background:#fff;box-shadow:0 6px 28px #0002;font:13px/1.5 -apple-system,"PingFang SC",sans-serif;color:#1c1c1c}p{margin:2px 0 10px}button{font:inherit;border:1px solid #d0cec8;border-radius:8px;background:#fff;padding:5px 11px;margin-right:6px;cursor:pointer}#a{background:#1c1c1c;border-color:#1c1c1c;color:#fff}[hidden]{display:none}</style><div><b>随便存</b><p id="t"></p><button id="a">读取全部收藏</button><button id="b">打开清单</button><button id="s" hidden>停下</button></div>`
const $=s=>ui.querySelector(s),say=t=>$('#t').textContent=t
let busy=false,halt=false
const run=async f=>{if(busy)return;busy=true;halt=false;$('#a').hidden=$('#b').hidden=true;$('#s').hidden=false;try{await f()}catch(e){say(e.message)}busy=false;$('#a').hidden=$('#b').hidden=false;$('#s').hidden=true}
// 新出现的存下来；base 减去位置，保证清单里的顺序和收藏页一致
async function keep(notes,base){const got=await store.get(notes.map(x=>'n:'+x.id)),add={};let fresh=0;notes.forEach((x,i)=>{const k='n:'+x.id;if(!got[k]){add[k]={...x,at:base-i};fresh++}else if(got[k].gone||got[k].xsec!==x.xsec)add[k]={...got[k],xsec:x.xsec,gone:false}});if(Object.keys(add).length)await store.set(add);return fresh}
async function all(){
  const base=Date.now();let look,last=-1,still=0,fresh=0
  for(;;){look=await ask('look');if(look.wall)throw Error('小红书弹了验证，处理完再点一次');if(!look.fav)throw Error('要停在自己的「收藏 · 笔记」页')
    if(look.notes.length!==last){fresh+=await keep(look.notes,base);still=0}else still++
    last=look.notes.length;say(`读到 ${last} 条，新增 ${fresh} 条`);if(halt||look.more===false||still>=8)break
    // 已经在底部时再滚不会触发加载，先退回一点
    if(still){scrollBy(0,-900);await nap(300)}scrollTo(0,document.documentElement.scrollHeight);await nap(1100,2000)}
  // 整个读完才能判断哪些已经不在收藏里
  if(look.more===false){const have=new Set(look.notes.map(x=>x.id)),o=await store.get(),off={};for(const k in o)if(k.startsWith('n:')&&!have.has(k.slice(2))&&!o[k].gone)off[k]={...o[k],gone:true};await store.set(off)}
  say(look.more===false?`读完了，共 ${last} 条，新增 ${fresh} 条`:halt?`停下了，读到 ${last} 条`:`读到 ${last} 条就不动了，刷新后再点一次`)}
// 写专辑：先查清楚每条现在在哪个专辑，已经归过的不动；一条一条移，出错就停
async function write(){
  const {job}=await store.get('job');if(!job?.ids?.length)return
  const save=x=>store.set({job:{...job,...x,beat:Date.now()}});let done=0,skip=0,lost=0,row=0
  try{
    say('正在核对现有专辑');await save({state:'正在核对现有专辑'})
    let bs=await ask('boards');const where={};for(const b of bs)if(b.total){for(const id of await ask('inside',{id:b.id}))where[id]=b.id;await save({state:'正在核对现有专辑'})}
    const touched={}
    for(const id of job.ids){
      if(halt||(await store.get('stop')).stop)throw Error('你点了停下')
      const k='n:'+id,r=(await store.get(k))[k];if(!r?.cat||r.gone){skip++;continue}
      if(where[id]){if(r.board!==where[id])await store.set({[k]:{...r,board:where[id],bname:bs.find(b=>b.id===where[id])?.name}});skip++;continue}
      const look=await ask('look');if(look.wall)throw Error('小红书弹了验证')
      let b=bs.find(b=>b.name===r.cat);if(!b){await ask('make',{name:r.cat});await nap(1500,2500);bs=await ask('boards');b=bs.find(b=>b.name===r.cat);if(!b)throw Error(`专辑「${r.cat}」没建成`)}
      // 单独一条不成（多半是笔记失效）就跳过，连着两条不成就停
      try{await ask('move',{from:'',to:b.id,id});row=0}catch(e){lost++;if(++row>1)throw e;await nap(3000,5000);continue}
      (touched[b.id]||=[]).push(id);await store.set({[k]:{...r,board:b.id,bname:b.name}})
      done++;const t=`已写进 ${done} 条，还剩 ${job.ids.length-done-skip-lost} 条`;say(t);await save({state:t,done})
      await nap(...(done%50?[2000,4000]:[25000,35000]))}
    // 小红书说成功不算数，回头读专辑里到底有没有
    say('正在回头核对');const miss=[];for(const b in touched){const in_=new Set(await ask('inside',{id:b}));for(const id of touched[b])if(!in_.has(id)){miss.push(id);const k='n:'+id,r=(await store.get(k))[k];await store.set({[k]:{...r,board:'',bname:''}})}}
    const t=`写完了：${done-miss.length} 条进了专辑${skip?`，${skip} 条早就归过或已失效`:''}${lost?`，${lost} 条没写成`:''}${miss.length?`，${miss.length} 条回头查没找到`:''}`;say(t);await save({state:t,ids:[],done:done-miss.length,miss})
  }catch(e){const t=`停在第 ${done+1} 条：${e.message}`;say(t);await save({state:t,ids:[],done,err:e.message})}}
$('#a').onclick=()=>run(all);$('#b').onclick=()=>chrome.runtime.sendMessage('list');$('#s').onclick=()=>{halt=true;say('做完手上这条就停')}
// 停在自己的收藏页就自动记下已经露出来的新收藏
setInterval(async()=>{if(document.hidden||busy)return;const look=await ask('look').catch(()=>null);if(!look?.fav){box.remove();return}
  if((await store.get('me')).me!==look.me)await store.set({me:look.me})
  if(!box.isConnected){document.body.append(box);say('')}
  // 60 秒没动静说明原来写的那个页面关了，这里接着写；交代超过 2 小时的不再自动接
  const {job}=await store.get('job');if(job?.ids?.length&&Date.now()-job.beat>60000&&Date.now()-job.at<72e5)return run(write)
  const f=await keep(look.notes,Date.now());if(f)say(`新记下 ${f} 条收藏，打开清单归类`);else if(!$('#t').textContent)say('新收藏会自动记下')},1500)
})()
