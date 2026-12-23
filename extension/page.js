// 跑在小红书网页里：读自己收藏页已经加载的笔记，读写专辑时只调用网页自己的函数，不拼请求、不算签名
(()=>{
const v=x=>x&&typeof x==='object'&&'_value'in x?x._value:x,S=()=>window.__INITIAL_STATE__
const me=()=>{const u=v(S()?.user?.userInfo);return u?.userId||u?.user_id}
// 网页改版后函数的编号会变，所以按请求地址找，不写死编号
const WANT={move:/\.post\("\/api\/sns\/web\/v1\/note\/move"/,make:/\.post\("\/api\/sns\/web\/v1\/board"/,list:/\.get\("\/api\/sns\/web\/v1\/board\/user"/,inside:/\.get\("\/api\/sns\/web\/v1\/board\/note"/}
let api
function tools(){
  if(api)return api
  let req;(window.webpackChunkxhs_pc_web||=[]).push([['fav'+Date.now()],{},r=>{req=r}]);if(!req)throw Error('没找到小红书网页的代码入口')
  const id=Object.keys(req.m).find(i=>WANT.move.test(Function.prototype.toString.call(req.m[i])));if(!id)throw Error('小红书网页改版了，找不到移动专辑的函数')
  const fs=Object.values(req(id)).filter(f=>typeof f==='function'),got={}
  for(const k in WANT){got[k]=fs.find(f=>WANT[k].test(Function.prototype.toString.call(f)));if(!got[k])throw Error('小红书网页改版了，找不到函数：'+k)}
  return api=got
}
const nap=ms=>new Promise(r=>setTimeout(r,ms))
const sure=r=>{const x=r?.code===undefined&&r?.success===undefined&&r?.data?r.data:r;if(x?.code===0||x?.success===true)return;throw Error(`小红书没有接受（${x?.code??'无代码'} ${x?.msg||''}）`)}
async function boards(){const out=[];for(let page=1;page<20;page++){const r=await tools().list({params:{userId:me(),num:15,page}}),b=r?.boards||[];out.push(...b.filter(x=>!out.some(o=>o.id===x.id)));if(!b.length||r.hasMore===false)break;await nap(400)}return out.map(b=>({id:b.id,name:b.name,total:b.total}))}
async function inside(boardId){const ids=[];let cursor='';for(let i=0;i<60;i++){const r=await tools().inside({params:{boardId,num:30,cursor,imageFormats:'jpg,webp,avif'}});ids.push(...(r?.notes||[]).map(n=>n.noteId||n.id));if(!r?.hasMore||!r.cursor||r.cursor===cursor)break;cursor=r.cursor;await nap(400)}return ids}
const DO={
  look(){const u=S()?.user,q=new URLSearchParams(location.search),mine=location.pathname.match(/^\/user\/profile\/(\w+)/)?.[1]===me()&&!!me()
    return{me:me(),fav:mine&&q.get('tab')==='fav'&&(q.get('subTab')||'note')==='note',wall:/验证|安全限制|访问异常/.test(document.title)||/captcha/.test(location.href),more:v(u?.noteQueries)?.[1]?.hasMore,
      notes:(v(u?.notes)?.[1]||[]).map(x=>{const n=x.noteCard||{};return{id:x.id||n.noteId,xsec:x.xsecToken||n.xsecToken,type:n.type,title:n.displayTitle||'',author:n.user?.nickname||n.user?.nickName||'',cover:n.cover?.urlDefault||n.cover?.url||''}})}},
  boards,inside:({id})=>inside(id),
  make:async({name})=>{sure(await tools().make({name,desc:'',privacy:1},{extractData:false}))},
  move:async({from,to,id})=>{sure(await tools().move({source_board_id:from||'',target_board_id:to,notes_id:id},{extractData:false}))}}
addEventListener('message',async e=>{const m=e.data?.favAsk;if(e.source!==window||!m||!DO[m.do])return
  let r;try{r={ok:await DO[m.do](m)??true}}catch(x){r={err:String(x?.message||x?.msg||x).slice(0,160)}}
  postMessage({favGot:{n:m.n,...r}},location.origin)})
})()
