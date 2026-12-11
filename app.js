const C=window.CONFIG,API='https://api.themoviedb.org/3',IMG='https://image.tmdb.org/t/p/';
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const LS={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const yr=d=>(d||'').slice(0,4);
const ASIA='KR|CN|TH|JP|PH|TW|HK',ASIA_A=ASIA.split('|');
const COUNTRIES=[['','Todos'],['KR','Corea'],['CN','China'],['TH','Tailandia'],['JP','Japón'],['TW','Taiwán'],['PH','Filipinas']];
const S={country:'',genre:'',year:'',sort:'popularity.desc',q:'',page:1,total:1};
const cache=new Map();
let toastT,CUR_T=null,CUR_DATA=null;

async function tmdb(path,p={}){
  if(!C.tmdbKey||C.tmdbKey.startsWith('PEGA'))throw new Error('Falta la clave de TMDB. Pégala en config.js.');
  const u=new URL(API+path);
  u.search=new URLSearchParams({api_key:C.tmdbKey,language:C.lang,...Object.fromEntries(Object.entries(p).filter(([,v])=>v!==''&&v!=null))});
  const k=u.toString();if(cache.has(k))return cache.get(k);
  const r=await fetch(u);if(!r.ok)throw new Error(r.status===401?'La clave de TMDB no es válida.':'TMDB respondió con error '+r.status);
  const j=await r.json();cache.set(k,j);return j;
}
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('on'),2200)}
const lists=()=>LS.get('dv_l',{fav:{},pend:{},seen:{}});
function toggleList(k,t){const L=lists();if(L[k][t.id])delete L[k][t.id];else L[k][t.id]={id:t.id,name:t.name,poster_path:t.poster_path,first_air_date:t.first_air_date,vote_average:t.vote_average};LS.set('dv_l',L);return !!L[k][t.id]}
const card=t=>`<button class="card" data-id="${t.id}">${t.poster_path?`<img loading="lazy" src="${IMG}w342${t.poster_path}" alt="">`:`<span class="ph">${esc(t.name)}</span>`}<b>${esc(t.name)}</b><small><span>${yr(t.first_air_date)||'Sin fecha'}</span>${t.vote_average?`<span>★ ${t.vote_average.toFixed(1)}</span>`:''}</small></button>`;
function yt(u){try{const x=new URL(u);const l=x.searchParams.get('list');let id=x.searchParams.get('v')||(x.hostname==='youtu.be'?x.pathname.slice(1):'');
  if(id)return`https://www.youtube-nocookie.com/embed/${id}${l?'?list='+l:''}`;if(l)return`https://www.youtube-nocookie.com/embed/videoseries?list=${l}`;
  const m=x.pathname.match(/\/(embed|shorts)\/([\w-]+)/);if(m)return`https://www.youtube-nocookie.com/embed/${m[2]}`}catch{}return''}

/* ---------- datos curados (virales y videos oficiales) ---------- */
async function getCur(){
  if(CUR_DATA)return CUR_DATA;
  const d=LS.get('dv_draft',null);
  CUR_DATA=d||await fetch('data/curated.json').then(r=>r.json()).catch(()=>({viral:[],videos:{}}));
  CUR_DATA.viral??=[];CUR_DATA.videos??={};return CUR_DATA;
}
function saveCur(c){CUR_DATA=c;LS.set('dv_draft',c)}

/* ---------- inicio ---------- */
async function load(reset){
  if(reset){S.page=1;$('#grid').innerHTML=''}
  $('#msg').textContent='Cargando…';$('#more').hidden=true;
  try{
    let d;
    if(S.q){
      d=await tmdb('/search/tv',{query:S.q,page:S.page});
      d.results=d.results.filter(t=>(t.origin_country||[]).some(c=>S.country?c===S.country:ASIA_A.includes(c)));
    }else d=await tmdb('/discover/tv',{with_origin_country:S.country||ASIA,with_genres:S.genre,first_air_date_year:S.year,sort_by:S.sort,'vote_count.gte':S.sort.startsWith('vote')?150:'',page:S.page});
    S.total=d.total_pages;
    $('#grid').insertAdjacentHTML('beforeend',d.results.map(card).join(''));
    $('#msg').textContent=$('#grid').children.length?'':'No encontramos resultados. Prueba con otra palabra o quita los filtros.';
    $('#more').hidden=S.page>=S.total;
  }catch(e){$('#msg').textContent=e.message}
}
async function loadRow(){
  try{
    const cur=await getCur();let items=[],title='Virales en TikTok';
    if(cur.viral.length)items=(await Promise.all(cur.viral.map(v=>tmdb('/tv/'+v.id).catch(()=>null)))).filter(Boolean);
    else{title='Populares ahora';const a=new Date(Date.now()-365*864e5).toISOString().slice(0,10);
      items=(await tmdb('/discover/tv',{with_origin_country:ASIA,sort_by:'popularity.desc','first_air_date.gte':a})).results.slice(0,14)}
    $('#rowt').textContent=title;$('#row').innerHTML=items.map(card).join('');$('#rowwrap').hidden=!items.length;
  }catch{}
}

/* ---------- detalle ---------- */
async function detail(id){
  const dlg=$('#dlg');dlg.innerHTML='<p class="pad">Cargando…</p>';if(!dlg.open)dlg.showModal();
  try{
    const [t,cur]=await Promise.all([tmdb('/tv/'+id,{append_to_response:'credits,videos,watch/providers',include_video_language:'es,en,null'}),getCur()]);
    CUR_T=t;
    const pr=(t['watch/providers']?.results||{})[C.region]||{};
    const lg=(a,l)=>a?.length?`<p class="prov"><span>${l}</span>${a.map(p=>`<img src="${IMG}w92${p.logo_path}" alt="${esc(p.provider_name)}" title="${esc(p.provider_name)}">`).join('')}</p>`:'';
    const vids=(cur.videos[id]||[]).map(v=>({...v,e_:yt(v.u)})).filter(v=>v.e_);
    const tr=(t.videos?.results||[]).filter(v=>v.site==='YouTube'&&/Trailer|Teaser/.test(v.type)).slice(0,3);
    const L=lists(),on=k=>L[k][id]?' on':'';
    const pb=(u,l)=>`<button class="pbtn" data-u="${esc(u)}">▶ ${esc(l)}</button>`;
    const seasons=(t.seasons||[]).filter(s=>s.season_number>0);
    const hasProv=pr.flatrate?.length||pr.rent?.length||pr.buy?.length;
    dlg.innerHTML=`
    <div class="dh" ${t.backdrop_path?`style="background-image:url(${IMG}w780${t.backdrop_path})"`:''}><button class="x" data-close aria-label="Cerrar">×</button></div>
    <div class="db">${t.poster_path?`<img class="pos" src="${IMG}w342${t.poster_path}" alt="Póster de ${esc(t.name)}">`:'<div class="pos"></div>'}
      <div><h2>${esc(t.name)}</h2>
      <p class="meta"><span>${yr(t.first_air_date)}</span><span>${esc((t.origin_country||[]).join(', '))}</span><span>${t.number_of_seasons||0} temp.</span><span>${t.number_of_episodes||0} episodios</span>${t.vote_average?`<span>★ ${t.vote_average.toFixed(1)}</span>`:''}</p>
      <p class="meta">${(t.genres||[]).map(g=>esc(g.name)).join(', ')}</p>
      <div class="acts"><button class="chip${on('fav')}" data-k="fav">Favorita</button><button class="chip${on('pend')}" data-k="pend">Por ver</button><button class="chip${on('seen')}" data-k="seen">Vista</button><button class="chip" data-share>Compartir</button></div></div></div>
    <div class="sec"><p>${esc(t.overview)||'Aún no hay sinopsis en español para esta serie.'}</p>
      <div id="player"></div>
      <h3>Dónde verla en ${esc(C.region)}</h3>
      ${hasProv?lg(pr.flatrate,'Suscripción')+lg(pr.rent,'Alquiler')+lg(pr.buy,'Compra')+(pr.link?`<p><a href="${esc(pr.link)}" target="_blank" rel="noopener">Ver todas las opciones</a></p>`:''):'<p class="note">No hay plataformas registradas para tu país. Prueba en YouTube o en la app de la plataforma original.</p>'}
      <p><a href="https://www.youtube.com/results?search_query=${encodeURIComponent(t.name+' capítulos completos')}" target="_blank" rel="noopener">Buscar en YouTube</a></p>
      ${vids.length||tr.length?`<h3>Ver aquí</h3>${vids.map(v=>pb(v.e_,v.t)).join('')}${tr.map(v=>pb('https://www.youtube-nocookie.com/embed/'+v.key,'Tráiler')).join('')}`:''}
      ${seasons.length?`<h3>Episodios</h3><select id="ss" aria-label="Temporada">${seasons.map(s=>`<option value="${s.season_number}">Temporada ${s.season_number}</option>`).join('')}</select><ul id="eps"></ul>`:''}
      ${t.credits?.cast?.length?`<h3>Reparto</h3><p class="note">${t.credits.cast.slice(0,10).map(c=>esc(c.name)).join(', ')}</p>`:''}
    </div>`;
    CUR_V=vids;if(seasons.length)season(id,seasons[0].season_number);
  }catch(e){dlg.innerHTML=`<div class="pad"><p>${esc(e.message)}</p><button class="chip" data-close>Cerrar</button></div>`}
}
let CUR_V=[];
async function season(id,n){
  const ul=$('#eps');ul.innerHTML='<li>Cargando…</li>';
  try{const s=await tmdb(`/tv/${id}/season/${n}`),w=LS.get('dv_e',{});
    ul.innerHTML=s.episodes.map(e=>{const k=`${id}:${n}:${e.episode_number}`,v=CUR_V.find(x=>+x.s===n&&+x.e===e.episode_number);
      return`<li><label><input type="checkbox" data-e="${k}"${w[k]?' checked':''}><span>${e.episode_number}. ${esc(e.name)}</span></label>${e.runtime?`<small>${e.runtime} min</small>`:''}${v?`<button class="pbtn" data-u="${esc(v.e_)}">▶ Ver</button>`:''}</li>`}).join('')||'<li>Sin episodios cargados.</li>'
  }catch(e){ul.innerHTML='<li>'+esc(e.message)+'</li>'}
}
function share(){const d={title:CUR_T.name,url:location.href};if(navigator.share)navigator.share(d).catch(()=>{});else navigator.clipboard?.writeText(d.url).then(()=>toast('Enlace copiado'))}
const dlg=$('#dlg');
dlg.addEventListener('click',e=>{
  const b=e.target;if(b===dlg||b.closest('[data-close]'))return dlg.close();
  const k=b.closest('[data-k]');if(k){const o=toggleList(k.dataset.k,CUR_T);k.classList.toggle('on',o);toast(o?'Guardada en '+k.textContent:'Quitada de '+k.textContent)}
  const p=b.closest('.pbtn');if(p){const pl=$('#player');pl.innerHTML=`<iframe src="${p.dataset.u}" allowfullscreen allow="autoplay; encrypted-media; picture-in-picture" title="Reproductor"></iframe>`;pl.scrollIntoView({behavior:'smooth',block:'center'})}
  if(b.closest('[data-share]'))share();
});
dlg.addEventListener('change',e=>{
  if(e.target.id==='ss')season(CUR_T.id,+e.target.value);
  if(e.target.dataset.e){const w=LS.get('dv_e',{});e.target.checked?w[e.target.dataset.e]=1:delete w[e.target.dataset.e];LS.set('dv_e',w)}
});
dlg.addEventListener('close',()=>{$('#player')&&($('#player').innerHTML='');if(location.hash.startsWith('#tv-'))history.replaceState(null,'',location.pathname+location.search)});

/* ---------- mi lista ---------- */
let tab='fav';
function renderLista(){
  const items=Object.values(lists()[tab]);
  $('#lgrid').innerHTML=items.map(card).join('');
  $('#lmsg').textContent=items.length?'':'Aún no hay series aquí. Abre una serie y márcala para guardarla.';
  $$('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.t===tab));
}
$('#tabs').onclick=e=>{const b=e.target.closest('button');if(b){tab=b.dataset.t;renderLista()}};

/* ---------- administración ---------- */
async function renderAdmin(){
  const el=$('#v-admin');
  if(sessionStorage.dv_ok!=='1'){
    el.innerHTML=`<form id="pin" class="panel"><h2>Panel de administración</h2><input id="pi" type="password" placeholder="PIN" aria-label="PIN" autocomplete="off"><button>Entrar</button><p class="note">El PIN solo oculta este panel. Lo que se publica depende de quién puede subir archivos a tu repositorio.</p></form>`;
    $('#pin').onsubmit=e=>{e.preventDefault();if($('#pi').value===C.adminPin){sessionStorage.dv_ok='1';renderAdmin()}else toast('PIN incorrecto')};return;
  }
  const cur=await getCur();
  const vl=Object.entries(cur.videos).flatMap(([id,a])=>a.map((v,i)=>`<li>${esc((cur.viral.find(x=>x.id==id)||{name:'Serie '+id}).name)}: ${esc(v.t)}${v.s?` (T${esc(v.s)} E${esc(v.e)})`:''} <button data-vr="${id}:${i}">Quitar</button></li>`)).join('');
  el.innerHTML=`
  <div class="panel"><h2>Virales en TikTok</h2>
    <form id="as"><input id="aq" placeholder="Buscar serie para agregar" aria-label="Buscar serie"><button>Buscar</button></form><ul id="ar"></ul>
    <h3>En la lista (${cur.viral.length})</h3><ul>${cur.viral.map(v=>`<li>${esc(v.name)} <button data-rm="${v.id}">Quitar</button></li>`).join('')||'<li class="note">Vacía: se muestran las populares del momento.</li>'}</ul></div>
  <div class="panel"><h2>Videos oficiales</h2>
    <form id="vf"><select id="vs" aria-label="Serie">${cur.viral.map(v=>`<option value="${v.id}">${esc(v.name)}</option>`).join('')}</select>
    <input id="vt" placeholder="Título (ej. Episodio 1)" required><input id="vu" placeholder="Enlace de YouTube" required>
    <input id="vse" type="number" min="1" placeholder="Temp." style="max-width:90px"><input id="vep" type="number" min="1" placeholder="Ep." style="max-width:90px"><button>Agregar video</button></form>
    <p class="note">Usa solo enlaces de canales oficiales o con permiso del titular.</p><ul>${vl||'<li class="note">Sin videos todavía.</li>'}</ul></div>
  <div class="panel"><h2>Publicar cambios</h2><p>Tus cambios quedan como borrador en este navegador. Descarga el archivo y reemplaza <b>data/curated.json</b> en tu repositorio.</p>
    <form><button type="button" id="ex">Descargar curated.json</button><label class="chip">Importar archivo<input id="im" type="file" accept=".json" hidden></label><button type="button" id="rs">Descartar borrador</button></form></div>`;
  $('#as').onsubmit=async e=>{e.preventDefault();try{const d=await tmdb('/search/tv',{query:$('#aq').value});
    $('#ar').innerHTML=d.results.slice(0,8).map(t=>`<li>${esc(t.name)} (${yr(t.first_air_date)||'s/f'}) <button data-ad="${t.id}" data-n="${esc(t.name)}">Agregar</button></li>`).join('')||'<li>Sin resultados.</li>'}catch(x){toast(x.message)}};
  $('#vf').onsubmit=e=>{e.preventDefault();if(!yt($('#vu').value))return toast('Enlace de YouTube no válido');if(!$('#vs').value)return toast('Primero agrega una serie a la lista');
    const id=$('#vs').value;(cur.videos[id]??=[]).push({t:$('#vt').value,u:$('#vu').value,s:$('#vse').value||undefined,e:$('#vep').value||undefined});saveCur(cur);renderAdmin();toast('Video agregado')};
  $('#ex').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(cur,null,2)],{type:'application/json'}));a.download='curated.json';a.click()};
  $('#im').onchange=async e=>{try{saveCur(JSON.parse(await e.target.files[0].text()));renderAdmin();toast('Archivo importado')}catch{toast('Archivo no válido')}};
  $('#rs').onclick=()=>{localStorage.removeItem('dv_draft');CUR_DATA=null;renderAdmin();loadRow();toast('Borrador descartado')};
  el.onclick=e=>{const b=e.target.closest('button');if(!b)return;
    if(b.dataset.ad){if(!cur.viral.some(v=>v.id==b.dataset.ad))cur.viral.push({id:+b.dataset.ad,name:b.dataset.n});saveCur(cur);renderAdmin();loadRow()}
    if(b.dataset.rm){cur.viral=cur.viral.filter(v=>v.id!=b.dataset.rm);saveCur(cur);renderAdmin();loadRow()}
    if(b.dataset.vr){const[id,i]=b.dataset.vr.split(':');cur.videos[id].splice(+i,1);if(!cur.videos[id].length)delete cur.videos[id];saveCur(cur);renderAdmin()}};
}

/* ---------- rutas e inicio ---------- */
function route(){
  const h=location.hash,v=h==='#lista'?'lista':h==='#admin'?'admin':'home';
  $$('main>section').forEach(s=>s.hidden=s.id!=='v-'+v);
  $$('nav a').forEach(a=>a.toggleAttribute('aria-current',a.dataset.n===v));
  if(v==='lista')renderLista();if(v==='admin')renderAdmin();
  if(h.startsWith('#tv-'))detail(h.slice(4));else if(dlg.open)dlg.close();
}
document.addEventListener('click',e=>{const c=e.target.closest('.card');if(c)location.hash='tv-'+c.dataset.id});
window.addEventListener('hashchange',route);

function init(){
  document.title=C.name+' · Encuentra series y novelas asiáticas';$('#bn').textContent=C.name;
  $('#chips').innerHTML=COUNTRIES.map(([c,n])=>`<button class="chip" data-c="${c}" aria-pressed="${c===''}">${n}</button>`).join('');
  $('#chips').onclick=e=>{const b=e.target.closest('button');if(!b)return;S.country=b.dataset.c;$$('#chips button').forEach(x=>x.setAttribute('aria-pressed',x===b));load(true)};
  const y=new Date().getFullYear();$('#fy').innerHTML='<option value="">Todos los años</option>'+Array.from({length:y-1989},(_,i)=>`<option>${y-i}</option>`).join('');
  tmdb('/genre/tv/list').then(g=>$('#fg').innerHTML='<option value="">Todos los géneros</option>'+g.genres.map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join('')).catch(()=>{$('#fg').innerHTML='<option value="">Todos los géneros</option>'});
  $('#fg').onchange=e=>{S.genre=e.target.value;load(true)};$('#fy').onchange=e=>{S.year=e.target.value;load(true)};$('#fs').onchange=e=>{S.sort=e.target.value;load(true)};
  $('#sf').onsubmit=e=>{e.preventDefault();S.q=$('#q').value.trim();$('#gt').textContent=S.q?`Resultados para “${S.q}”`:'Explorar';load(true)};
  $('#q').oninput=e=>{if(!e.target.value&&S.q){S.q='';$('#gt').textContent='Explorar';load(true)}};
  $('#more').onclick=()=>{S.page++;load()};
  if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});
  route();load(true);loadRow();
}
init();
