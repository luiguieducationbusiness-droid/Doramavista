const C=window.CONFIG,API='https://api.themoviedb.org/3',IMG='https://image.tmdb.org/t/p/';
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const LS={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const yr=d=>(d||'').slice(0,4);
const ASIA='KR|CN|TH|JP|PH|TW|HK',ASIA_A=ASIA.split('|');
const COUNTRIES=[['','Todos'],['KR','Corea'],['CN','China'],['TH','Tailandia'],['JP','Japón'],['TW','Taiwán'],['PH','Filipinas']];
const S={country:'',genre:'',year:'',sort:'popularity.desc',q:'',page:1,total:1};
const cache=new Map();
let toastT,CUR_T=null,CUR_DATA=null,CUR_V=[],CUR_EPS=[],CUR_SEASON=1,CUR_ACTIVE_EP=-1,CUR_PROV_HTML='';

async function tmdb(path,p={}){
  if(!C.tmdbKey||C.tmdbKey.startsWith('PEGA'))throw new Error('Falta la clave de TMDB. Pégala en config.js.');
  const u=new URL(API+path);
  u.search=new URLSearchParams({api_key:C.tmdbKey,language:C.lang,...Object.fromEntries(Object.entries(p).filter(([,v])=>v!==''&&v!=null))});
  const k=u.toString();if(cache.has(k))return cache.get(k);
  const r=await fetch(u);if(r.ok===false)throw new Error(r.status===401?'La clave de TMDB no es válida.':'TMDB respondió con error '+r.status);
  const j=await r.json();cache.set(k,j);return j;
}

function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('on'),2200)}
const lists=()=>LS.get('dv_l',{fav:{},pend:{},seen:{}});
function toggleList(k,t){const L=lists();if(L[k][t.id])delete L[k][t.id];else L[k][t.id]={id:t.id,name:t.name,poster_path:t.poster_path,first_air_date:t.first_air_date,vote_average:t.vote_average};LS.set('dv_l',L);return !!L[k][t.id]}
const card=t=>`<button class="card" data-id="${t.id}">${t.poster_path?`<img loading="lazy" src="${IMG}w342${t.poster_path}" alt="">`:`<span class="ph">${esc(t.name)}</span>`}<b>${esc(t.name)}</b><small><span>${yr(t.first_air_date)||'Sin fecha'}</span>${t.vote_average?`<span>★ ${t.vote_average.toFixed(1)}</span>`:''}</small></button>`;

/* ----------解析 de enlaces de video (YouTube, Drive, MP4, Embed) ---------- */
function mediaSrc(u){
  const raw=String(u||'').trim();
  if(!raw)return null;
  try{
    const x=new URL(raw);
    if(/youtube\.com|youtu\.be|youtube-nocookie\.com/.test(x.hostname)){
      const l=x.searchParams.get('list');
      const id=x.searchParams.get('v')||(x.hostname==='youtu.be'?x.pathname.slice(1):'');
      if(id)return{type:'iframe',src:`https://www.youtube-nocookie.com/embed/${id}?autoplay=1${l?'&list='+l:''}`};
      if(l)return{type:'iframe',src:`https://www.youtube-nocookie.com/embed/videoseries?list=${l}&autoplay=1`};
      const m=x.pathname.match(/\/(embed|shorts)\/([\w-]+)/);
      if(m)return{type:'iframe',src:`https://www.youtube-nocookie.com/embed/${m[2]}?autoplay=1`};
      return null;
    }
    if(x.hostname.includes('drive.google.com')){
      const gm=x.pathname.match(/\/file\/d\/([\w-]+)/);
      if(gm)return{type:'iframe',src:`https://drive.google.com/file/d/${gm[1]}/preview`};
    }
    if(/\.(mp4|webm|ogg|m3u8)(\?.*)?$/i.test(x.pathname)){
      return{type:'video',src:raw};
    }
    if(/^https?:$/i.test(x.protocol)){
      return{type:'iframe',src:raw};
    }
  }catch{}
  return null;
}

/* ---------- datos curados (virales y episodios/videos) ---------- */
async function getCur(){
  if(CUR_DATA)return CUR_DATA;
  const d=LS.get('dv_draft',null);
  CUR_DATA=d||await fetch('data/curated.json').then(r=>r.json()).catch(()=>({viral:[],videos:{},titles:{}}));
  CUR_DATA.viral??=[];CUR_DATA.videos??={};CUR_DATA.titles??={};return CUR_DATA;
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

/* ---------- detalle y reproductor de episodios ---------- */
async function detail(id){
  const dlg=$('#dlg');dlg.innerHTML='<p class="pad">Cargando…</p>';if(!dlg.open)dlg.showModal();
  CUR_ACTIVE_EP=-1;
  try{
    const [t,cur]=await Promise.all([tmdb('/tv/'+id,{append_to_response:'credits,videos,watch/providers',include_video_language:'es,en,null'}),getCur()]);
    CUR_T=t;
    const pr=(t['watch/providers']?.results||{})[C.region]||{};
    const lg=(a,l)=>a?.length?`<p class="prov"><span>${l}</span>${a.map(p=>`<img src="${IMG}w92${p.logo_path}" alt="${esc(p.provider_name)}" title="${esc(p.provider_name)}">`).join('')}</p>`:'';
    const vids=(cur.videos[id]||[]).map(v=>({...v,m_:mediaSrc(v.u)})).filter(v=>v.m_);
    const generalVids=vids.filter(v=>!v.s&&!v.e);
    const tr=(t.videos?.results||[]).filter(v=>v.site==='YouTube'&&/Trailer|Teaser/.test(v.type)).slice(0,3);
    const L=lists(),on=k=>L[k][id]?' on':'';
    const pb=(m,l)=>`<button class="pbtn" data-src="${esc(m.src)}" data-type="${esc(m.type)}" data-title="${esc(l)}">▶ ${esc(l)}</button>`;
    const seasons=(t.seasons||[]).filter(s=>s.season_number>0);
    const hasProv=pr.flatrate?.length||pr.rent?.length||pr.buy?.length;
    CUR_PROV_HTML=hasProv?lg(pr.flatrate,'Suscripción')+lg(pr.rent,'Alquiler')+lg(pr.buy,'Compra')+(pr.link?`<p><a href="${esc(pr.link)}" target="_blank" rel="noopener">Ver todas las opciones</a></p>`:''):'<p class="note">No hay plataformas registradas para tu país. Prueba en YouTube o en la app de la plataforma original.</p>';

    dlg.innerHTML=`
    <div class="dh" ${t.backdrop_path?`style="background-image:url(${IMG}w780${t.backdrop_path})"`:''}><button class="x" data-close aria-label="Cerrar">×</button></div>
    <div class="db">${t.poster_path?`<img class="pos" src="${IMG}w342${t.poster_path}" alt="Póster de ${esc(t.name)}">`:'<div class="pos"></div>'}
      <div><h2>${esc(t.name)}</h2>
      <p class="meta"><span>${yr(t.first_air_date)}</span><span>${esc((t.origin_country||[]).join(', '))}</span><span>${t.number_of_seasons||0} temp.</span><span>${t.number_of_episodes||0} episodios</span>${t.vote_average?`<span>★ ${t.vote_average.toFixed(1)}</span>`:''}</p>
      <p class="meta">${(t.genres||[]).map(g=>esc(g.name)).join(', ')}</p>
      <div class="acts"><button class="chip${on('fav')}" data-k="fav">Favorita</button><button class="chip${on('pend')}" data-k="pend">Por ver</button><button class="chip${on('seen')}" data-k="seen">Vista</button><button class="chip" data-share>Compartir</button></div></div></div>
    <div class="sec"><p>${esc(t.overview)||'Aún no hay sinopsis en español para esta serie.'}</p>
      <div id="player" aria-live="polite"></div>
      ${generalVids.length||tr.length?`<h3>Tráilers y extras</h3><div class="trailers">${generalVids.map(v=>pb(v.m_,v.t)).join('')}${tr.map(v=>pb({type:'iframe',src:'https://www.youtube-nocookie.com/embed/'+v.key+'?autoplay=1'},v.name||'Tráiler')).join('')}</div>`:''}
      ${seasons.length?`<div class="ep-head"><h3>Episodios</h3><select id="ss" aria-label="Temporada">${seasons.map(s=>`<option value="${s.season_number}">Temporada ${s.season_number} (${s.episode_count||'?'} ep.)</option>`).join('')}</select></div><div id="eps" class="ep-list"></div>`:''}
      <h3>Dónde verla en ${esc(C.region)}</h3>
      ${CUR_PROV_HTML}
      <p><a href="https://www.youtube.com/results?search_query=${encodeURIComponent(t.name+' capítulos completos')}" target="_blank" rel="noopener">Buscar capítulos en YouTube</a></p>
      ${t.credits?.cast?.length?`<h3>Reparto</h3><p class="note">${t.credits.cast.slice(0,10).map(c=>esc(c.name)).join(', ')}</p>`:''}
    </div>`;
    CUR_V=vids;
    if(seasons.length)season(id,seasons[0].season_number);
  }catch(e){dlg.innerHTML=`<div class="pad"><p>${esc(e.message)}</p><button class="chip" data-close>Cerrar</button></div>`}
}

async function season(id,n){
  const list=$('#eps');
  list.innerHTML='<p class="note">Cargando episodios…</p>';
  CUR_SEASON=n;CUR_ACTIVE_EP=-1;
  try{
    const s=await tmdb(`/tv/${id}/season/${n}`),w=LS.get('dv_e',{});
    CUR_EPS=s.episodes||[];
    if(!CUR_EPS.length){list.innerHTML='<p class="note">Sin episodios cargados para esta temporada.</p>';return}
    list.innerHTML=CUR_EPS.map((e,idx)=>{
      const k=`${id}:${n}:${e.episode_number}`;
      const v=CUR_V.find(x=>+x.s===n&&+x.e===e.episode_number);
      const thumb=e.still_path?`${IMG}w300${e.still_path}`:(CUR_T.backdrop_path?`${IMG}w300${CUR_T.backdrop_path}`:'');
      return`<article class="ep-card${v?' has-vid':''}" data-ep-idx="${idx}">
        <div class="ep-thumb" role="button" tabindex="0" aria-label="Ver episodio ${e.episode_number}: ${esc(e.name)}">
          ${thumb?`<img loading="lazy" src="${thumb}" alt="">`:`<span class="ep-noimg">E${e.episode_number}</span>`}
          <span class="ep-play-badge">${v?'▶ Ver episodio':'Ver ficha'}</span>
          ${e.runtime?`<span class="ep-dur">${e.runtime} min</span>`:''}
        </div>
        <div class="ep-body" role="button" tabindex="0">
          <div class="ep-top">
            <h4>${e.episode_number}. ${esc(e.name)}</h4>
            <label class="ep-chk" title="Marcar como visto"><input type="checkbox" data-e="${k}"${w[k]?' checked':''}><span>Visto</span></label>
          </div>
          <p class="ep-meta">${e.air_date?`<span>${esc(e.air_date)}</span>`:''}${e.vote_average?`<span>★ ${e.vote_average.toFixed(1)}</span>`:''}${v?`<span class="ep-tag-ok">● Disponible aquí</span>`:''}</p>
          <p class="ep-ov">${esc(e.overview)||'Sin sinopsis disponible para este episodio.'}</p>
        </div>
      </article>`;
    }).join('');
  }catch(e){list.innerHTML='<p class="note">'+esc(e.message)+'</p>'}
}

function playEpisode(idx){
  const ep=CUR_EPS[idx];
  if(!ep||!CUR_T)return;
  CUR_ACTIVE_EP=idx;
  $$('.ep-card').forEach((el,i)=>el.classList.toggle('active',i===idx));

  const id=CUR_T.id,n=CUR_SEASON,num=ep.episode_number;
  const k=`${id}:${n}:${num}`;
  const w=LS.get('dv_e',{});
  const isSeen=!!w[k];
  const v=CUR_V.find(x=>+x.s===n&&+x.e===num);
  const pl=$('#player');
  const heroImg=ep.still_path?`${IMG}w780${ep.still_path}`:(CUR_T.backdrop_path?`${IMG}w780${CUR_T.backdrop_path}`:'');
  const isAdmin=sessionStorage.dv_ok==='1';

  let screenHTML='';
  if(v&&v.m_){
    screenHTML=v.m_.type==='video'
      ?`<video src="${esc(v.m_.src)}" controls autoplay playsinline></video>`
      :`<iframe src="${esc(v.m_.src)}" allowfullscreen allow="autoplay; encrypted-media; picture-in-picture; fullscreen" title="T${n} E${num} - ${esc(ep.name)}"></iframe>`;
  }else{
    const ytQuery=encodeURIComponent(`${CUR_T.name} temporada ${n} episodio ${num} español`);
    screenHTML=`<div class="ep-empty-player" ${heroImg?`style="background-image:linear-gradient(rgba(20,17,42,.78),rgba(20,17,42,.95)),url(${heroImg})"`:''}>
      <p class="ep-empty-title">Episodio ${num}: ${esc(ep.name)}</p>
      <p class="note">Aún no hay un reproductor directo vinculado para este episodio.</p>
      <div class="ep-empty-acts">
        <a class="pbtn" href="https://www.youtube.com/results?search_query=${ytQuery}" target="_blank" rel="noopener">Buscar T${n} E${num} en YouTube</a>
      </div>
      ${isAdmin?`<form id="quick-ep-form" class="quick-ep-form">
        <input id="quick-ep-url" type="url" placeholder="Admin: pega enlace de YouTube, Drive, Embed o .mp4 para T${n} E${num}" required>
        <button type="submit" class="pbtn">Guardar y reproducir</button>
      </form>`:''}
    </div>`;
  }

  pl.innerHTML=`<div class="player-box">
    <div class="player-bar">
      <div><span class="player-badge">Temporada ${n} · Episodio ${num}</span><strong>${esc(ep.name)}</strong></div>
      <button class="chip" data-close-player aria-label="Cerrar reproductor">Cerrar ✕</button>
    </div>
    ${screenHTML}
    <div class="player-foot">
      <p class="ep-ov">${esc(ep.overview)||'Sin sinopsis disponible para este episodio.'}</p>
      <div class="player-nav">
        <button class="chip${isSeen?' on':''}" data-toggle-ep="${k}">${isSeen?'✓ Visto':'Marcar como visto'}</button>
        <div class="player-steps">
          ${idx>0?`<button class="pbtn" data-go-ep="${idx-1}">← Anterior</button>`:''}
          ${idx+1<CUR_EPS.length?`<button class="pbtn" data-go-ep="${idx+1}">Siguiente episodio →</button>`:''}
        </div>
      </div>
    </div>
  </div>`;

  const qForm=$('#quick-ep-form');
  if(qForm){
    qForm.onsubmit=async ev=>{
      ev.preventDefault();
      const urlVal=$('#quick-ep-url').value.trim();
      const parsed=mediaSrc(urlVal);
      if(!parsed)return toast('Enlace de video no válido');
      const cur=await getCur();
      cur.titles[id]=CUR_T.name;
      (cur.videos[id]??=[]).push({t:`Episodio ${num}`,u:urlVal,s:String(n),e:String(num)});
      saveCur(cur);
      CUR_V=(cur.videos[id]||[]).map(item=>({...item,m_:mediaSrc(item.u)})).filter(item=>item.m_);
      await season(id,n);
      playEpisode(idx);
      toast('Episodio vinculado (recuerda exportar curated.json en Admin)');
    };
  }
  pl.scrollIntoView({behavior:'smooth',block:'nearest'});
}

function playGeneric(src,type,title){
  const pl=$('#player');
  CUR_ACTIVE_EP=-1;
  $$('.ep-card').forEach(el=>el.classList.remove('active'));
  const mediaHTML=type==='video'
    ?`<video src="${esc(src)}" controls autoplay playsinline></video>`
    :`<iframe src="${esc(src)}" allowfullscreen allow="autoplay; encrypted-media; picture-in-picture; fullscreen" title="${esc(title)}"></iframe>`;
  pl.innerHTML=`<div class="player-box">
    <div class="player-bar">
      <div><span class="player-badge">Reproduciendo</span><strong>${esc(title)}</strong></div>
      <button class="chip" data-close-player aria-label="Cerrar reproductor">Cerrar ✕</button>
    </div>
    ${mediaHTML}
  </div>`;
  pl.scrollIntoView({behavior:'smooth',block:'nearest'});
}

function share(){const d={title:CUR_T.name,url:location.href};if(navigator.share)navigator.share(d).catch(()=>{});else navigator.clipboard?.writeText(d.url).then(()=>toast('Enlace copiado'))}

const dlg=$('#dlg');
dlg.addEventListener('click',e=>{
  const b=e.target;
  if(b===dlg||b.closest('[data-close]'))return dlg.close();
  if(b.closest('[data-close-player]')){$('#player').innerHTML='';CUR_ACTIVE_EP=-1;$$('.ep-card').forEach(el=>el.classList.remove('active'));return}
  const k=b.closest('[data-k]');if(k){const o=toggleList(k.dataset.k,CUR_T);k.classList.toggle('on',o);toast(o?'Guardada en '+k.textContent:'Quitada de '+k.textContent);return}
  const goEp=b.closest('[data-go-ep]');if(goEp){playEpisode(+goEp.dataset.goEp);return}
  const togEp=b.closest('[data-toggle-ep]');
  if(togEp){
    const key=togEp.dataset.toggleEp,w=LS.get('dv_e',{});
    if(w[key])delete w[key];else w[key]=1;
    LS.set('dv_e',w);
    const on=!!w[key];
    togEp.classList.toggle('on',on);
    togEp.textContent=on?'✓ Visto':'Marcar como visto';
    const chk=dlg.querySelector(`input[data-e="${CSS.escape(key)}"]`);
    if(chk)chk.checked=on;
    return;
  }
  const p=b.closest('.pbtn[data-src]');if(p){playGeneric(p.dataset.src,p.dataset.type,p.dataset.title);return}
  if(b.closest('[data-share]')){share();return}
  if(b.closest('.ep-chk'))return;
  const epCard=b.closest('.ep-card[data-ep-idx]');
  if(epCard)playEpisode(+epCard.dataset.epIdx);
});

dlg.addEventListener('keydown',e=>{
  if((e.key==='Enter'||e.key===' ')&&e.target.closest('.ep-card[data-ep-idx]')&&!e.target.closest('input')){
    e.preventDefault();
    playEpisode(+e.target.closest('.ep-card[data-ep-idx]').dataset.epIdx);
  }
});

dlg.addEventListener('change',e=>{
  if(e.target.id==='ss')season(CUR_T.id,+e.target.value);
  if(e.target.dataset.e){
    const key=e.target.dataset.e,w=LS.get('dv_e',{});
    e.target.checked?w[key]=1:delete w[key];
    LS.set('dv_e',w);
    const btn=dlg.querySelector(`[data-toggle-ep="${CSS.escape(key)}"]`);
    if(btn){btn.classList.toggle('on',e.target.checked);btn.textContent=e.target.checked?'✓ Visto':'Marcar como visto'}
  }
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
let ADMIN_EXTRA_SERIES=null;
async function renderAdmin(){
  const el=$('#v-admin');
  if(sessionStorage.dv_ok!=='1'){
    el.innerHTML=`<form id="pin" class="panel"><h2>Panel de administración</h2><input id="pi" type="password" placeholder="PIN" aria-label="PIN" autocomplete="off"><button>Entrar</button><p class="note">El PIN solo oculta este panel. Lo que se publica depende de quién puede subir archivos a tu repositorio.</p></form>`;
    $('#pin').onsubmit=e=>{e.preventDefault();if($('#pi').value===C.adminPin){sessionStorage.dv_ok='1';renderAdmin()}else toast('PIN incorrecto')};return;
  }
  const cur=await getCur();
  const seriesMap=new Map();
  cur.viral.forEach(v=>seriesMap.set(String(v.id),v.name));
  Object.keys(cur.videos).forEach(id=>{if(!seriesMap.has(String(id)))seriesMap.set(String(id),cur.titles[id]||('Serie #'+id))});
  if(ADMIN_EXTRA_SERIES)seriesMap.set(String(ADMIN_EXTRA_SERIES.id),ADMIN_EXTRA_SERIES.name);

  const seriesOptions=[...seriesMap.entries()].map(([id,name])=>`<option value="${id}"${ADMIN_EXTRA_SERIES&&String(ADMIN_EXTRA_SERIES.id)===id?' selected':''}>${esc(name)}</option>`).join('');
  const vl=Object.entries(cur.videos).flatMap(([id,a])=>a.map((v,i)=>{
    const sName=seriesMap.get(String(id))||('Serie '+id);
    return`<li><b>${esc(sName)}</b>: ${esc(v.t)}${v.s?` (T${esc(v.s)} E${esc(v.e)})`:''} <button data-vr="${id}:${i}">Quitar</button></li>`;
  })).join('');

  el.innerHTML=`
  <div class="panel"><h2>Virales en TikTok</h2>
    <form id="as"><input id="aq" placeholder="Buscar serie para agregar a virales" aria-label="Buscar serie"><button>Buscar</button></form><ul id="ar"></ul>
    <h3>En la lista (${cur.viral.length})</h3><ul>${cur.viral.map(v=>`<li>${esc(v.name)} <button data-rm="${v.id}">Quitar</button></li>`).join('')||'<li class="note">Vacía: se muestran las populares del momento.</li>'}</ul></div>

  <div class="panel"><h2>Episodios y videos integrados</h2>
    <form id="vs-search"><input id="vsq" placeholder="Buscar cualquier serie en TMDB para vincular episodios" aria-label="Buscar serie para episodios"><button>Buscar serie</button></form>
    <ul id="vs-res"></ul>
    <form id="vf">
      <select id="vs" aria-label="Serie">${seriesOptions||'<option value="">Busca una serie arriba primero</option>'}</select>
      <input id="vse" type="number" min="1" placeholder="Temp." style="max-width:85px">
      <input id="vep" type="number" min="1" placeholder="Ep." style="max-width:85px">
      <input id="vt" placeholder="Título (opcional, ej. Episodio 1)">
      <input id="vu" placeholder="URL: YouTube, Google Drive, .mp4 o Embed" required>
      <button>Agregar episodio / video</button>
    </form>
    <p class="note">Soporta enlaces de YouTube, Google Drive, archivos .mp4/.m3u8 o URLs embebibles. Usa solo enlaces autorizados.</p>
    <ul>${vl||'<li class="note">Sin episodios o videos vinculados todavía.</li>'}</ul>
  </div>

  <div class="panel"><h2>Publicar cambios</h2><p>Tus cambios quedan como borrador en este navegador. Descarga el archivo y reemplaza <b>data/curated.json</b> en tu repositorio.</p>
    <form><button type="button" id="ex">Descargar curated.json</button><label class="chip">Importar archivo<input id="im" type="file" accept=".json" hidden></label><button type="button" id="rs">Descartar borrador</button></form></div>`;

  $('#as').onsubmit=async e=>{e.preventDefault();try{const d=await tmdb('/search/tv',{query:$('#aq').value});
    $('#ar').innerHTML=d.results.slice(0,8).map(t=>`<li>${esc(t.name)} (${yr(t.first_air_date)||'s/f'}) <button data-ad="${t.id}" data-n="${esc(t.name)}">Agregar</button></li>`).join('')||'<li>Sin resultados.</li>'}catch(x){toast(x.message)}};

  $('#vs-search').onsubmit=async e=>{e.preventDefault();try{const d=await tmdb('/search/tv',{query:$('#vsq').value});
    $('#vs-res').innerHTML=d.results.slice(0,6).map(t=>`<li>${esc(t.name)} (${yr(t.first_air_date)||'s/f'}) <button data-pick="${t.id}" data-n="${esc(t.name)}">Seleccionar</button></li>`).join('')||'<li>Sin resultados.</li>'}catch(x){toast(x.message)}};

  $('#vf').onsubmit=e=>{
    e.preventDefault();
    const id=$('#vs').value;
    if(!id)return toast('Primero selecciona o busca una serie');
    if(!mediaSrc($('#vu').value))return toast('URL de video no válida');
    const sName=$('#vs').selectedOptions[0]?.textContent||'';
    if(sName)cur.titles[id]=sName;
    const epNum=$('#vep').value;
    const title=$('#vt').value.trim()||(epNum?`Episodio ${epNum}`:'Video');
    (cur.videos[id]??=[]).push({t:title,u:$('#vu').value.trim(),s:$('#vse').value||undefined,e:epNum||undefined});
    saveCur(cur);renderAdmin();toast('Episodio / video agregado');
  };

  $('#ex').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(cur,null,2)],{type:'application/json'}));a.download='curated.json';a.click()};
  $('#im').onchange=async e=>{try{saveCur(JSON.parse(await e.target.files[0].text()));renderAdmin();toast('Archivo importado')}catch{toast('Archivo no válido')}};
  $('#rs').onclick=()=>{localStorage.removeItem('dv_draft');CUR_DATA=null;ADMIN_EXTRA_SERIES=null;renderAdmin();loadRow();toast('Borrador descartado')};

  el.onclick=e=>{const b=e.target.closest('button');if(!b)return;
    if(b.dataset.pick){ADMIN_EXTRA_SERIES={id:+b.dataset.pick,name:b.dataset.n};cur.titles[b.dataset.pick]=b.dataset.n;saveCur(cur);renderAdmin();toast('Serie seleccionada')}
    if(b.dataset.ad){if(!cur.viral.some(v=>v.id==b.dataset.ad))cur.viral.push({id:+b.dataset.ad,name:b.dataset.n});cur.titles[b.dataset.ad]=b.dataset.n;saveCur(cur);renderAdmin();loadRow()}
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