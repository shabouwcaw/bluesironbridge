const $ = id => document.getElementById(id);
const money = n => '€'+n.toLocaleString('en-IE');
const groups = ['GK','LB CB RB LWB RWB','LM CM RM DM AM','LW ST RW'];
const roleGroup=role=>groups.findIndex(group=>group.split(' ').includes(role));
function playerRoles(positions){
  const roles=positions.split(' ');
  for(const side of ['L','R']){
    if(roles.includes(side+'B'))roles.push(side+'WB');
  }
  return roles;
}
const byName=new Map(estimates.map(([name,...data])=>[name,data]));
const players=roster.map(([name,roles,prior,price,kind,former,original],id)=>{
  const [rating,cost,attrs,evidence]=byName.get(name)??[prior,price,original,{}];
  return {id,name,last:name.split(' ').pop(),roles:playerRoles(roles),rating,
    kind,former,attrs,evidence,marketRating:evidence.marketRating??rating,route:overseasRoutes.get(name),
    country:overseasRoutes.get(name)?.[0]||evidence.country||'Ireland',
    group:roleGroup(roles.split(' ')[0]),
    price:cost===null?null:cost*1000};
});
for(const p of players){
  p.blocked=restriction(p);
  // A stale historic estimate is never a live offer. Null is reserved for our squad.
  if(p.blocked)p.price=Infinity;
}
const tommy=players[9];
// Coordinates are percentages from the top left. Keep presets in the same
// zones as drag and tap placement, including the staggered wide players.
const backFour=[[70,'LB CB CB RB']];
const backThree=[[71,'CB CB CB',22]];
const backFive=[...backThree,[55,'LWB RWB',78]];
const frontTwo=[[13,'ST ST',34]];
const frontThree=[[14,'LW ST RW',36]];
const shapes={
  '4-4-2':[...backFour,[41,'LM CM CM RM'],...frontTwo],
  '4-3-3':[...backFour,[38,'CM CM',42],[53,'DM'],...frontThree],
  '4-2-3-1':[...backFour,[52,'DM DM'],[31,'LM AM RM'],[11,'ST']],
  '4-5-1':[...backFour,[41,'LM CM CM CM RM'],[13,'ST']],
  '4-2-4':[...backFour,[42,'CM CM'],[14,'LW ST ST RW']],
  '3-5-2':[...backThree,[41,'LM CM DM CM RM',20],...frontTwo],
  '3-4-3':[...backThree,[41,'LM CM CM RM'],...frontThree],
  '5-3-2':[...backFive,[36,'CM CM CM',20],...frontTwo],
  '5-2-3':[...backFive,[37,'CM CM'],...frontThree]
};
function slots(shape) {
  const arr=[{role:'GK',x:50,y:90}];
  for(const [y,row,spacing] of shapes[shape]){
    const roles=row.split(' ');
    const gap=spacing??[0,0,38,32,24,19][roles.length];
    roles.forEach((role,i)=>arr.push({role,y:role==='DM'&&roles.length===5?52:y,x:50+(i-(roles.length-1)/2)*gap}));
  }
  return arr;
}
function fit(p,role,rating=p.rating){
  if(p.roles.includes(role))return rating;
  if(role==='GK'||!p.group)return 10;
  if(role.endsWith('WB')&&p.roles.includes(role[0]+'M'))return rating-3;
  const distance=Math.abs(p.group-roleGroup(role));
  return rating-[5,10,22][distance];
}
function roleAt(x,y){
  if(y>80&&x>30&&x<70)return 'GK';
  const side=x<27?'L':x>73?'R':'';
  if(side)return side+(y<29?'W':y<48?'M':y<65?'WB':'B');
  return y<26?'ST':y<36?'AM':y<51?'CM':y<63?'DM':'CB';
}
function formationName(lineup){
  const counts=[0,0,0,0];
  for(const slot of lineup)counts[roleGroup(slot.role)]++;
  const [keepers,backs,mids,front]=counts;
  if(keepers!==1||!backs||!front)return 'Custom';
  const holding=lineup.filter(s=>s.role==='DM').length;
  if(holding&&holding<mids&&lineup.some(s=>s.role==='AM')){
    return [backs,holding,mids-holding,front].join('-');
  }
  return [backs,mids,front].join('-');
}
function syncFormation(){
  const name=formationName(xi);
  const preset=Object.hasOwn(shapes,name);
  const field=$('formation');
  field.lastElementChild.textContent=preset?'Custom':name;
  field.value=preset?name:'Custom';
}
let bidRejected=false,playoff=null;
let beforeSale, afterSale, xi, purchases, sale, selected, market, drag;
const spent=()=>purchases.reduce((s,p)=>s+p.price,0);
const funds=()=>90000+sale-spent();
const bench=(lineup=xi,sold=sale)=>[...purchases,...players.filter(p=>p.price===null)]
  .filter(p=>!(sold&&p===tommy)&&!lineup.some(s=>s.p===p));
// Keep roster IDs stable for shared lineups. The model was calibrated against
// the original 4-4-2, so the new midfield earns its actual rating difference.
function referenceXI(){
  return slots('4-4-2').map((slot,i)=>({...slot,p:players[i]}));
}
function openingXI(){
  const team=referenceXI();
  team.find(s=>s.p.name==='Harry Groome').p=players.find(p=>p.name==='Gary O’Neill');
  return team;
}
function openingTactics(){
  controls.forEach(id=>$(id).selectedIndex=0);
  $('style').value='Counter';
  $('line').value='Deep';
  $('passing').value='Direct';
}
$('coughlan').onclick=()=>{openingTactics();render()};
function initialiseSquad(){
  offers.clear();wages.clear();
  resetFilters();
  openingTactics();
  historyStack.length=0;current=null;
  xi=openingXI();
  beforeSale=afterSale=null;
  purchases=[];
  sale=0;
  bidRejected=false;
  market=false;
  $('formation').value='4-4-2';
  editFee(false);
  $('fee').value=$('fee').defaultValue;
  if(ready)render();
}
$('formation').innerHTML=Object.keys(shapes).map(s=>'<option>'+s+'</option>').join('')+'<option value="Custom" disabled>Custom</option>';
function reshape(lineup,formation){
  // Preserve the XI and optimise role fit across all assignments.
  const next=slots(formation), memo=new Map();
  function assign(i,mask){
    if(i===11)return {score:0,order:[]};
    if(memo.has(mask))return memo.get(mask);
    let best={score:-Infinity};
    lineup.forEach((s,j)=>{
      if(mask&(1<<j))return;
      const tail=assign(i+1,mask|(1<<j));
      const score=tail.score+fit(s.p,next[i].role)-Math.hypot(s.x-next[i].x,s.y-next[i].y)/200;
      if(score>best.score)best={score,order:[s.p,...tail.order]};
    });
    memo.set(mask,best);
    return best;
  }
  const order=assign(0,0).order;
  return next.map((s,i)=>({...s,p:order[i]}));
}
$('formation').onchange=()=>{
  xi=reshape(xi,$('formation').value);
  render();
};
$('undo').onclick=()=>{if(historyStack.length)restore(historyStack.pop())};
controls.forEach(id=>$(id).onchange=()=>render());
$('dismiss').onclick=()=>$('profile').close();
function editFee(open){
  $('deal').hidden=!open;
  $('edit-fee').setAttribute('aria-expanded',String(open));
  $('edit-fee').textContent=open?'Cancel':'Edit fee';
  if(sale)$('fee').value=sale;
  if(open){$('fee').focus();$('fee').select()}
}
$('edit-fee').onclick=()=>editFee($('deal').hidden);
$('deal').onkeydown=e=>{
  if(e.key==='Escape'){editFee(false);$('edit-fee').focus()}
};
$('deal').onsubmit=e=>{e.preventDefault();transact($('fee').valueAsNumber)};
$('keep').onclick=()=>transact(0);
function transact(value){
  if(!Number.isSafeInteger(value+90000)||value<0||(value&&value<Number($('fee').min))){
    $('notice').textContent='Enter a valid whole euro amount above €600,000.';
    return;
  }
  if(spent()>90000+value){
    $('notice').textContent='Undo '+money(spent()-90000-value)+' of signings first.';
    $('fee').value=sale;
    return;
  }
  if(wageBill()>wageRoom(value===0)){
    $('notice').textContent='Free up '+money(wageBill()-wageRoom(value===0))+'/week before keeping Lonergan.';
    return;
  }
  let note='';
  if(value&&!sale){
    beforeSale=xi.map(s=>s.p);
    const plan=withoutLonergan();
    xi=plan.lineup;
    note=plan.note;
    afterSale=xi.map(s=>s.p);
    market=true;
    resetFilters();
    setPosition('ST');
  }
  if(!value&&sale){
    if(afterSale&&xi.every((s,i)=>s.p===afterSale[i])&&beforeSale.every(p=>p.price===null||purchases.includes(p))){
      xi.forEach((s,i)=>s.p=beforeSale[i]);
    }
    if(!xi.some(s=>s.p===tommy))note='Lonergan returns to the bench.';
    market=false;
    resetFilters();
  }
  bidRejected=false;
  sale=value;
  editFee(false);
  render(note);

}
function trade(p){
  if(!purchases.includes(p)){
    if(p.blocked||p.price===null)return;
    const agreed=offers.get(p.id);
    if(!agreed)return profile(p);
    if(!affordable(p))return;
    wages.set(p.id,agreed.pay);
    purchases.unshift(p);
    market=false;
    render(p.last+' signed.',p);
    if(innerWidth<=800)$('grass').scrollIntoView({block:'center'});
  }else{
    const slot=xi.find(s=>s.p===p);
    if(slot)slot.p=bench().sort((a,b)=>fit(b,slot.role)-fit(a,slot.role))[0];
    wages.delete(p.id);
    purchases=purchases.filter(q=>q!==p);
    render('Signing undone.'+(slot?' '+slot.p.last+' comes in.':''));
  }
}
$('market').onclick=()=>{market=true;render()};
$('bench').onclick=()=>{market=false;render()};
const countries=new Set(players.filter(p=>p.price!==null&&!p.blocked).map(p=>p.country));
for(const country of [...countries].sort())$('country').add(new Option(country,country));
$('group').onclick=e=>{
  const button=e.target.closest('button');
  if(!button)return;
  setPosition(button.dataset.role);
  render();
  $('list').scrollTop=0;
};
for(const id of ['kind','country','search','affordable','sort']){
  $(id).oninput=()=>{render();$('list').scrollTop=0};
}
function jersey(s){
  const keeper=s.role==='GK';
  const score=fit(s.p,s.role);
  return `<button class="shirt ${selected&&selected!==s.p&&selected.roles.includes(s.role)?'suitable':''}" data-id="${s.p.id}" style="left:${s.x}%;top:${s.y}%" aria-pressed="${selected===s.p}" title="${s.p.name} · ${s.p.roles.join(' / ')} · ${s.p.rating}">
  <svg viewBox="0 0 80 70">
  <path fill="${keeper?'#ffbf35':'#124bec'}" stroke="#fff" stroke-width="2" stroke-linejoin="round" d="M28 3Q40 11 52 3L65 8 78 25 65 34 60 28 61 67Q40 70 19 67L20 28 15 34 2 25 15 8Z"/>
  <path fill="#001855" opacity=".29" d="M20 20L25 61 55 61 60 20 60 66Q40 69 20 66Z"/>
  <path stroke="white" stroke-width="3" fill="none" d="M27 4Q40 18 53 4M5 22L17 30M75 22L63 30M15 10L26 6M65 10L54 6"/>
  <text x="40" y="46" font-family="Archivo,Arial" font-weight="900" font-size="21" fill="${keeper?'#071e55':'white'}" text-anchor="middle">${s.role}</text></svg>
  <span><i>${s.p.last}</i> <b class="${score<s.p.rating?'off':''}">${score}</b></span></button>`;
}
function render(note='',pick=null){
  selected=pick;
  $('pitch').classList.toggle('five',xi.some(s=>xi.filter(t=>Math.abs(t.y-s.y)<10).length>=5));
  $('pitch').innerHTML=xi.map(jersey).join('');
  $('hint').textContent=pick?pick.last+' · Tap a shirt to swap':'Drag to move · Tap two shirts to swap';
  $('budget').textContent=money(funds());
  $('spent').textContent=money(spent());
  $('available').textContent=money(remainingPay())+'/wk';
  $('committed').textContent=money(weeklyLimit-remainingPay())+' of '+money(weeklyLimit)+' used';
  $('sale-actions').hidden=!sale;
  $('sell').hidden=!!sale;
  $('bid-status').textContent=sale?'Sold for '+money(sale):bidRejected?'Bid rejected':'Improved offer';
  $('notice').textContent=note;
  for(const [id,active] of Object.entries({market,bench:!market}))
    $(id).setAttribute('aria-pressed',active);
  $('filters').hidden=!market;
  $('bench').textContent='Bench ('+bench().length+')';
  remember();
  feedback();
  $('playerCard').hidden=!pick;
  $('playerCard').innerHTML=pick?card(pick):'';
  renderList();
}
function renderList(){
  const pool=market?shortlist():bench();
  $('list').setAttribute('aria-busy',String(pool===null));
  if(pool===null){
    $('list').innerHTML='<p class="empty" role="status">Calculating points…</p>';
    return;
  }
  if(!market)$('list').scrollTop=0;
  $('list').innerHTML=pool.map(p=>{
    const owned=purchases.includes(p);
    const tag='button';
    const {gain,slot}=market?improvement(p):{};
    const sub=p.blocked?p.blocked[0]:market?(p.former?'Former Blue · ':'')+(p.country!=='Ireland'?p.country+' · ':'')+(p.kind==='Loan'?'Loan · ':'')+slot.role+' '+(gain>0?'+':'')+gain:p.roles.slice(1).join(' / ');
    const bid=market?quote(p):null;
    const delta=market&&$('sort').value==='points'?marketGain(p):null;
    const label=market?(p.blocked?'View reason':bid.declined?'Declined':owned?'Signed':
      (offers.has(p.id)?'Agreed':bid.chance+'%'+(delta==null?' chance':''))+(delta==null?'':' · '+signedRate(delta,1)+' pts')):'';
    const action=owned?'<button class="undo" data-trade="'+p.id+'">Undo</button>':
      market&&p.blocked?`<button class="unavailable" data-info="${p.id}">Unavailable</button>`:
      market?`<button class="buy" data-send="${p.id}" ${affordable(p)?'':'disabled'}>${bid.declined?'Declined':offers.has(p.id)?'Reinstate':'Send offer'}</button>`:'';
    const cost=market&&!p.blocked?`<em class="cost">${p.price?money(p.price):'Free'} · ${money(bid.pay)}/wk</em>`:'';
    return `<div class="player"><${tag} class="pick" ${market?'data-profile="'+p.id+'"':'data-id="'+p.id+'" aria-pressed="'+(p===selected)+'"'}>
    ${market?'':'<span class="grip" aria-hidden="true">⠿</span>'}<span class="pos p${p.group}">${market?p.roles.find(positionMatch):p.roles[0]}</span>
    <span>${p.name}<em>${sub}</em>${cost}${market?'<em class="chance">'+label+'</em>':owned?'<em>'+money(wages.get(p.id))+'/wk</em>':''}</span><strong>${p.rating}</strong></${tag}>${action}</div>`;
  }).join('')||($('kind').value==='overseasPremium'&&$('affordable').checked&&funds()<=90000
    ?'<p class="empty">Every player here costs over €90,000. Untick Affordable to browse them, or choose Overseas for cheaper deals.</p>'
    :'<p class="empty">No players match these filters.</p>');
  if(market&&!pool.length&&$('group').dataset.role){
    const clear=document.createElement('button');
    clear.textContent='Search all positions';
    clear.className='buy';
    clear.onclick=()=>{setPosition('');renderList();$('group').firstElementChild.focus()};
    $('list').querySelector('.empty').append(' ',clear);
  }
}
function swap(a,b){
  const first=xi.find(s=>s.p===a),second=xi.find(s=>s.p===b);
  if(!first&&!second)return render('',b);
  if(first)first.p=b;
  if(second)second.p=a;
  render();
}
function dropPosition(p,x,y){
  const slot=xi.find(s=>s.p===p);
  if(!slot)return;
  const rect=$('pitch').getBoundingClientRect();
  const shirt=document.querySelector('.shirt[data-id="'+p.id+'"]');
  const horizontal=(shirt.offsetWidth/2+4)/rect.width*100;
  const vertical=(shirt.offsetHeight/2+4)/rect.height*100;
  x=Math.max(horizontal,Math.min(100-horizontal,(x-rect.left)/rect.width*100));
  y=Math.max(vertical,Math.min(100-vertical,(y-rect.top)/rect.height*100));
  return {x,y,role:roleAt(x,y)};
}
function move(p,clientX,clientY){
  const slot=xi.find(s=>s.p===p);
  if(!slot)return;
  const {x,y,role}=dropPosition(p,clientX,clientY);
  const rect=$('pitch').getBoundingClientRect();
  const shirt=document.querySelector('.shirt[data-id="'+p.id+'"]');
  const crowded=atY=>xi.some(s=>{
    if(s===slot)return false;
    const other=document.querySelector('.shirt[data-id="'+s.p.id+'"]');
    return Math.abs(s.x-x)*rect.width/100<(other.offsetWidth+shirt.offsetWidth)/2+1&&
      Math.abs(s.y-atY)*rect.height/100<(other.offsetHeight+shirt.offsetHeight)/2+1;
  });
  // Leave room for an adjacent midfielder when advancing a full-back.
  let dropY=y;
  if(role.endsWith('WB')&&crowded(y)){
    dropY=Array.from({length:17},(_,i)=>48+i).sort((a,b)=>Math.abs(a-y)-Math.abs(b-y))
      .find(atY=>!crowded(atY))??y;
  }
  if(crowded(dropY)){
    $('hint').textContent='Too close to another shirt. Try a little more space.';
    return;
  }
  Object.assign(slot,{x,y:dropY,role});
  syncFormation();
  render();
}
function targetAt(e){
  return document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-id]');
}
document.addEventListener('pointerdown',e=>{
  const el=e.target.closest('[data-id]');
  if(!el||e.button!==0||!e.isPrimary)return;
  drag={p:players[el.dataset.id],x:e.clientX,y:e.clientY,id:e.pointerId};
});
document.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  if(!drag.ghost){
    if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return;
    const ghost=document.createElement('div');
    ghost.className='ghost';
    ghost.textContent=drag.p.name;
    document.body.append(ghost);
    drag.ghost=ghost;
  }
  drag.ghost.style.left=e.clientX+'px';
  drag.ghost.style.top=e.clientY+'px';
  document.querySelector('.target')?.classList.remove('target');
  const target=targetAt(e);
  target?.classList.add('target');
  const overPitch=document.elementFromPoint(e.clientX,e.clientY)?.closest('#pitch');
  const drop=overPitch&&!target&&dropPosition(drag.p,e.clientX,e.clientY);
  drag.ghost.textContent=drop?drag.p.last+' · '+drop.role+' · '+formationName(
    xi.map(s=>s.p===drag.p?drop:s)):drag.p.name;
  if(e.clientY<65||e.clientY>innerHeight-65)scrollBy(0,e.clientY<65?-12:12);
});
function endDrag(){
  drag?.ghost?.remove();
  document.querySelector('.target')?.classList.remove('target');
  drag=null;
}
document.addEventListener('pointercancel',endDrag);
window.addEventListener('blur',endDrag);
document.addEventListener('pointerup',e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const {p,ghost}=drag;
  endDrag();
  if(!ghost)return;
  window.addEventListener('click',cancel,true);
  function cancel(event){event.stopImmediatePropagation();event.preventDefault()}
  setTimeout(()=>window.removeEventListener('click',cancel,true),60);
  const target=targetAt(e);
  if(target&&players[target.dataset.id]!==p)swap(p,players[target.dataset.id]);
  else if(document.elementFromPoint(e.clientX,e.clientY)?.closest('#pitch'))move(p,e.clientX,e.clientY);
});
document.addEventListener('click',e=>{
  const bid=e.target.closest('[data-send]');
  if(bid)return sendOffer(players[bid.dataset.send]);
  const info=e.target.closest('[data-info]');
  if(info)return profile(players[info.dataset.info]);
  const view=e.target.closest('[data-profile]');
  if(view)return profile(players[view.dataset.profile]);
  const tradeButton=e.target.closest('[data-trade]');
  if(tradeButton&&purchases.includes(players[tradeButton.dataset.trade]))return trade(players[tradeButton.dataset.trade]);
  const el=e.target.closest('[data-id]');
  if(el){
    const p=players[el.dataset.id];
    if(selected&&selected!==p)swap(selected,p);
    else render('',selected===p?null:p);
    if(selected){
      const grass=$('grass').getBoundingClientRect();
      if(grass.top<0||$('playerCard').getBoundingClientRect().bottom>innerHeight-70)
        window.scrollBy(0,grass.top-10);
    }
    document.querySelector('[data-id="'+p.id+'"]')?.focus({preventScroll:true});
  }else if(selected&&e.target===$('pitch'))move(selected,e.clientX,e.clientY);
});
let ready=false;
initialiseSquad();
// Game adjustments are relative to the predicted 4-4-2, not fitted player coefficients.
function strength(lineup=xi,reserves=bench()){
  let attack=0, defence=0, forwards=0, backs=0, mids=0;
  for(const s of lineup){
    const exchange=s.p.evidence.exchange;
    // Keep fractional defensive adjustments in the XI even when the badge rounds.
    const score=exchange?.effect!=null?exchange.unadjusted+exchange.effect:s.p.rating;
    const value=fit(s.p,s.role,score)-70;
    const line=roleGroup(s.role);
    const weight=s.role.endsWith('WB') ? .32 : [0,.13,.5,.92][line];
    attack+=value*weight;
    defence+=value*(1-weight);
    if(line===3)forwards++;
    else if(line===2)mids++;
    else if(line===1)backs++;
    attack+=(50-s.y)*.035;
    defence-=(50-s.y)*.035;
  }
  const cover=reserves.map(p=>p.rating).sort((a,b)=>b-a).slice(0,4).reduce((a,b)=>a+b,0);
  attack+=cover*.08-12*Math.max(0,1-forwards)-7*Math.max(0,3-mids);
  defence+=cover*.08-14*Math.max(0,3-backs)-6*Math.max(0,3-mids);
  if(lineup.filter(s=>s.role==='GK').length!==1)defence-=45;
  return {attack,defence,forwards,backs,mids};
}
const reference=referenceXI();
const base=strength(reference,bench(reference));
// Capture the opening tactics before a shared lineup can replace them.
const openingRates=tactics().rates;
const openingState=state();
let openingPoints;
function changesFromOpening(points){
  openingPoints??=pointsFor(openingRates);
  return points-openingPoints;
}
function pointDelta(n){
  return (n>.05?'+':'')+(Math.abs(n)<.05?0:n).toFixed(1)+' points';
}
ready=true;
render();
function simulate(fromReport=false){
  stopPlayback();
  const result=forecast(...tactics().rates);
  const mode=result.places.indexOf(Math.max(...result.places))+1;
  const {teams,us,games,path,range,rank,top,bottom}=result;
  const pts=us.total/trials;
  const pct=n=>Math.round(n/trials*100)+'%';
  const change=changesFromOpening(+pts.toFixed(1));
  const isOpening=state()===openingState;
  const position=rank+(['','st','nd','rd'][rank]||'th');
  const [low,high]=range.at(-1);
  const scale=Math.ceil(Math.max(high,pts,...league.actual)/10)*10;
  const coords=values=>[0,...values].map((v,i)=>i*12+','+(102-v*96/scale).toFixed(2));
  const line=values=>coords(values).join(' ');
  const band=coords(range.map(r=>r[1])).concat(coords(range.map(r=>r[0])).reverse()).join(' ');
  $('report').innerHTML=`
    <div class="eyebrow">2027 forecast · ${formationName(xi)} · ${$('style').value}</div>
    <h2 id="headline">${position} · ${pts.toFixed(1)} points</h2>
    <div class="forecast-change"><strong>${isOpening?'Opening XI':'Your changes · '+pointDelta(change)}</strong>
      ${isOpening?'':'<div>Opening XI · '+openingPoints.toFixed(1)+' points</div>'}
      <div>vs 2026 · ${pointDelta(pts-43)} (7th, 43 pts)</div></div>

    <div class="row"><b style="color:#1446da">Your XI</b><small>Points by match</small><b style="color:#b43e1d">2026</b></div>
    <svg viewBox="-4 0 440 127" width="100%" role="img" aria-label="Cumulative points by matchday. The shaded middle 80% of simulations finish on ${low} to ${high} points.">
    <path d="M0 26H432 M0 64H432 M0 102H432" stroke="#dbe2ef"/>
    <polygon points="${band}" fill="#b9d1ff" opacity=".65"/>
    <polyline fill="none" stroke="#ca4927" stroke-width="2.5" stroke-dasharray="5 3" points="${line(league.actual)}"/>
    <polyline fill="none" stroke="#1446da" stroke-width="3" points="${line(path)}"/>
    <g fill="#526281" font-size="15"><text y="121">Start</text><text x="216" y="121" text-anchor="middle">18</text><text x="432" y="121" text-anchor="end">36</text></g></svg>
    <div class="band-key">Middle 80% · ${low}–${high} points</div>
    <div class="forecast-odds"><span>Top four<b>${pct(top)}</b></span><span>Bottom two<b>${pct(bottom)}</b></span><span>Most common<b>${ordinal(mode)} · ${pct(result.places[mode-1])}</b></span></div>
    <table><thead><tr><th>2,000 seasons</th><th>GF</th><th>GA</th><th>Pts</th></tr></thead><tbody>
    ${teams.map((t,i)=>`<tr class="${t===us?'highlight':''}"><td>${i+1}. ${t.name}</td><td>${Math.round(t.scored/trials)}</td><td>${Math.round((t.scored-t.difference)/trials)}</td><td>${(t.total/trials).toFixed(1)}</td></tr>`).join('')}
    </tbody></table>
    <details><summary>All 36 fixtures · Waterford’s chances</summary>
    <table><thead><tr><th>Opponent</th><th>Win</th><th>Draw</th><th>Loss</th></tr></thead><tbody>
    ${games.map(g=>`<tr><td>${g.date.slice(8)}/${g.date.slice(5,7)} · ${g.name} (${g.venue})</td><td>${pct(g.w)}</td><td>${pct(g.d)}</td><td>${pct(trials-g.w-g.d)}</td></tr>`).join('')}
    </tbody></table></details>`;
  if(fromReport===true){
    $('report').insertAdjacentHTML('afterbegin','<button id="review">← Season report</button>');
    $('review').onclick=finish;
  }
  $('edit').hidden=false;
  if(!$('results').open)$('results').showModal();
  $('results').scrollTop=0;
}
$('simulate').onclick=simulate;
$('close').onclick=$('edit').onclick=()=>$('results').close();
