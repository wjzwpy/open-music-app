const API='https://archive.org';
const state={query:'open music',page:1,items:[],favorites:new Set(JSON.parse(localStorage.getItem('favorites')||'[]')),onlyFavorites:false};
const $=s=>document.querySelector(s);
const els={form:$('#searchForm'),input:$('#searchInput'),results:$('#results'),status:$('#status'),title:$('#resultTitle'),more:$('#loadMore'),audio:$('#audio'),player:$('#player'),nowTitle:$('#nowTitle'),nowCreator:$('#nowCreator'),download:$('#downloadCurrent'),template:$('#cardTemplate'),favorites:$('#favoritesButton'),install:$('#installButton')};
const clean=v=>Array.isArray(v)?v[0]:(v||'未知音乐人');
const safeText=v=>String(v??'').replace(/[<>]/g,'');

async function search(reset=true){
  if(reset){state.page=1;state.items=[];els.results.innerHTML='';}
  els.status.textContent='正在寻找开放授权音乐…';els.more.hidden=true;
  const terms=state.query.trim()?`(${state.query.trim().split(/\s+/).map(x=>`title:${JSON.stringify(x)} OR creator:${JSON.stringify(x)} OR subject:${JSON.stringify(x)}`).join(' OR ')}) AND `:'';
  const q=`${terms}mediatype:audio AND licenseurl:*creativecommons.org*`;
  const params=new URLSearchParams({q,fl:['identifier','title','creator','licenseurl','downloads'].join(','),rows:'18',page:String(state.page),output:'json',sort:'downloads desc'});
  try{
    const res=await fetch(`${API}/advancedsearch.php?${params}`);
    if(!res.ok)throw new Error('搜索服务暂时不可用');
    const data=await res.json();const docs=data.response?.docs||[];
    state.items.push(...docs);await render(docs);
    els.status.textContent=docs.length?`找到 ${data.response.numFound.toLocaleString()} 项开放授权结果`:'没有找到结果，换个关键词试试。';
    els.more.hidden=state.page*18>=data.response.numFound;
  }catch(err){els.status.innerHTML=`<span class="error">连接失败。请确认网络可用，或稍后再试。<br><small>${safeText(err.message)}</small></span>`;}
}

async function getPlayable(identifier){
  const res=await fetch(`${API}/metadata/${encodeURIComponent(identifier)}`);if(!res.ok)throw new Error('无法读取曲目');
  const meta=await res.json();
  const candidates=(meta.files||[]).filter(f=>f.name&&!f.private&&(/FLAC|VBR MP3|Ogg Vorbis|64Kbps MP3/i.test(f.format||'')||/\.(flac|mp3|ogg)$/i.test(f.name)));
  const rank=f=>/FLAC/i.test(f.format||'')?0:/VBR MP3/i.test(f.format||'')?1:/Ogg/i.test(f.format||'')?2:3;
  candidates.sort((a,b)=>rank(a)-rank(b));if(!candidates[0])throw new Error('这项作品没有可播放文件');
  return {url:`${API}/download/${encodeURIComponent(identifier)}/${candidates[0].name.split('/').map(encodeURIComponent).join('/')}`,format:candidates[0].format||'音频'};
}

async function play(item,button){
  const old=button?.textContent;if(button)button.textContent='载入中…';
  try{const file=await getPlayable(item.identifier);els.audio.src=file.url;els.nowTitle.textContent=clean(item.title);els.nowCreator.textContent=clean(item.creator);els.download.href=file.url;els.download.setAttribute('download','');els.player.hidden=false;await els.audio.play();}
  catch(e){alert(e.message);}finally{if(button)button.textContent=old;}
}

async function render(docs){
  const visible=state.onlyFavorites?docs.filter(x=>state.favorites.has(x.identifier)):docs;
  for(const item of visible){
    const node=els.template.content.cloneNode(true);const card=node.querySelector('.card');
    card.dataset.id=item.identifier;card.querySelector('h3').textContent=clean(item.title);card.querySelector('.creator').textContent=clean(item.creator);
    const source=card.querySelector('.source');source.href=`${API}/details/${encodeURIComponent(item.identifier)}`;source.title=clean(item.licenseurl);
    const fav=card.querySelector('.favorite');fav.textContent=state.favorites.has(item.identifier)?'♥':'♡';fav.classList.toggle('active',state.favorites.has(item.identifier));
    fav.onclick=()=>{state.favorites.has(item.identifier)?state.favorites.delete(item.identifier):state.favorites.add(item.identifier);localStorage.setItem('favorites',JSON.stringify([...state.favorites]));fav.textContent=state.favorites.has(item.identifier)?'♥':'♡';fav.classList.toggle('active',state.favorites.has(item.identifier));if(state.onlyFavorites)card.remove();};
    card.querySelectorAll('.play,.cover').forEach(b=>b.onclick=()=>play(item,b));els.results.append(node);
  }
}

els.form.onsubmit=e=>{e.preventDefault();state.query=els.input.value;state.onlyFavorites=false;els.favorites.textContent='只看收藏';els.title.textContent=state.query?`“${state.query}”的结果`:'探索开放音乐';search();};
document.querySelectorAll('.quick button').forEach(b=>b.onclick=()=>{els.input.value=b.dataset.query;els.form.requestSubmit();});
els.more.onclick=()=>{state.page++;search(false);};
els.favorites.onclick=()=>{state.onlyFavorites=!state.onlyFavorites;els.favorites.textContent=state.onlyFavorites?'查看全部':'只看收藏';els.title.textContent=state.onlyFavorites?'我的收藏':'探索开放音乐';els.results.innerHTML='';render(state.onlyFavorites?state.items.filter(x=>state.favorites.has(x.identifier)):state.items);els.status.textContent=state.onlyFavorites?`已收藏 ${state.favorites.size} 项`:`已载入 ${state.items.length} 项`;};
let installPrompt;window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;els.install.hidden=false;});
els.install.onclick=async()=>{if(!installPrompt)return;installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;els.install.hidden=true;};
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js'));
search();
