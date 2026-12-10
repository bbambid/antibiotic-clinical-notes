/* Presentation-only layer: keeps the canonical article HTML and image markers intact. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const keys = {favorites:'antibiotic-ui-favorites-v1', recent:'antibiotic-ui-recent-v1'};
  const read = key => { try { const v=JSON.parse(localStorage.getItem(key)||'[]'); return Array.isArray(v)?v:[] } catch { return [] } };
  const write = (key,v) => { try { localStorage.setItem(key,JSON.stringify(v)) } catch {} };
  let favorites=read(keys.favorites), recent=read(keys.recent), spectrum=null;
  const profiles=()=>typeof drugProfiles!=='undefined'?drugProfiles:{};
  const displayNames=()=>typeof drugDisplayNames!=='undefined'?drugDisplayNames:{};
  const tabNames=['臨床','薬剤情報','スペクトル','文献'];

  const style=document.createElement('link'); style.rel='stylesheet'; style.href='./ui-refresh.css'; document.head.append(style);
  const search=$('#globalSearch');
  if(search){const card=search.closest('.card'); if(card){card.id='globalSearchCard';}}
  const main=$('main');
  if(!main) return;

  const home=document.createElement('section'); home.id='uiHome'; home.innerHTML='<h2 class="uiSectionTitle">抗菌薬の使い分けノート</h2><div class="uiHomeLinks"><button type="button" data-open-tab="drugs">薬剤別の使い分け　›</button><button type="button" data-open-tab="disease">疾患別の使い分け　›</button></div><h3 class="uiHomeTitle">お気に入り</h3><div id="uiFavorites" class="uiList"></div><h3 class="uiHomeTitle">最近見た項目</h3><div id="uiRecent" class="uiList"></div>';
  const searchCard=$('#globalSearchCard'); if(searchCard) main.insertBefore(home,searchCard); else main.prepend(home);
  const nav=document.createElement('nav'); nav.id='uiBottomNav'; nav.setAttribute('aria-label','メインナビゲーション');
  nav.innerHTML='<div class="uiNavInner"><button data-ui-tab="home" aria-current="page"><span class="uiNavIcon">⌂</span><span>ホーム</span></button><button data-ui-tab="drugs"><span class="uiNavIcon">＋</span><span>薬剤別</span></button><button data-ui-tab="disease"><span class="uiNavIcon">▤</span><span>疾患別</span></button><button data-ui-tab="search"><span class="uiNavIcon">⌕</span><span>検索</span></button></div>';
  document.body.append(nav);

  function showTab(which){
    const homeOn=which==='home'; home.hidden=!homeOn;
    ['drugs','disease','memo','backup','edit','learn'].forEach(id=>{const e=$('#'+id);if(e)e.classList.toggle('hide',which!==id)});
    if(which==='drugs'||which==='disease'){document.querySelector('.tabs button[data-tab="'+which+'"]')?.click()}
    if(which==='search'){home.hidden=true;$('#drugs')?.classList.add('hide');$('#disease')?.classList.add('hide');$('#globalSearch')?.focus()}
    nav.querySelectorAll('button[data-ui-tab]').forEach(b=>b.setAttribute('aria-current',b.dataset.uiTab===which?'page':'false'));
    if(which==='home') renderHome();
  }
  nav.addEventListener('click',e=>{const b=e.target.closest('[data-ui-tab]');if(b)showTab(b.dataset.uiTab)});
  home.addEventListener('click',e=>{const b=e.target.closest('[data-open-tab]');if(b)showTab(b.dataset.openTab)});

  function openItem(kind,key){
    home.hidden=true;
    if(kind==='drug'){
      showTab('drugs');
      const searchInput=$('#drugSearch'); if(searchInput)searchInput.value='';
      if(typeof window.renderDrugList==='function')window.renderDrugList();
      if(typeof window.renderDrugDetail==='function')window.renderDrugDetail(key);
    }else{
      showTab('disease'); const select=$('#diseaseSelect'); if(select){select.value=key;select.dispatchEvent(new Event('change',{bubbles:true}))}
    }
  }
  function renderHome(){
    for(const [id,items,kind] of [['uiFavorites',favorites,'drug'],['uiRecent',recent,null]]){
      const root=$('#'+id);if(!root)continue;root.replaceChildren();
      if(!items.length){const p=document.createElement('p');p.className='small';p.textContent=id==='uiFavorites'?'薬剤詳細の☆から登録できます':'閲覧した薬剤がここに表示されます';root.append(p);continue}
      items.forEach(name=>{const b=document.createElement('button');b.type='button';b.textContent=name;b.onclick=()=>openItem(kind||(profiles()[name]?'drug':'disease'),name);root.append(b)})
    }
  }
  renderHome();

  function specHTML(name){
    if(!spectrum)return '<p class="uiSpecMissing">スペクトル表を読み込み中です。ネットワークに接続して再読み込みしてください。</p>';
    const code=spectrum.profiles[name], values=code&&spectrum.rows[code];
    if(!values)return '<p class="uiSpecMissing">この薬剤は監査用Sanfordマスターに対応する行がなく、スペクトルは<strong>未登録</strong>です。類似薬からの推測補完はしていません。</p>';
    let out='<p class="small">対応行：'+esc(code)+'。これは抗菌活性の参照情報です。国内承認適応・ガイドライン推奨を示すものではありません。</p><div class="uiSpecLegend"><span>++ 強い活性</span><span>+ 活性あり</span><span>± 不確実・臨床的意義に注意</span><span>0 活性なし</span></div><div class="uiSpecTableWrap" tabindex="0" aria-label="菌種別スペクトル表"><table class="uiSpecTable"><thead><tr><th>菌種</th><th>活性評価</th></tr></thead><tbody>';
    let group='';
    spectrum.organisms.forEach((o,i)=>{if(group!==o.group){group=o.group;out+='<tr class="uiGroup"><th colspan="2">'+esc(group)+'</th></tr>'}const v=values[i];out+='<tr><td>'+esc(o.name)+'</td><td class="uiSpecCell" data-v="'+esc(v||'未登録')+'">'+esc(v||'未登録')+'</td></tr>'});
    return out+'</tbody></table></div><p class="small">出典：'+esc(spectrum.source)+'。各菌種・評価は監査用マスターの記号をそのまま表示しています。</p>';
  }
  fetch('./data/sanford-spectrum.json').then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json()}).then(d=>{spectrum=d;document.dispatchEvent(new Event('ui-spectrum-ready'))}).catch(()=>{spectrum=null});

  const originalDetail=window.renderDrugDetail;
  if(typeof originalDetail==='function'){
    window.renderDrugDetail=function(name){
      originalDetail(name);
      const root=$('#drugDetail'), card=root?.firstElementChild, p=profiles()[name];
      if(!card||!p)return;
      const heading=card.querySelector('h2');
      if(heading && !card.querySelector('.uiDrugTabs')){
        const favorite=document.createElement('button'); favorite.type='button';favorite.className='uiFavorite';favorite.setAttribute('aria-label','お気に入り');
        const syncFav=()=>{favorite.textContent=favorites.includes(name)?'★ お気に入り':'☆ お気に入り';favorite.setAttribute('aria-pressed',String(favorites.includes(name)))};
        syncFav();favorite.onclick=()=>{favorites=favorites.includes(name)?favorites.filter(x=>x!==name):[name,...favorites];write(keys.favorites,favorites);syncFav();renderHome()};
        heading.insertAdjacentElement('afterend',favorite);
        recent=[name,...recent.filter(x=>x!==name)].slice(0,8);write(keys.recent,recent);
        const sections=[...card.querySelectorAll('.drugSections>.drugSection')];
        const refs=card.querySelector('.drugSources');
        const edit=card.querySelector('#editClinicalVerdict');
        const panes=tabNames.map((label,i)=>{const pane=document.createElement('section');pane.className='uiDrugPane';pane.dataset.pane=String(i);pane.hidden=i!==0;return pane});
        const strip=document.createElement('div');strip.className='uiDrugTabs';strip.setAttribute('role','tablist');
        tabNames.forEach((label,i)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.setAttribute('role','tab');b.setAttribute('aria-selected',String(i===0));b.onclick=()=>{strip.querySelectorAll('button').forEach((x,j)=>x.setAttribute('aria-selected',String(j===i)));panes.forEach((x,j)=>x.hidden=j!==i)};strip.append(b)});
        const originalSections=card.querySelector('.drugSections');
        const titleOf=e=>e.querySelector('h3,summary')?.textContent?.replace('（タップして展開）','').trim()||'';
        const overview=[],use=[],refsPane=[];
        sections.forEach(s=>{const h=titleOf(s);if(h==='スペクトル・想定菌'){panes[2].append(s)}else if(['使いどころ','選びにくい場面','臨床での使いどころ：病態別一覧'].includes(h)||/病態別|皮膚|副鼻腔|呼吸器|肺炎|ジェニタリウム|中耳炎|歯科で|比較/.test(h)){use.push(s)}else overview.push(s)});
        overview.forEach(s=>panes[/^(PK\/PD|小児|妊婦|授乳|ヒヤリハット)/.test(titleOf(s))?1:0].append(s));use.forEach(s=>panes[0].append(s));
        const verdict=card.querySelector('.clinicalTop');if(verdict)panes[0].prepend(verdict);
        if(originalSections)originalSections.remove();
        panes[2].insertAdjacentHTML('beforeend',specHTML(name));
        const expand=document.createElement('div');expand.className='uiPaneActions';expand.innerHTML='<button type="button" data-expand="open">すべて展開</button><button type="button" data-expand="close">すべて閉じる</button>';
        expand.onclick=e=>{const b=e.target.closest('[data-expand]');if(!b)return;panes[0].querySelectorAll('details').forEach(d=>d.open=b.dataset.expand==='open')};panes[0].prepend(expand);
        panes[2].querySelector('.uiSpecMissing')||null;
        const detailsActions=document.createElement('div');detailsActions.className='uiPaneActions';detailsActions.innerHTML='<button type="button" data-compare="show">別薬と比較</button><select aria-label="比較する薬剤" style="width:auto;max-width:240px;min-height:44px"><option value="">比較する薬剤を選択</option>'+Object.keys(profiles()).filter(k=>k!==name).map(k=>'<option>'+esc(k)+'</option>').join('')+'</select><div class="uiCompare"></div>';
        detailsActions.querySelector('button').onclick=()=>{const other=detailsActions.querySelector('select').value,code=spectrum?.profiles?.[other],vals=code&&spectrum.rows[code],current=spectrum?.profiles?.[name],a=current&&spectrum.rows[current],box=detailsActions.querySelector('.uiCompare');if(!other){box.textContent='薬剤を選択してください';return}if(!spectrum){box.textContent='スペクトルマスター読み込み中';return}if(!a||!vals){box.textContent=!a?name+'：未登録':other+'：未登録';return}let html='<div class="uiSpecTableWrap"><table class="uiSpecTable"><thead><tr><th>菌種</th><th>'+esc(name)+' ('+esc(current)+')</th><th>'+esc(other)+' ('+esc(code)+')</th></tr></thead><tbody>';let grp='';spectrum.organisms.forEach((o,i)=>{if(grp!==o.group){grp=o.group;html+='<tr class="uiGroup"><th colspan="3">'+esc(grp)+'</th></tr>'}html+='<tr><td>'+esc(o.name)+'</td><td class="uiSpecCell" data-v="'+esc(a[i]||'未登録')+'">'+esc(a[i]||'未登録')+'</td><td class="uiSpecCell" data-v="'+esc(vals[i]||'未登録')+'">'+esc(vals[i]||'未登録')+'</td></tr>'});box.innerHTML=html+'</tbody></table></div>'};panes[2].append(detailsActions);
        if(refs){refs.classList.add('uiReferenceDetails');refs.open=true;panes[3].append(refs)}
        if(edit)panes[3].append(edit);
        card.append(strip,...panes);
      } else {
        const strip=card.querySelector('.uiDrugTabs');
        const names=strip?[...strip.children]:[];
        const panes=[...card.querySelectorAll('.uiDrugPane')];
        if(strip&&panes.length){strip.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{strip.querySelectorAll('button').forEach((x,j)=>x.setAttribute('aria-selected',String(j===i)));panes.forEach((x,j)=>x.hidden=j!==i)});const ref=panes[2];if(ref){const old=ref.querySelector('.uiSpecTableWrap');if(!old){const prose=[...ref.querySelectorAll('.drugSection')].find(s=>s.querySelector('h3')?.textContent.trim()==='スペクトル・想定菌');if(prose)prose.insertAdjacentHTML('afterend',specHTML(name));else ref.insertAdjacentHTML('beforeend',specHTML(name))}}}
        recent=[name,...recent.filter(x=>x!==name)].slice(0,8);write(keys.recent,recent);renderHome();
      }
    }
  }

  document.addEventListener('ui-spectrum-ready',()=>{const name=$('#drugDetail h2')?.textContent;if(name){const key=Object.keys(displayNames()).find(k=>displayNames()[k]===name)||name;const pane=$('#drugDetail .uiDrugPane[data-pane="2"]');if(pane&&!pane.querySelector('.uiSpecTableWrap')){const prose=[...pane.querySelectorAll('.drugSection')].find(s=>s.querySelector('h3')?.textContent.trim()==='スペクトル・想定菌');if(prose)prose.insertAdjacentHTML('afterend',specHTML(key));else pane.insertAdjacentHTML('beforeend',specHTML(key))}}});
  document.addEventListener('click',e=>{const a=e.target.closest('a');if(a&&a.href&&a.href.startsWith(location.origin))return;});
  if($('#drugDetail')&&window.drugProfiles){const first=Object.keys(profiles())[0];if(first)window.renderDrugDetail(first)}
  
// Native-style navigation, retaining the original renderers and data.
const drugRoot=$('#drugs'), index=$('#drugIndex');
const heading=drugRoot?.querySelector('h2'); if(heading)heading.textContent='抗菌薬';
const menu=document.createElement('details');menu.className='uiMore';menu.innerHTML='<summary aria-label="その他の機能">•••</summary><div></div>';
for(const [id,label] of [['memo','臨床メモ'],['backup','バックアップ'],['edit','公開本文を編集']]){
 const b=document.createElement('button');b.textContent=label;b.onclick=()=>{menu.open=false;showTab(id);document.querySelector('.tabs button[data-tab="'+id+'"]')?.click();window.scrollTo(0,0)};menu.lastElementChild.append(b);
}
main.prepend(menu);
const icons=['<path d="M3 10 12 3l9 7v10h-6v-6H9v6H3z"/>','<path d="M5 19a5 5 0 0 1 0-7L12 5a5 5 0 0 1 7 7l-7 7a5 5 0 0 1-7 0Z M8 9l7 7"/>','<path d="M8 3v5a4 4 0 0 0 8 0V3 M12 12v3a5 5 0 0 0 10 0v-2"/><circle cx="20" cy="10" r="2"/>','<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>'];
nav.querySelectorAll('.uiNavIcon').forEach((el,i)=>el.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[i]+'</svg>');
let listY=0;
function listMode(){document.body.classList.remove('uiDetailMode');window.scrollTo(0,listY)}
function detailMode(){if(!document.body.classList.contains('uiDetailMode'))listY=window.scrollY;document.body.classList.add('uiDetailMode')}
function decorateList(){
 const list=$('#drugList');if(!list)return;
 list.querySelectorAll('.drugCategory').forEach((b,i)=>{if(b.querySelector('.uiCategoryIcon'))return;const icon=document.createElement('span');icon.className='uiCategoryIcon';icon.style.setProperty('--group-color',['#007aff','#30a49a','#d68a26','#a45ca4','#6678a8','#7958bc'][i%6]);icon.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">'+icons[1]+'</svg>';b.prepend(icon)});
 list.querySelectorAll('.drugPick').forEach(b=>{if(b.querySelector('.uiDrugName'))return;const k=b.dataset.drug, full=displayNames()[k]||k, match=full.match(/^(.+)（([^（）]+)）$/), brand=match&&match[2]!=='注射'?match[2]:k;const sub=match&&match[2]!=='注射'?match[1]:(profiles()[k]?.sub||'');b.replaceChildren();const name=document.createElement('span');name.className='uiDrugName';name.textContent=brand;const info=document.createElement('small');info.textContent=sub+(profiles()[k]?'':' · 準備中');b.append(name,info)});
}
if(index){new MutationObserver(decorateList).observe(index,{childList:true,subtree:true});decorateList()}
const previousDetail=window.renderDrugDetail;
if(typeof previousDetail==='function')window.renderDrugDetail=function(name){previousDetail(name);if(drugRoot?.classList.contains('hide'))return;detailMode();const root=$('#drugDetail');if(root&&!root.querySelector('.uiBack')){const back=document.createElement('button');back.className='uiBack';back.textContent='‹  薬剤一覧';back.onclick=listMode;root.prepend(back)}};
nav.addEventListener('click',()=>{document.body.classList.remove('uiDetailMode');window.scrollTo(0,0)});
document.addEventListener('click',e=>{if(e.target.closest('.tabs [data-tab]')&&!e.target.closest('[data-tab="drugs"]'))document.body.classList.remove('uiDetailMode')});
showTab('drugs');
listMode();
})();
