const instructions=['line','passing','focus','press'];
const controls=['style',...instructions];
const historyStack=[];
let current;
function state(){
  return JSON.stringify([3,sale,purchases.map(p=>p.id),$('formation').value,
    xi.map(s=>[s.p.id,s.role,+s.x.toFixed(2),+s.y.toFixed(2)]),
    controls.map(id=>$(id).selectedIndex)]);
}
function remember(){
  const next=state();
  if(next!==current){
    playoff=null;
    $('resume-final').hidden=true;
  }
  // Only keep the XI and tactical settings. A signing leaves the XI intact.
  if(current&&next!==current){
    const [,oldSale,,,team,settings]=JSON.parse(current);
    const [,,,,newTeam,newSettings]=JSON.parse(next);
    if(Boolean(oldSale)!==Boolean(sale))historyStack.length=0;
    else if(JSON.stringify([team,settings])!==JSON.stringify([newTeam,newSettings])){
      historyStack.push({team,settings});
    }
  }
  if(historyStack.length>60)historyStack.shift();
  current=next;
  $('undo').disabled=!historyStack.length;
  $('wallet').innerHTML=money(funds())+'<small>'+money(remainingPay())+'/wk</small>';
}
function undoTactics(){
  if(!historyStack.length)return;
  const {team,settings}=historyStack.pop();
  xi=team.map(([id,role,x,y])=>({p:players[id],role,x,y}));
  syncFormation();
  controls.forEach((id,i)=>$(id).selectedIndex=settings[i]);
  current=null;
  render();
}
function restore(raw){
  const [v,fee,ids,shape,team,settings]=JSON.parse(raw);
  if(![1,2,3].includes(v)||!Number.isSafeInteger(fee+90000)||(fee!==0&&fee<Number($('fee').min))||
    !Array.isArray(ids)||ids.some(id=>!Number.isInteger(id)||players[id]?.price==null||players[id].blocked)||
    new Set(ids).size!==ids.length||ids.reduce((n,id)=>n+players[id].price,0)>fee+90000||
    ![...Object.keys(shapes),'Custom'].includes(shape)||!Array.isArray(team)||team.length!==11||
    !Array.isArray(settings)||settings.length!==controls.length||
    settings.some((n,i)=>!Number.isInteger(n)||!$(controls[i]).options[n]))throw Error();
  // Older links may contain negotiated pay. All lineups now use standard wages.
  const salaries=ids.map(id=>terms(players[id]).weekly);
  if(salaries.reduce((a,b)=>a+b,0)>wageRoom(fee===0))throw Error();
  const lineup=team.map(([id,role,x,y])=>{
    if(!Number.isInteger(id)||!players[id]||(fee&&players[id]===tommy)||
      (players[id].price!==null&&!ids.includes(id))||!groups.join(' ').split(' ').includes(role)||
      !Number.isFinite(x)||!Number.isFinite(y)||x<2||y<2||x>98||y>98)throw Error();
    return {p:players[id],role,x,y};
  });
  if(new Set(lineup.map(s=>s.p)).size!==11)throw Error();
  wages.clear();
  ids.forEach((id,i)=>{
    wages.set(id,salaries[i]);
    offers.set(id,{pay:salaries[i],declined:false});
  });
  xi=lineup; purchases=ids.map(id=>players[id]); sale=fee;
  $('fee').value=fee||$('fee').defaultValue;
  syncFormation();
  controls.forEach((id,i)=>$(id).selectedIndex=settings[i]);
  beforeSale=afterSale=null;
  editFee(false);
  if(!sale&&$('group').dataset.role==='ST')setPosition('');
  playoff=null;
  $('resume-final').hidden=true;
  current=state();
  render();
}
function resetFilters(){
  ['kind','sort','country'].forEach(id=>$(id).selectedIndex=0);
  setPosition('');
  $('search').value='';
  $('affordable').checked=false;
}
function setPosition(role){
  $('group').dataset.role=role;
  for(const b of $('group').children)b.setAttribute('aria-pressed',String(b.dataset.role===role));
}
function positionMatch(role){
  const filter=$('group').dataset.role;
  return !filter||filter.split(' ').includes(role);
}
function shortlist(){
  const category=$('kind').value;
  const country=$('country').value;
  const normalize=s=>s.toLowerCase().replace(/ø/g,'o').replace(/ł/g,'l').normalize('NFD').replace(/[\u0300-\u036f’']/g,'');
  const pool=players.filter(p=>p.price!==null&&p.roles.some(positionMatch)&&(!country||country===p.country)&&
    (!p.blocked||category==='Unavailable'||category==='Bring Them Home'||$('search').value.trim())&&
    normalize(p.name+' '+p.country+' '+(p.evidence.league||'')+' '+(p.blocked?.[0]||'')).includes(normalize($('search').value.trim()))&&
    (!$('affordable').checked||affordable(p))&&
    (category==='All players'||(category==='Unavailable'&&p.blocked)||(category==='Overseas'&&p.country!=='Ireland')||
     (category==='overseasPremium'&&!p.blocked&&p.country!=='Ireland'&&p.price>90000)||(category==='Bring Them Home'&&p.former)||
     (category==='Free agents'&&!p.price)||(category==='Loans'&&!p.blocked&&p.kind==='Loan')||category===p.kind));
  $('count').textContent=pool.length+(pool.length===1?' player':' players');
  if($('sort').value==='points'){
    if(!projectMarket(pool))return null;
    return pool.sort((a,b)=>(marketGain(b)??-Infinity)-(marketGain(a)??-Infinity));
  }
  const values=new Map(pool.map(p=>{
    const bid=quote(p),chance=bid.declined?0:bid.chance??100;
    const score=(improvement(p).gain+8)*chance/100-(affordable(p)?0:100);
    if(p.blocked)return [p,-Infinity];
    return [p,[score,-p.price,p.price,p.rating,chance,-bid.pay][$('sort').selectedIndex]];
  }));
  return pool.sort((a,b)=>values.get(b)-values.get(a));
}
function improvement(p){
  const options=xi.filter(s=>p.roles.includes(s.role));
  const preferred=options.filter(s=>positionMatch(s.role));
  return (preferred.length?preferred:options.length?options:xi).map(s=>({slot:s,gain:fit(p,s.role)-fit(s.p,s.role)})).sort((a,b)=>b.gain-a.gain)[0];
}
function startingRates(p,slot){
  const lineup=xi.map(s=>s===slot?{...s,p}:s);
  return tactics(false,lineup,bench(lineup)).rates;
}

// Use the card's exact starter comparison. Sorting all targets takes longer
// than one bid, so keep it off the main thread and reuse it across filters.
let projection;
function marketGain(p){
  return projection?.gains.get(p.id);
}
function projectMarket(pool){
  const key=current+'|'+$('group').dataset.role;
  if(projection?.key!==key){
    projection?.worker?.terminate();
    projection={key,baseline:pointsFor(tactics().rates),gains:new Map()};
  }
  const batch=projection;
  const targets=pool.filter(p=>!p.blocked&&!purchases.includes(p)&&!offers.get(p.id)?.declined&&marketGain(p)==null);
  if(!targets.length)return true;
  if(batch.pending)return false;
  batch.pending=true;
  const jobs=targets.map(p=>[p.id,startingRates(p,improvement(p).slot)]);
  function complete(values){
    batch.worker?.terminate();
    batch.pending=false;
    if(projection!==batch)return;
    for(const [id,points] of values)batch.gains.set(id,+(points-batch.baseline).toFixed(1));
    if(market&&$('sort').value==='points')renderList();
  }
  function fallback(){
    batch.worker?.terminate();
    const values=[];
    function step(){
      if(batch!==projection)return;
      const [id,rates]=jobs[values.length];
      values.push([id,pointsFor(rates)]);
      if(values.length===jobs.length)complete(values);
      else setTimeout(step,0);
    }
    step();
  }
  try{
    const worker=batch.worker=new Worker('assets/builder/projections.js');
    worker.onmessage=e=>complete(e.data);
    worker.onerror=e=>{e.preventDefault();fallback()};
    worker.postMessage(jobs);
  }catch{fallback()}
  return false;
}
function meter(label,n){
  const score=Math.min(99,Math.max(0,Math.round(n)));
  return `<div class="meter">${label}<i><b style="width:${score}%"></b></i><strong>${score}</strong></div>`;
}
const labels=['Pace','Finishing','Passing','Dribbling','Defending','Physical'];
function evidenceText(p){
  const e=p.evidence;
  const league=e.league||(e.comp==='IR2'?'Irish First Division':e.comp);
  const lines=[];
  if(e.source)lines.push('<a href="'+e.source+'">Winter scouting source ↗</a>');
  if(p.route?.[3])lines.push('<a href="'+p.route[3]+'">Departure announced · '+p.route[2]+' ↗</a>');
  if(e.minutes)lines.push('2026 Premier Division · '+e.minutes.toLocaleString('en-IE')+' min'+(e.goals?' · '+e.goals+(e.goals===1?' goal':' goals'):''));
  if(e.nonPenaltyGoals!=null)lines.push(e.nonPenaltyGoals+' non-penalty goals · '+e.assists+' assist'+(e.assists===1?'':'s'));
  if(e.previous)lines.push('2025 Premier Division · '+e.previous.toLocaleString('en-IE')+' min');
  if(e.other){
    const sample=league+(e.season?' · '+e.season:'');
    const source=e.pid?'<a href="https://www.transfermarkt.com/x/profil/spieler/'+e.pid+'">'+sample+' ↗</a>':sample;
    lines.push(source+' · '+e.other.toLocaleString('en-IE')+' min'+(e.contributions?' · '+e.contributions+' G+A':''));
  }
  if(e.air)lines.push('Aerial duels won · '+e.air+'% (weighted)');
  if(e.projection&&!e.exchange)lines.push('Projected goals + assists per 90 in Ireland · '+e.projection.toFixed(2));
  if((e.minutes||0)+(e.previous||0)*.45+(e.other||0)<600)lines.push('Limited minutes · mainly a scouting estimate');
  if(e.fee&&!p.blocked){
    lines.push(e.fee+(e.value?' · market value '+money(1000*e.value):''));
    if(e.end||e.age)lines.push([e.age?'Age '+e.age+' at snapshot':'',e.end?'Contract listed to '+e.end:''].filter(Boolean).join(' · '));
  }
  if(p.name==='Richard Ferizaj')lines.push('<a href="https://www.braywanderersfc.ie/news/off-the-pitch/bray-wanderers-post-2026-season-retained-list/">Under contract for 2027</a>');
  if(p.name==='Ryan Edmondson')lines.push('<a href="https://www.stpatsfc.com/news.php?id=9995">Under contract for 2027</a>');
  return '<div class="evidence">'+lines.join('<br>')+'</div>';
}
const signedRate=(v,digits=2)=>(v>0?'+':'')+v.toFixed(digits);
function defensiveImpact(p){
  const x=p.evidence.defensiveImpact;
  if(!x)return '';
  const example=x.per90===0?'Close to average.':(Math.abs(x.per90)*10).toFixed(2)+' '+(x.per90>0?'fewer':'more')+' expected goals conceded over ten full games.';
  return `<section class="exchange"><strong>Defensive +/−</strong> · LOI
    <div class="impact-number">${signedRate(x.per90,3)} <small>non-penalty xG / 90</small></div>
    ${example}
    <details><summary>What does that mean?</summary>
    <p>Positive is better. Across ${x.minutes.toLocaleString('en-IE')} minutes in the 2023–26 sample, we estimated how the quality and number of chances conceded changed with ${p.last} on the pitch.</p>
    <p>We account for teammates, opponents, club strength each season, home advantage and red cards. Players who usually play together are hard to separate. This estimate is for context only.</p></details></section>`;
}
function ratingShift(p,x){
  return `<div class="shift">Rating adjustment <b>${signedRate(x.effect)}</b> · Overall <b>${x.unadjusted} → ${p.rating}</b></div>`;
}
function keeperCard(p,x){
  const local=x.code==='IR1';
  const stopped=x.prevented==null?'No shot-quality data for this sample.':
    '<b>'+signedRate(x.prevented)+'</b> goals prevented · '+signedRate(x.prevented*90/x.minutes)+' per 90';
  return `<section class="exchange"><strong>${local?'Shot stopping':'Keeper exchange rate'}</strong> · ${p.evidence.league|| (local?'LOI Premier':'Irish First Division')}
    <div class="translation"><span>Save rate<b>${x.raw.toFixed(1)}%</b></span>
    <span>League peers<b>${x.peer.toFixed(1)}%</b></span>
    <span>${local?'LOI average':'LOI estimate'}<b>${(local?x.baseline:x.translated).toFixed(1)}%</b></span></div>
    <div>${stopped}</div>
    ${local?'':ratingShift(p,x)}
    <details><summary>How we assess keepers</summary>
    <p>Sofascore season totals · ${x.minutes.toLocaleString('en-IE')} minutes · ${x.shots} saves and goals conceded combined. Competition coverage can differ from the minutes listed below.</p>
    ${x.prevented==null?'':'<p>Goals prevented compares the quality of shots on target with goals conceded. Positive means the keeper stopped more than expected.</p>'}
    <p>${local?'The domestic rating already includes shot stopping.':'We take the gap to other keepers in his league, reduce it for small samples and add the part likely to carry over to the LOI average of '+x.baseline.toFixed(1)+'%. This is a league comparison, with limited evidence from direct moves. '+(x.prevented==null?'The game uses save rate alone here.':'Goals prevented also contributes to the adjustment.')}</p>
    </details></section>`;
}
function defenderCard(p,x){
  const names={air:'Aerial win %',wins:'Duels won',headers:'Aerials won',pass:'Pass accuracy',clear:'Clearances',long:'Long passes made'};
  const rows=Object.entries(x.metrics);
  const counts=rows.map(([,r])=>r.n);
  const range=Math.min(...counts)===Math.max(...counts)?counts[0]:Math.min(...counts)+'–'+Math.max(...counts);
  return `<section class="exchange"><strong>Defensive exchange rates</strong><br>${p.evidence.league} → LOI Premier
    <table><thead><tr><th>Per 90 or %</th><th>Actual</th><th>LOI</th></tr></thead><tbody>
    ${rows.map(([k,r])=>{
      const fmt=n=>['air','pass'].includes(k)?n.toFixed(1)+'%':n.toFixed(2);
      return '<tr><td>'+names[k]+'</td><td>'+fmt(r.raw)+'</td><td>'+fmt(r.translated)+'</td></tr>';
    }).join('')}</tbody></table>
    ${ratingShift(p,x)}
    <details><summary>How we assess defenders</summary>
    <p>We compare the same players across leagues. These estimates draw on ${range} players per measure, with at most ${Math.max(...rows.map(([,r])=>r.direct))} direct LOI moves per measure.</p>
    <p>Duels won, aerial wins and passing accuracy affect the rating where available. Clearances and long passes show how a team plays. Smaller samples carry less weight. Starting lineups use the adjustment before rounding.</p></details></section>`;
}
function exchangeCard(p){
  const e=p.evidence,x=e.exchange;
  if(!x){
    if(p.country==='Ireland'||p.price===null)return '';
    const reason=p.group===0?'We need a matched keeper sample with at least 540 minutes and 30 saves and goals conceded combined.':
      e.other<270?'Fewer than 270 minutes in this league.':'Too little matched data for this player and role.';
    return '<div class="exchange"><b>LOI exchange rate</b><br>'+reason+' No adjustment applied.</div>';
  }
  if(x.metric==='keeper')return keeperCard(p,x);
  if(x.metric==='defence')return defenderCard(p,x);
  const number=v=>v.toFixed(2);
  const rate='×'+x.rate.toFixed(3);
  const title='Goals + assists per 90';
  const explanation=
    (e.projection?'We blend 40% of this translated figure with 60% of his age-adjusted LOI projection ('+e.projection.toFixed(2)+'). The rating uses '+x.form.toFixed(2)+' per 90.':'We multiply his recent output by the league rate. Less playing time gives this figure less weight.')+
    (p.roles[0]==='CM'?' Goals and assists carry less weight for central midfielders.':'');
  return `<section class="exchange">
    <strong>LOI exchange rate</strong> · ${title}
    <div class="translation"><span>${e.league}<b>${number(x.raw)}</b></span>
      <b>${rate}</b><span>LOI Premier<b>${number(x.translated)}</b></span></div>
    <div>Overall with raw form <b>${x.unadjusted}</b> → LOI estimate <b>${p.rating}</b></div>
    <details><summary>How we got this rating</summary>
      <p>${explanation} The overall rating rounds to a whole number.</p>
      <p>We tracked ${x.movers} players across leagues, including ${x.direct} who played in both leagues. The 90% range for the league rate is ${x.lo.toFixed(2)} to ${x.hi.toFixed(2)}.</p>
    </details></section>`;
}
function card(p){
  const [speed,finish,pass,dribble,def,body]=p.attrs;
  const tip=!p.group?'A keeper’s overall rating determines his shot stopping.':
    p.group===1&&body>=80&&p.evidence.air>=60?'Strong in the air. A good option to defend crosses.':finish>=79?'A first choice to finish moves inside the box.':
    speed>=79?'Has the pace to run into space on the break.':pass>=75?'Can keep short passing moves going.':
    body>=77?'Useful in the air when the ball goes long.':def>=70?'Offers cover when teammates push forward.':dribble>=70?'Can carry the ball past a marker.':'An option for cover and rotation.';
  const x=p.evidence.exchange;
  const stats=x?.metric==='attack'?'LOI exchange rate · ×'+x.rate.toFixed(3):
    x?.metric==='defence'?'Defensive exchange rates':
    x?.metric==='keeper'?(x.code==='IR1'?'Shot stopping':'Keeper exchange rate'):
    p.evidence.defensiveImpact?'Defensive +/− · '+signedRate(p.evidence.defensiveImpact.per90,3):'Player stats';
  const country=p.country!=='Ireland'?' · '+p.country:'';
  const effect=p.kind.includes('rospect')?'Develops over the season.':p.kind==='Veteran'?'Less effective in the run-in.':'';
  return `<div class="eyebrow">${p.roles.join(' / ')} · ${p.rating} overall${country}</div><h3>${p.name}</h3>
    <div class="meters">${p.attrs.map((v,i)=>meter(labels[i],v)).join('')}</div>
    <details class="player-details"><summary>${stats}</summary>
    <p>${p.route?.[1]||tip} ${effect}${p.country!=='Ireland'?' Adds uncertainty when starting.':''}</p>
    ${exchangeCard(p)}${defensiveImpact(p)}${evidenceText(p)}</details>`;
}
function signingForecast(p,slot){
  if(purchases.includes(p)||offers.get(p.id)?.declined)return '';
  const currentPoints=pointsFor(tactics().rates);
  // bench(lineup) automatically includes the displaced starter.
  const cover=pointsFor(tactics(false,xi,[p,...bench()]).rates);
  const start=pointsFor(startingRates(p,slot));
  const row=(role,points)=>`<tr><th scope="row">${role}</th><td>${points.toFixed(1)}</td><td><b>${signedRate(points-currentPoints,1)}</b></td></tr>`;
  return `<section class="forecast-change signing-forecast">
    <strong>Current forecast · ${currentPoints.toFixed(1)} pts</strong>
    <table><thead><tr><th>If signed</th><th>Points</th><th>Change</th></tr></thead>
      <tbody>${row('As cover',cover)}${row('Starting XI',start)}</tbody>
    </table>
  </section>`;
}
function profile(p){
  if(p.blocked){
    $('bio').innerHTML='<div class="eyebrow">'+p.roles.join(' / ')+'</div><h3>'+p.name+'</h3>'+wagePanel(p);
    $('profile').showModal();
    $('profile').scrollTop=0;
    return;
  }
  const {slot,gain}=improvement(p);
  const role=slot.role+' vs '+slot.p.last;
  $('bio').innerHTML=card(p)+`<div class="row slot-gain">${role}<b>${fit(slot.p,slot.role)} → ${fit(p,slot.role)} (${gain>0?'+':''}${gain})</b></div>
  ${signingForecast(p,slot)}${wagePanel(p)}`;
  if($('why-offer'))$('why-offer').onclick=()=>{
    $('reasons').hidden=!$('reasons').hidden;
    $('why-offer').setAttribute('aria-expanded',String(!$('reasons').hidden));
  };
  if($('offer'))$('offer').onclick=()=>sendOffer(p);
  if(!$('profile').open)$('profile').showModal();
  $('profile').scrollTop=0;
}
const mean=(arr,fn)=>arr.length?arr.reduce((n,s)=>n+fn(s),0)/arr.length:0;
function tactics(playable=false,lineup=xi,reserves=bench(),settings=controls.map(id=>$(id).selectedIndex)){
  const s=strength(lineup,reserves);
  const backs=lineup.filter(t=>roleGroup(t.role)===1),mids=lineup.filter(t=>roleGroup(t.role)===2),front=lineup.filter(t=>roleGroup(t.role)===3);
  const runners=lineup.filter(t=>t.role!=='GK');
  const avg=(arr,i)=>mean(arr,t=>t.p.attrs[i]);
  const pace=avg(backs,0),air=avg(front,5),energy=avg(runners,5);
  const [style,line,pass,focus,press]=settings;
  let [a,d]=[[0,0],[.12,.14-(s.mids-4)*.03],[-.12+(s.forwards-2)*.025,-.13],[.23,.29]][style];
  const notes=[];
  if(style===1){d-=(energy-70)*.005;notes.push('A high press creates chances but leaves room behind midfield.')}
  if(style===2){a+=(avg(front,0)-75)*.005;notes.push('Countering cuts chances at both ends. Quick forwards help.')}
  if(style===3)notes.push('All out attack trades defensive cover for chances.');
  if(line===1){a-=.05;d-=.05;notes.push('A deep line protects the box but leaves a longer route to goal.')}
  if(line===2){a+=.055;d+=.05+(70-pace)*.008;notes.push(pace>=70?'Your defenders have the pace for a high line.':'A high line could expose your defenders for pace.')}
  if(pass===1){a+=(avg(mids,2)-69)*.008;d-=.015;notes.push(avg(mids,2)>=70?'Your midfield can play through pressure.':'Short passing risks turnovers in midfield.')}
  if(pass===2){a+=(air-72)*.008;d+=.025;notes.push(air>=75?'Your forwards can compete for direct balls.':'Direct passes may come straight back.')}
  if(focus){
    const channel=lineup.filter(t=>t.role!=='GK'&&[false,t.x<30,t.x>=30&&t.x<=70,t.x>70][focus]);
    const quality=mean(channel,t=>(t.p.attrs[2]+t.p.attrs[3]+fit(t.p,t.role))/3);
    const thin=channel.length<(focus===2?4:2);
    a+=thin?-.09:(quality-67)*.007;
    notes.push(thin?'Your chosen channel lacks support.':'Passing and dribbling matter most through your chosen channel.');
  }
  if(press===1){a-=.055;d-=.035;notes.push('Sitting off means fewer chances to win the ball high.')}
  if(press===2){a+=.07;d+=.06+(71-energy)*.008;notes.push(energy>=71?'Your side can sustain aggressive pressing.':'Aggressive pressing asks a lot of this XI.')}
  const pushed=backs.filter(t=>t.role!=='CB'&&t.y<68).length;
  a+=.025*pushed;d+=.03*pushed;
  if(pushed)notes.push('Wide defenders pushing forward leave space behind them.');
  if(mids.filter(t=>t.role==='AM'||t.p.roles[0]==='AM').length>=2&&!mids.some(t=>t.role==='DM'||t.p.attrs[4]>=72)){
    d+=.09;notes.unshift('Two attacking midfielders need someone to shield the defence.');
  }
  if(!reserves.some(p=>p.roles.includes('CB')&&p.rating>=68))notes.push('Limited cover at centre-back.');
  if(front.length>=2&&mean(front,t=>fit(t.p,t.role))>=78)notes.unshift('Strong partnership up front.');
  if(s.backs<3||s.mids<3||!s.forwards)notes.unshift('Unusual shape. Check the gaps between your lines.');
  if(lineup.filter(t=>t.role==='GK').length!==1)notes.unshift('Check the goalkeeping position.');
  const off=lineup.filter(t=>!t.p.roles.includes(t.role));
  if(off.length)notes.unshift('Out of position — '+off.map(t=>t.p.last).join(', ')+'.');
  const attack=(s.attack-base.attack)*.007+a,defence=(base.defence-s.defence)*.006+d;
  const score=t=>fit(t.p,t.role);
  // One profile for both modes. Keep these changes small relative to team uncertainty.
  const trend=lineup.reduce((n,t)=>n+(t.p.kind.includes('rospect')?1:t.p.kind==='Veteran'&&t.p.price!==null?-1:0),0);
  const spread=.20+.018*lineup.filter(t=>t.p.price!==null&&t.p.country!=='Ireland').length;
  return {rates:[Math.exp(attack),Math.exp(defence),playable,trend,spread],notes,ratings:[
    ['Attack',80+attack*55],['Midfield',mean(mids,score)],['Defence',71-defence*55],
    ['Squad depth',mean(reserves.sort((a,b)=>b.rating-a.rating).slice(0,6),p=>p.rating)]]};
}
function feedback(){
  $('plan').textContent=$('line').value+' line · '+$('passing').value+' passing';
  const {notes,ratings}=tactics();
  const open=$('dna').querySelector('details')?.open;
  const warning=notes[0]?.startsWith('Out of position')||notes[0]?.startsWith('Check the goalkeeping');
  $('dna').innerHTML=`<div class="meters">${ratings.map(row=>meter(...row)).join('')}</div>
    ${warning?'<p>'+notes.shift()+'</p>':''}
    ${notes.length?'<details '+(open?'open':'')+'><summary>Tactical notes</summary>'+notes.map(n=>'<p>'+n+'</p>').join('')+'</details>':''}`;
}
