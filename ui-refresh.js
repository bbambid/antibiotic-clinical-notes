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
  const tabNames=['臨床','スペクトル','薬剤情報','文献'];

  const style=$('#uiRefreshStylesheet')||document.createElement('link'); if(!style.isConnected){style.rel='stylesheet';style.href='./ui-refresh.css';document.head.append(style);}
  const contentStatus=$('#contentStatus');
  const search=$('#globalSearch');
  if(search){const card=search.closest('.card'); if(card){card.id='globalSearchCard';}}
  const main=$('main');
  if(!main) return;

  // Keep the global refresh action available while reducing the tall legacy header.
  const searchCard=$('#globalSearchCard');
  if(searchCard){
    const toolbar=document.createElement('div');toolbar.className='uiGlobalSearchToolbar';
    const label=searchCard.querySelector('label[for="globalSearch"]');
    const refresh=$('#checkLatestVersion'),refreshStatus=$('#latestVersionStatus'),oldRefreshWrap=$('#checkLatestVersion')?.parentElement;
    if(label)toolbar.append(label);
    if(refresh){refresh.textContent='本文を更新';refresh.setAttribute('aria-label','最新の本文を読み込む');toolbar.append(refresh)}
    const feedback=document.createElement('div');feedback.className='uiRefreshFeedback';
    if(refreshStatus){refreshStatus.classList.add('uiRefreshStatus');feedback.append(refreshStatus)}
    
    searchCard.prepend(toolbar);if(refreshStatus)toolbar.after(feedback);
    if(oldRefreshWrap&&oldRefreshWrap!==toolbar&&!searchCard.contains(oldRefreshWrap))oldRefreshWrap.remove();
  }
  const buildStamp=[...main.children].find(e=>e.matches('.small'));
  if(buildStamp)buildStamp.classList.add('uiBuildStamp');
  if(contentStatus||buildStamp){const statusLine=document.createElement('div');statusLine.className='uiGlobalStatusLine';if(contentStatus){contentStatus.classList.add('uiContentStatus');statusLine.append(contentStatus)}if(buildStamp)statusLine.append(buildStamp);searchCard?.querySelector('#globalSearch')?.after(statusLine)}

  const home=document.createElement('section'); home.id='uiHome'; home.innerHTML='<h2 class="uiSectionTitle">抗菌薬の使い分けノート</h2><div class="uiHomeLinks"><button type="button" data-open-tab="drugs">薬剤別の使い分け　›</button><button type="button" data-open-tab="disease">疾患別の使い分け　›</button></div><h3 class="uiHomeTitle">お気に入り</h3><div id="uiFavorites" class="uiList"></div><h3 class="uiHomeTitle">最近見た項目</h3><div id="uiRecent" class="uiList"></div>';
  if(searchCard) main.insertBefore(searchCard,main.firstElementChild); main.insertBefore(home,searchCard?.nextSibling||main.firstElementChild);
  const nav=document.createElement('nav'); nav.id='uiBottomNav'; nav.setAttribute('aria-label','メインナビゲーション');
  nav.innerHTML='<div class="uiNavInner"><button data-ui-tab="home" aria-current="page"><span class="uiNavIcon">⌂</span><span>ホーム</span></button><button data-ui-tab="drugs"><span class="uiNavIcon">＋</span><span>薬剤別</span></button><button data-ui-tab="disease"><span class="uiNavIcon">▤</span><span>疾患別</span></button><button data-ui-tab="saved"><span class="uiNavIcon">☆</span><span>保存</span></button></div>';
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

  // A scannable disease index uses the existing select values and article renderer.
  const diseaseSelect=$('#diseaseSelect'),diseaseArticle=$('#diseaseArticle');
  if(diseaseSelect&&diseaseArticle){
    const categoryByValue={mycoplasma:'呼吸器',pneumonia:'呼吸器',otitis:'耳鼻科',sinusitis:'耳鼻科',cellulitis:'皮膚・軟部組織',folliculitis:'皮膚・軟部組織',acne:'皮膚・軟部組織',cystitis:'尿路',cholecystitis:'胆道',dental:'歯科',bite:'咬傷',implant:'人工物感染'};
    const diseaseBrowse=document.createElement('section');diseaseBrowse.id='uiDiseaseBrowse';
    diseaseBrowse.setAttribute('aria-label','疾患を選ぶ');
    diseaseBrowse.innerHTML='<div class="uiDiseaseBrowseHead"><h2>疾患から探す</h2><span class="uiDiseaseCount"></span></div><p class="uiDiseaseHint">疾患を選ぶと、薬剤の立ち位置と根拠を表示します。</p><div class="uiDiseaseGroups"></div>';
    const groupRoot=diseaseBrowse.querySelector('.uiDiseaseGroups');
    const options=[...diseaseSelect.options];
    diseaseBrowse.querySelector('.uiDiseaseCount').textContent='収録 '+options.length+' 疾患';
    groupRoot.className='uiDiseaseGroupList';
    groupRoot.innerHTML=options.map(o=>'<button type="button" class="uiDiseaseChoice" data-disease="'+esc(o.value)+'" aria-pressed="'+String(o.value===diseaseSelect.value)+'"><span class="uiDiseaseChoiceText"><small>'+esc(categoryByValue[o.value]||'その他の疾患')+'</small><strong>'+esc(o.textContent.trim())+'</strong></span><span class="uiChevron" aria-hidden="true">›</span></button>').join('');
    const diseaseHeading=diseaseSelect.closest('.card')?.querySelector(':scope > h2');
    if(diseaseHeading)diseaseHeading.textContent='疾患別の使い分け';
    const diseaseLabel=diseaseSelect.previousElementSibling;
    if(diseaseLabel?.tagName==='LABEL')diseaseLabel.hidden=true;
    diseaseSelect.hidden=true;
    diseaseSelect.before(diseaseBrowse);
    const syncDiseaseChoices=()=>diseaseBrowse.querySelectorAll('[data-disease]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.disease===diseaseSelect.value)));
    diseaseBrowse.addEventListener('click',e=>{const b=e.target.closest('[data-disease]');if(!b)return;diseaseSelect.value=b.dataset.disease;diseaseSelect.dispatchEvent(new Event('change',{bubbles:true}));syncDiseaseChoices();requestAnimationFrame(()=>{const articleTop=diseaseArticle.getBoundingClientRect().top;const searchBar=document.querySelector('#globalSearchCard');const stickyBottom=searchBar&&getComputedStyle(searchBar).position==='sticky'?searchBar.getBoundingClientRect().bottom:0;const top=Math.max(0,window.scrollY+articleTop-stickyBottom-12);window.scrollTo({top,behavior:'smooth'})})});
    diseaseSelect.addEventListener('change',syncDiseaseChoices);
  }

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

  function organizeDrugInfo(name){
    const root=$('#drugDetail'), pane=root?.querySelector('.uiDrugPane[data-pane="2"]');
    if(!pane)return false;
    const sections=[...pane.querySelectorAll('.drugSection')];
    const pk=sections.find(s=>titleOfSection(s).startsWith('PK/PD'));
    const headingName=$('#drugDetail h2')?.textContent?.trim()||'';
    const displayKey=Object.keys(displayNames()).find(k=>displayNames()[k]===headingName)||'';
    const targets=[...new Set([name,headingName,displayKey].filter(Boolean))];
    const allImageItems=window.clinicalImageItemsForTarget?.('')||[];
    const todayItems=allImageItems.filter(i=>i.caption.startsWith('今日の治療薬WEB：')&&(targets.some(key=>i.target==='drug:'+key||i.caption.includes(key))));
    for(const item of todayItems){
      let figure=pane.querySelector('.clinical-image[data-clinical-image="'+item.id+'"]');
      if(!figure){
        const html=window.clinicalImageMarkup?.(item.id)||'';
        if(html.includes('未登録または読み込み中')){if(!pane.dataset.uiTodayPending){pane.dataset.uiTodayPending='1';setTimeout(()=>{delete pane.dataset.uiTodayPending;organizeDrugInfo(name)},250)}continue}
        const holder=document.createElement('div');holder.innerHTML=html;figure=holder.firstElementChild;
      }
      if(!figure)continue;
      figure.querySelectorAll('details').forEach(d=>d.open=true);
      if(!figure.querySelector('.uiTodayEvidenceTitle')){const h=document.createElement('h3');h.className='uiTodayEvidenceTitle';h.textContent='【今日の治療薬WEB：妊娠・授乳表示】';figure.prepend(h)}
      if(pk)pk.after(figure);else pane.prepend(figure);
    }
    const defs=[['pregnancy','妊娠カテゴリーの定義（タップして展開）',['adec','br-compat','br-risk','br-contra','br-nd']],['lactation','授乳カテゴリーの定義（タップして展開）',['hale-lactation']]];
    if(!todayItems.length){const tries=Number(pane.dataset.uiTodayAttempts||0);if(tries<20&&!pane.dataset.uiTodayPending){pane.dataset.uiTodayPending='1';pane.dataset.uiTodayAttempts=String(tries+1);setTimeout(()=>{delete pane.dataset.uiTodayPending;organizeDrugInfo(name)},250)}}else delete pane.dataset.uiTodayAttempts;
    for(const [key,label,ids] of defs){
      if(pane.querySelector('[data-ui-definition="'+key+'"]'))continue;
      const box=document.createElement('details');box.className='uiCategoryDefinition';box.dataset.uiDefinition=key;
      const summary=document.createElement('summary');summary.textContent=label;box.append(summary);
      let waiting=false;
      for(const id of ids){
        const html=window.clinicalImageMarkup?.(id)||'';
        if(html.includes('未登録または読み込み中')){waiting=true;continue}
        if(html)box.insertAdjacentHTML('beforeend',html);
      }
      if(box.children.length>1)pane.append(box);
      else if(waiting&&!pane.dataset.uiDefinitionsPending){pane.dataset.uiDefinitionsPending='1';setTimeout(()=>{delete pane.dataset.uiDefinitionsPending;organizeDrugInfo(name)},250)}
    }
    return Boolean(pk);
  }
  function titleOfSection(e){return e.querySelector('h3,summary')?.textContent?.replace('（タップして展開）','').trim()||''}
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
        sections.forEach(s=>{const h=titleOf(s);if(h==='スペクトル・想定菌'){panes[1].append(s)}else if(['使いどころ','選びにくい場面','臨床での使いどころ：病態別一覧'].includes(h)||/病態別|皮膚|副鼻腔|呼吸器|肺炎|ジェニタリウム|中耳炎|歯科で|比較/.test(h)){use.push(s)}else overview.push(s)});
        overview.forEach(s=>panes[/^(PK\/PD|小児|妊婦|授乳|ヒヤリハット)/.test(titleOf(s))?2:0].append(s));use.forEach(s=>panes[0].append(s));
        const verdict=card.querySelector('.clinicalTop');if(verdict)panes[0].prepend(verdict);
        if(originalSections)originalSections.remove();
        panes[1].insertAdjacentHTML('beforeend',specHTML(name));
        const expand=document.createElement('div');expand.className='uiPaneActions';expand.innerHTML='<button type="button" data-expand="open">すべて展開</button><button type="button" data-expand="close">すべて閉じる</button>';
        expand.onclick=e=>{const b=e.target.closest('[data-expand]');if(!b)return;panes[0].querySelectorAll('details').forEach(d=>d.open=b.dataset.expand==='open')};panes[0].prepend(expand);
        panes[1].querySelector('.uiSpecMissing')||null;
        const detailsActions=document.createElement('div');detailsActions.className='uiPaneActions';detailsActions.innerHTML='<button type="button" data-compare="show">別薬と比較</button><select aria-label="比較する薬剤" style="width:auto;max-width:240px;min-height:44px"><option value="">比較する薬剤を選択</option>'+Object.keys(profiles()).filter(k=>k!==name).map(k=>'<option>'+esc(k)+'</option>').join('')+'</select><div class="uiCompare"></div>';
        detailsActions.querySelector('button').onclick=()=>{const other=detailsActions.querySelector('select').value,code=spectrum?.profiles?.[other],vals=code&&spectrum.rows[code],current=spectrum?.profiles?.[name],a=current&&spectrum.rows[current],box=detailsActions.querySelector('.uiCompare');if(!other){box.textContent='薬剤を選択してください';return}if(!spectrum){box.textContent='スペクトルマスター読み込み中';return}if(!a||!vals){box.textContent=!a?name+'：未登録':other+'：未登録';return}let html='<div class="uiSpecTableWrap"><table class="uiSpecTable"><thead><tr><th>菌種</th><th>'+esc(name)+' ('+esc(current)+')</th><th>'+esc(other)+' ('+esc(code)+')</th></tr></thead><tbody>';let grp='';spectrum.organisms.forEach((o,i)=>{if(grp!==o.group){grp=o.group;html+='<tr class="uiGroup"><th colspan="3">'+esc(grp)+'</th></tr>'}html+='<tr><td>'+esc(o.name)+'</td><td class="uiSpecCell" data-v="'+esc(a[i]||'未登録')+'">'+esc(a[i]||'未登録')+'</td><td class="uiSpecCell" data-v="'+esc(vals[i]||'未登録')+'">'+esc(vals[i]||'未登録')+'</td></tr>'});box.innerHTML=html+'</tbody></table></div>'};panes[1].append(detailsActions);
        if(refs){refs.classList.add('uiReferenceDetails');refs.open=true;panes[3].append(refs)}
        if(edit)panes[3].append(edit);
        card.append(strip,...panes);
        setTimeout(()=>organizeDrugInfo(name),0);
      } else {
        const strip=card.querySelector('.uiDrugTabs');
        const names=strip?[...strip.children]:[];
        const panes=[...card.querySelectorAll('.uiDrugPane')];
        if(strip&&panes.length){strip.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{strip.querySelectorAll('button').forEach((x,j)=>x.setAttribute('aria-selected',String(j===i)));panes.forEach((x,j)=>x.hidden=j!==i)});const ref=panes[1];if(ref){const old=ref.querySelector('.uiSpecTableWrap');if(!old){const prose=[...ref.querySelectorAll('.drugSection')].find(s=>s.querySelector('h3')?.textContent.trim()==='スペクトル・想定菌');if(prose)prose.insertAdjacentHTML('afterend',specHTML(name));else ref.insertAdjacentHTML('beforeend',specHTML(name))}}}
        setTimeout(()=>organizeDrugInfo(name),0);
        recent=[name,...recent.filter(x=>x!==name)].slice(0,8);write(keys.recent,recent);renderHome();
      }
    }
  }

  document.addEventListener('clinical-image-catalog-ready',()=>{
    const heading=$('#drugDetail h2')?.textContent;
    const name=Object.keys(displayNames()).find(k=>displayNames()[k]===heading)||heading;
    if(name)organizeDrugInfo(name);
  });
  document.addEventListener('ui-spectrum-ready',()=>{const name=$('#drugDetail h2')?.textContent;if(name){const key=Object.keys(displayNames()).find(k=>displayNames()[k]===name)||name;const pane=$('#drugDetail .uiDrugPane[data-pane="1"]');if(pane&&!pane.querySelector('.uiSpecTableWrap')){const prose=[...pane.querySelectorAll('.drugSection')].find(s=>s.querySelector('h3')?.textContent.trim()==='スペクトル・想定菌');if(prose)prose.insertAdjacentHTML('afterend',specHTML(key));else pane.insertAdjacentHTML('beforeend',specHTML(key))}}});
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
if(typeof previousDetail==='function')window.renderDrugDetail=function(name){previousDetail(name);if(drugRoot?.classList.contains('hide'))return;detailMode();const root=$('#drugDetail'),heading=root?.querySelector('.card h2');if(heading)heading.textContent=genericAndBrand(name).brand;if(root&&!root.querySelector('.uiBack')){const back=document.createElement('button');back.className='uiBack';back.textContent='‹  薬剤一覧';back.onclick=listMode;root.prepend(back)}};
nav.addEventListener('click',()=>{document.body.classList.remove('uiDetailMode');window.scrollTo(0,0)});
document.addEventListener('click',e=>{if(e.target.closest('.tabs [data-tab]')&&!e.target.closest('[data-tab="drugs"]'))document.body.classList.remove('uiDetailMode')});
showTab('drugs');
listMode();

// Reference-driven native-style antibiotic browser. It reads the existing
// groups, display names, and monographs without copying or editing them.
const sourceGroups=typeof groups!=='undefined'?groups:{};
const systemDefinitions=[
 {title:'ペニシリン系',english:'Penicillins',color:'#3184e8',groups:['ペニシリン系']},
 {title:'セフェム系',english:'Cephalosporins',color:'#24a994',groups:['セフェム系']},
 {title:'マクロライド系',english:'Macrolides',color:'#e79a32',groups:['マクロライド系']},
 {title:'ニューキノロン系',english:'Fluoroquinolones',color:'#955ad0',groups:['キノロン系']},
 {title:'テトラサイクリン系',english:'Tetracyclines',color:'#d66b91',groups:['テトラサイクリン系']},
 {title:'リンコマイシン系',english:'Lincosamides',color:'#bd5e7a',groups:['リンコマイシン系']},
 {title:'カルバペネム系',english:'Carbapenems',color:'#536fb1',groups:['カルバペネム系']},
 {title:'ST合剤',english:'Trimethoprim combinations',color:'#8b913e',groups:['ST合剤']},
 {title:'ホスホマイシン系',english:'Fosfomycin',color:'#4e8a9e',groups:['ホスホマイシン系']},
 {title:'ペネム系',english:'Penems',color:'#a36d47',groups:['ペネム系']},
 {title:'その他',english:'Other antibiotics',color:'#8294a2',groups:['その他']},
 {title:'抗結核薬・抗酸菌薬',english:'Antituberculosis & antimycobacterial drugs',color:'#596d79',groups:['抗結核薬・抗酸菌薬']}
];
const drugBrowse=document.createElement('section');drugBrowse.id='uiDrugBrowse';drugBrowse.setAttribute('aria-label','抗菌薬を選ぶ');
drugBrowse.innerHTML='<header class="uiBrowseHeader"><h1>抗菌薬</h1><p>商品名・一般名・略称から探す</p></header><label class="uiSearchBox"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg><input id="uiDrugSearch" type="search" autocomplete="off" placeholder="薬剤名・一般名・略称"><button type="button" aria-label="検索を消去">×</button></label><section class="uiRecentSection"><h2>最近見た薬剤</h2><div id="uiRecentDrugs" class="uiRecentRail"></div></section><section id="uiSystemHome"><h2 class="uiBrowseSectionTitle">薬剤系統から探す</h2><div id="uiSystemList" class="uiGroupedList"></div></section><section id="uiSystemResults" hidden></section>';
if(index)index.before(drugBrowse);
const oldDrugLabel=index?.querySelector('label[for="drugSearch"]');if(oldDrugLabel)oldDrugLabel.hidden=true;
const oldDrugSearch=$('#drugSearch');if(oldDrugSearch)oldDrugSearch.hidden=true;
const oldDrugList=$('#drugList');if(oldDrugList)oldDrugList.hidden=true;
const savedScreen=document.createElement('section');savedScreen.id='uiSavedScreen';savedScreen.hidden=true;savedScreen.innerHTML='<header class="uiBrowseHeader"><h1>保存</h1><p>お気に入りの薬剤</p></header><div id="uiSavedList" class="uiGroupedList"></div>';main.append(savedScreen);
const generationMap={'ケフレックス':'第1世代','オラスポア':'第1世代','セファゾリン（注射）':'第1世代','ケフラール':'第2世代','オラセフ':'第2世代','フロモックス':'第3世代','メイアクト':'第3世代','バナン':'第3世代','セフゾン':'第3世代','セフスパン':'第3世代','トミロン':'第3世代','セフトリアキソン（注射）':'第3世代'};
const iconSvg='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17a4 4 0 0 1 0-5.7l4.3-4.2a4 4 0 0 1 5.7 5.7l-4.2 4.2A4 4 0 0 1 7 17Z"/><path d="m9.3 9.3 5.4 5.4"/></svg>';
function genericAndBrand(key){
 const full=displayNames()[key]||key,p=profiles()[key]||{};
 const sub=String(p.sub||'');
 let abbreviation=(sub.match(/[（(]([A-Z][A-Z0-9+/-]{1,14})[）)]/)||[])[1]||'';
 let generic=sub.split(/[｜|]/)[0].replace(/[（(][A-Z][A-Z0-9+/-]{1,14}[）)]/,'').trim();
 if(!generic){const match=full.match(/^(.+?)（([^（）]+)）$/);generic=match&&match[2]!=='注射'?match[1]:key.replace(/（注射）$/,'')}
 const brandMatch=full.match(/（([^（）]+)）$/),brand=brandMatch&&brandMatch[1]!=='注射'?brandMatch[1]:key.replace(/（注射）$/,'');
 if(!abbreviation){const m=sub.match(/\b([A-Z]{2,}(?:-[A-Z0-9]+)?)\b/);abbreviation=m?.[1]||''}
 return {brand,generic,abbreviation,preparation:key.endsWith('（注射）')?'注射':''};
}
function allKeysForSystem(def){return [...new Set(def.groups.flatMap(g=>sourceGroups[g]||[]))]}
function drugRow(key){const info=genericAndBrand(key),ready=!!profiles()[key];return '<button type="button" class="uiDrugRow" data-ui-drug="'+esc(key)+'"><span class="uiDrugRowText"><strong>'+esc(info.brand)+'</strong><small>'+esc(info.generic)+(info.preparation?' · '+info.preparation:'')+(!ready?' · 準備中':'')+'</small></span><span class="uiDrugAbbr">'+esc(info.abbreviation||'')+'</span><span class="uiChevron" aria-hidden="true">›</span></button>'}
function renderSystemList(){const root=$('#uiSystemList');root.innerHTML=systemDefinitions.map((def,i)=>'<button type="button" class="uiSystemRow" data-system="'+i+'" style="--system-color:'+def.color+'"><span class="uiSystemIcon">'+iconSvg+'</span><span class="uiSystemLabel"><strong>'+esc(def.title)+'</strong><small>'+esc(def.english)+'</small></span><span class="uiSystemCount">'+allKeysForSystem(def).length+'剤</span><span class="uiChevron" aria-hidden="true">›</span></button>').join('')}
function renderRecent(){const root=$('#uiRecentDrugs');const visible=recent.filter(k=>profiles()[k]||displayNames()[k]).slice(0,8);root.replaceChildren();if(!visible.length){const p=document.createElement('p');p.className='uiEmptyHint';p.textContent='薬剤を開くとここに表示されます';root.append(p);return}visible.forEach((key,i)=>{const def=systemDefinitions.find(d=>d.groups.some(g=>(sourceGroups[g]||[]).includes(key)))||systemDefinitions[5],info=genericAndBrand(key),b=document.createElement('button');b.type='button';b.className='uiRecentCard';b.dataset.uiDrug=key;b.style.setProperty('--system-color',def.color);b.innerHTML='<span class="uiRecentIcon">'+iconSvg+'</span><strong>'+esc(info.brand)+'</strong><small>'+esc(info.abbreviation||info.generic)+'</small>';root.append(b)})}
function renderSaved(){const root=$('#uiSavedList');root.replaceChildren();const keys=favorites.filter(k=>profiles()[k]||displayNames()[k]);if(!keys.length){const p=document.createElement('p');p.className='uiEmptyHint';p.textContent='薬剤各論の「☆ お気に入り」から登録できます';root.append(p);return}keys.forEach(k=>root.insertAdjacentHTML('beforeend',drugRow(k)))}
function showSystem(indexNum){const def=systemDefinitions[indexNum];if(!def)return;const root=$('#uiSystemResults'),keys=allKeysForSystem(def);drugBrowse.classList.add('uiGroupMode');$('#uiSystemHome').hidden=true;root.hidden=false;let html='<button type="button" class="uiBack" data-ui-back>‹　抗菌薬</button><header class="uiSystemHeader"><h2>'+esc(def.title)+'</h2><p>'+esc(def.english)+'</p></header>';
 if(def.title==='セフェム系'){
  for(const gen of ['第1世代','第2世代','第3世代']){const part=keys.filter(k=>generationMap[k]===gen);if(!part.length)continue;html+='<h3 class="uiGenerationTitle">'+gen+'</h3><div class="uiGroupedList">'+part.map(drugRow).join('')+'</div>'}
 }else{const sections=def.groups.map(g=>({name:g,keys:(sourceGroups[g]||[]).filter(k=>keys.includes(k))})).filter(s=>s.keys.length);for(const section of sections){const needsLabel=def.groups.length>1;html+=(needsLabel?'<h3 class="uiGenerationTitle">'+esc(section.name)+'</h3>':'')+'<div class="uiGroupedList">'+section.keys.map(drugRow).join('')+'</div>'}}
 root.innerHTML=html;window.scrollTo({top:0,behavior:'smooth'});
}
function runBrowseSearch(){const input=$('#uiDrugSearch'),q=input.value.trim().toLocaleLowerCase('ja');$('#uiSystemHome').hidden=!!q;const result=$('#uiSystemResults');if(!q){result.hidden=true;result.replaceChildren();return}const matches=Object.values(sourceGroups).flat().filter((key,i,all)=>all.indexOf(key)===i).filter(key=>{const p=profiles()[key]||{},display=displayNames()[key]||key;return (key+' '+display+' '+(p.sub||'')+' '+genericAndBrand(key).abbreviation).toLocaleLowerCase('ja').includes(q)});result.hidden=false;result.innerHTML='<h2 class="uiBrowseSectionTitle">検索結果</h2>'+(matches.length?'<div class="uiGroupedList">'+matches.map(drugRow).join('')+'</div>':'<p class="uiEmptyHint">一致する薬剤がありません</p>')}
renderSystemList();renderRecent();
$('#uiDrugSearch').addEventListener('input',runBrowseSearch);
$('#uiDrugSearch').nextElementSibling.onclick=()=>{$('#uiDrugSearch').value='';runBrowseSearch();$('#uiDrugSearch').focus()};
drugBrowse.addEventListener('click',e=>{const system=e.target.closest('[data-system]');if(system){showSystem(Number(system.dataset.system));return}if(e.target.closest('[data-ui-back]')){drugBrowse.classList.remove('uiGroupMode');$('#uiSystemResults').hidden=true;$('#uiSystemResults').replaceChildren();$('#uiSystemHome').hidden=false;window.scrollTo({top:0,behavior:'smooth'});return}const row=e.target.closest('[data-ui-drug]');if(row){renderDrugDetail(row.dataset.uiDrug);return}});
savedScreen.addEventListener('click',e=>{const row=e.target.closest('[data-ui-drug]');if(row)renderDrugDetail(row.dataset.uiDrug)});
const browseNavIcons=[icons[1],icons[2],'<path d="M5 4h14v17l-7-4-7 4z"/>'];
nav.innerHTML='<div class="uiNavInner"><button data-ui-tab="drugs" aria-current="page"><span class="uiNavIcon"></span><span>薬剤</span></button><button data-ui-tab="disease" aria-current="false"><span class="uiNavIcon"></span><span>疾患</span></button><button data-ui-tab="saved" aria-current="false"><span class="uiNavIcon"></span><span>保存</span></button></div>';
nav.querySelectorAll('.uiNavIcon').forEach((el,i)=>el.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+browseNavIcons[i]+'</svg>');
const baseShowTab=showTab;
showTab=function(which){savedScreen.hidden=which!=='saved';if(which==='saved'){baseShowTab('home');home.hidden=true;renderSaved();nav.querySelectorAll('button[data-ui-tab]').forEach(b=>b.setAttribute('aria-current',String(b.dataset.uiTab==='saved')));window.scrollTo({top:0,behavior:'smooth'});return}baseShowTab(which);};
nav.addEventListener('click',e=>{if(e.target.closest('[data-ui-tab="drugs"]')){const search=$('#uiDrugSearch');if(search){search.value='';runBrowseSearch()}drugBrowse.classList.remove('uiGroupMode');$('#uiSystemResults').hidden=true;$('#uiSystemResults').replaceChildren();$('#uiSystemHome').hidden=false;renderRecent();window.scrollTo({top:0,behavior:'smooth'})}});
showTab('drugs');
  document.documentElement.classList.remove('ui-refresh-pending');
})();
