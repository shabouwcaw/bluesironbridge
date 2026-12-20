// The league campaign stays immutable. Only the match squad changes for the decider.
const neutralGoals=(league.home+league.away)/2;

function cupGoals(rate){
  let n=0,prob=Math.exp(-rate),draw=Math.random();
  while((draw-=prob)>0&&n<40)prob*=rate/++n;
  return n;
}

// First Division GF/GA, 2026. Limerick uses the previous local side's record.
// For the relegated sides, blend Premier ratings towards the First Division mean.
function firstDivision(){
  const teams=[
    ['Bray Wanderers',67,53],['Kerry',45,41],['Longford Town',49,46],['Cobh Ramblers',46,54],
    ['Athlone Town',42,43],['Wexford',44,58],['Limerick',37,53],['Finn Harps',33,70]
  ].map(([name,gf,ga])=>({name,a:1+.55*(gf/50-1),d:1+.55*(ga/50-1)}));
  const [promotedAttack,promotedDefence]=league.teams.UCD;
  for(const [name,a,d] of [['Drogheda United',.882,1.114],['Sligo Rovers',.57,1.247]]){
    teams.push({name,a:1+.55*(a/promotedAttack-1),d:1+.55*(d/promotedDefence-1)});
  }
  for(const team of teams)Object.assign(team,{p:0,gf:0,ga:0});
  for(const h of teams)for(const a of teams)if(h!==a)for(let leg=0;leg<2;leg++){
    const x=cupGoals(league.home*h.a*a.d),y=cupGoals(league.away*a.a*h.d);
    h.gf+=x;h.ga+=y;a.gf+=y;a.ga+=x;
    h.p+=x>y?3:+(x===y);a.p+=y>x?3:+(x===y);
  }
  teams.sort((a,b)=>b.p-a.p||(b.gf-b.ga)-(a.gf-a.ga)||b.gf-a.gf);
  teams.forEach((t,i)=>t.place=i+1);
  // Two neutral-rate games equal one home and one away in aggregate.
  const path=[];
  function tie(a,b,legs){
    const x=neutralGoals*a.a*b.d,y=neutralGoals*b.a*a.d;
    let left=cupGoals(x*legs),right=cupGoals(y*legs),note=legs===2?' agg.':'';
    if(left===right){
      left+=cupGoals(x/3);right+=cupGoals(y/3);note+=' aet';
    }
    const winner=left===right?(Math.random()<.5?a:b):left>right?a:b;
    if(left===right)note+=' · '+winner.name+' on pens';
    path.push(a.name+' '+left+'–'+right+' '+b.name+note);
    return winner;
  }
  const opponent=tie(tie(teams[1],teams[4],2),tie(teams[2],teams[3],2),1);
  return {opponent,path,champions:teams[0].name};
}

function finalRates(plan){
  const {lineup,settings,opponent,form}=plan;
  const [attack,defence,,trend]=tactics(false,lineup,bench(lineup),settings).rates;
  const [a,d]=league.teams[club],shift=Math.exp(trend*.018);
  // The preview's play-off promotion baseline, with partial credit for this season's form.
  const [otherA,otherD]=league.teams.UCD;
  const oppAttack=otherA*(.5*opponent.a+.5*opponent.gf/50);
  const oppDefence=otherD*(.5*opponent.d+.5*opponent.ga/50);
  return [neutralGoals*a*attack*shift*form[0]*oppDefence,
          neutralGoals*d*defence/shift*form[1]*oppAttack];
}

// Independent Poisson score distributions, with a fair shoot-out if still level.
function finalOdds([a,b]){
  function period(x,y){
    let win=0,draw=0,px=Math.exp(-x),py=Math.exp(-y),below=0;
    for(let n=0;n<40;n++){
      win+=px*below;
      draw+=px*py;
      below+=py;
      px*=x/(n+1);py*=y/(n+1);
    }
    return {win,draw};
  }
  const normal=period(a,b),extra=period(a/3,b/3);
  return Math.round(100*(normal.win+normal.draw*(extra.win+extra.draw/2)));
}

function newFinal(g){
  const us=g.table[8],expected=forecast(...tactics().rates).us;
  // A poor league season matters without letting one run erase the squad ratings.
  const form=(goals,total)=>Math.max(.8,Math.min(1.2,.65+.35*goals*trials/total));
  return {...firstDivision(),shape:$('formation').value,lineup:xi.map(s=>({...s})),
    settings:controls.map(id=>$(id).selectedIndex),index:0,
    form:[form(us.gf,expected.scored),form(us.gf-us.gd,expected.scored-expected.difference)]};
}

function prepareFinal(g){
  playoff??=newFinal(g);
  const plan=playoff,opp=plan.opponent;
  $('edit').hidden=true;
  $('results').scrollTop=0;
  if(plan.result)return showFinal();
  const select=(id,label)=>`<label>${label}<select id="po-${id}">${$(id).innerHTML}</select></label>`;
  $('report').innerHTML=`
    <div class="eyebrow">Survival play-off · 9th, ${g.table[8].p} pts</div>
    <h2 class="tie-heading" id="headline">One game to stay up</h2>
    <section class="tie-card">
      <small>Chance of winning · Neutral ground</small>
      <div class="odds" aria-live="polite"></div>
      <div class="duel-bar"><div></div></div>
      <div class="tie-rule">Extra time and penalties if needed</div>
    </section>
    <details class="route"><summary>How ${opp.name} got here</summary>
      <p>${plan.champions} won automatic promotion. ${opp.name} finished ${ordinal(opp.place)} on ${opp.p} points, scoring ${opp.gf} and conceding ${opp.ga}.</p>
      <b>First Division semi-finals</b><br>${plan.path[0]}<br>${plan.path[1]}<br><b>Final</b><br>${plan.path[2]}
    </details>
    <div class="instructions final-settings">${select('formation','Formation')}${select('style','Tactics')}</div>
    <details class="final-settings"><summary>Match instructions</summary>
      <div class="instructions">${select('line','Defensive line')}${select('passing','Passing')}${select('focus','Attack down')}${select('press','Pressing')}</div>
    </details>
    <details id="match-xi"><summary>Pick your starting XI</summary>
      <p>Changes apply to this match only.</p><div id="match-slots"></div>
    </details>
    <div id="match-tip"></div>
    <details><summary>Final league table</summary>${standings(g)}</details>
    <div class="tie-actions"><button class="primary" id="kickoff">Kick off →</button></div>`;
  const shape=$('po-formation');
  shape.value=plan.shape;
  shape.onchange=()=>{
    plan.shape=shape.value;
    plan.lineup=reshape(plan.lineup,plan.shape);
    drawSlots();
    updateOdds();
  };
  controls.forEach((id,i)=>{
    const input=$('po-'+id);
    input.selectedIndex=plan.settings[i];
    input.onchange=()=>{plan.settings[i]=input.selectedIndex;updateOdds()};
  });
  function drawSlots(){
    const available=[...plan.lineup.map(s=>s.p),...bench(plan.lineup)];
    $('match-slots').innerHTML=plan.lineup.map(({p,role},i)=>{
      const option=q=>`<option value="${q.id}" ${q===p?'selected':''}>${q.name} · ${fit(q,role)}</option>`;
      return `<label>${role}<select aria-label="${role} · ${p.name}" data-slot="${i}" class="${p.roles.includes(role)?'':'misfit'}">
        <optgroup label="Starting XI">${available.slice(0,11).map(option).join('')}</optgroup>
        <optgroup label="Bench">${available.slice(11).map(option).join('')}</optgroup></select></label>`;
    }).join('');
  }
  $('match-slots').onchange=e=>{
    const i=+e.target.dataset.slot,target=plan.lineup[i],p=players[+e.target.value];
    const other=plan.lineup.find(s=>s.p===p);
    if(other)other.p=target.p;
    target.p=p;
    drawSlots();
    $('match-slots').querySelectorAll('select')[i].focus({preventScroll:true});
    updateOdds();
  };
  function updateOdds(){
    const chance=finalOdds(finalRates(plan));
    $('report').querySelector('.odds').innerHTML=`<span>Waterford<b>${chance}%</b></span><span>${opp.name}<b>${100-chance}%</b></span>`;
    $('report').querySelector('.duel-bar div').style.width=chance+'%';
    const {notes}=tactics(false,plan.lineup,bench(plan.lineup),plan.settings);
    $('match-tip').textContent=notes.find(n=>n.startsWith('Out of position')||n.startsWith('Check the goalkeeping'))||'';
    $('kickoff').textContent='Kick off →';
  }
  drawSlots();
  updateOdds();
  $('kickoff').onclick=()=>{
    plan.result=playDecider(plan);
    plan.index=0;speed=1;paused=false;
    showFinal();
  };
}

// Build one timeline at kick-off. Pausing, skipping or resuming never resamples it.
function playDecider(plan,random=Math.random,goals=cupGoals){
  const [a,b]=finalRates(plan),opponent=plan.opponent.name;
  const shares=scorerShares(plan.lineup);
  const frames=[],log=[];
  let gf=0,ga=0,pens=null;
  function frame(clock,message,record=false){
    if(record)log.push({clock,message});
    frames.push({clock,message,gf,ga,pens:pens?.slice(),entries:log.length});
  }
  function period(start,end){
    const events=[];
    for(const [ours,rate] of [[true,a],[false,b]]){
      const count=goals(rate*(end-start)/90);
      for(let i=0;i<count;i++)events.push({ours,minute:start+1+Math.floor(random()*(end-start))});
    }
    events.sort((x,y)=>x.minute-y.minute);
    for(let minute=start+1;minute<=end;minute++){
      while(events[0]?.minute===minute){
        const {ours}=events.shift();
        let message;
        if(ours){
          gf++;
          let draw=random();
          const i=shares.findIndex(w=>(draw-=w)<0);
          const scorer=plan.lineup[i<0?shares.findLastIndex(w=>w>0):i].p;
          message=scorer.last+' scores for Waterford!';
        }else{
          ga++;
          message=opponent+' score.';
        }
        frame(minute+'′',message,true);
      }
      if(minute%15===0&&minute<end&&frames.at(-1)?.clock!==minute+'′'){
        frame(minute+'′',gf===ga?'Still level.':gf>ga?'Waterford lead.':'Waterford need a goal.');
      }
    }
  }
  frame('Kick-off','A Premier Division place is on the line.');
  period(0,45);
  frame('Half-time',gf===ga?'Nothing between the sides.':gf>ga?'The Blues go in ahead.':'The Blues trail at the break.');
  period(45,90);
  const extra=gf===ga;
  if(extra){
    frame('90′','All square. Thirty more minutes.',true);
    period(90,105);
    frame('105′','Half-time in extra time.');
    period(105,120);
    if(gf===ga){
      pens=[0,0];
      frame('120′','Penalties will decide who stays up.',true);
      const takers=plan.lineup.map(s=>s.p).sort((a,b)=>b.attrs[1]-a.attrs[1]);
      const first=random()<.5?0:1;
      for(let round=1;;round++){
        for(const side of [first,1-first]){
          const scored=random()<.75;
          if(scored)pens[side]++;
          const who=side?opponent:takers[(round-1)%takers.length].last;
          frame((round>5?'Sudden death · ':'Penalty ')+round,who+(scored?' convert'+(side?'':'s')+'.':' miss'+(side?'':'es')+'.'),true);
          const left=Math.max(0,5-round);
          if(pens[side]>pens[1-side]+left+(side===first?1:0)||pens[1-side]>pens[side]+left)break;
        }
        if(Math.abs(pens[0]-pens[1])>Math.max(0,5-round))break;
      }
    }
  }
  const survived=pens?pens[0]>pens[1]:gf>ga;
  const score='Waterford '+gf+'–'+ga+' '+opponent+(pens?' · '+pens.join('–')+' on penalties':extra?' · After extra time':'');
  frame('Full-time',survived?'Waterford stay up!':opponent+' go up. Waterford are relegated.');
  return {opponent,survived,score,frames,log};
}

function finalLog(entries){
  return entries.map(e=>`<li><b>${e.clock}</b> ${e.message}</li>`).join('');
}
function showFinal(){
  const plan=playoff,{opponent,frames,log}=plan.result;
  $('results').scrollTop=0;
  $('report').innerHTML=`
    <div class="eyebrow">Survival play-off</div>
    <h2 id="headline" class="tie-heading">Waterford v ${opponent}</h2>
    <section class="tie-card tie-live" aria-live="polite">
      <small id="tie-clock"></small><strong id="tie-score"></strong>
      <b id="tie-pens"></b><div id="tie-news"></div>
    </section>
    <div id="controls"><button id="pause">Pause</button><button id="speed">1×</button>
    <button id="next">Next</button><button id="skip">Skip to result</button></div>
    <ol class="tie-log" id="tie-log" aria-label="Match events"></ol>`;
  function advance(){
    if(plan.index<frames.length-1)plan.index++;
    paint();
  }
  function paint(){
    stopPlayback();
    const f=frames[plan.index];
    $('tie-clock').textContent=f.clock;
    $('tie-score').textContent=f.gf+' – '+f.ga;
    $('tie-pens').textContent=f.pens?'Penalties · '+f.pens.join(' – '):'';
    $('tie-news').textContent=f.message;
    $('tie-log').innerHTML=finalLog(log.slice(0,f.entries).reverse());
    if(plan.index===frames.length-1){
      $('controls').innerHTML='<button class="primary" id="read">Read the board’s verdict →</button>';
      $('read').onclick=()=>{plan.complete=true;finish()};
      return;
    }
    $('pause').textContent=paused?'Resume':'Pause';
    $('speed').textContent=speed+'×';
    if(!paused)timer=setTimeout(advance,1700/speed);
  }
  $('pause').onclick=()=>{paused=!paused;paint()};
  $('speed').onclick=()=>{speed=speed===4?1:speed*2;paint()};
  $('next').onclick=advance;
  $('skip').onclick=()=>{plan.index=frames.length-1;paint()};
  paint();
}
function finalRecap(plan){
  return `<section class="tie-card"><small>Survival play-off</small>
    <h3>${plan.result.score}</h3>
    <details><summary>Match events and XI</summary>
      <ol class="tie-log">${finalLog(plan.result.log)}</ol>
      <b>${plan.shape} · ${$('style').options[plan.settings[0]].text}</b>
      <p>${plan.lineup.map(s=>s.p.last).join(' · ')}</p>
    </details></section>`;
}
$('results').addEventListener('close',()=>{
  if(playoff&&!playoff.complete)$('resume-final').hidden=false;
});
$('resume-final').onclick=()=>{
  $('resume-final').hidden=true;
  $('results').showModal();
  prepareFinal(season.at(-1));
};
