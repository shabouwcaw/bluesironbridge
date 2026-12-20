const ordinal=n=>n+((n%100>=11&&n%100<=13)?'th':['','st','nd','rd'][n%10]||'th');
const shortName=name=>name==="Bohemian FC"?"Bohemians":name==="St. Patrick's Athletic"?"St Pat’s":name.replace(' FC','');
const fixture=g=>`${g.venue==='H'?'Waterford':shortName(g.name)} ${g.home}–${g.away} ${g.venue==='A'?'Waterford':shortName(g.name)}`;
const scorerText=g=>g.goals.map(({p,minute})=>p.last+' '+minute+'′').join(', ');
let season,day,timer,paused,speed;
// Expected goal shares for players without a full season of Irish league data.
const roleShare={GK:0,CB:.04,LB:.035,RB:.035,LWB:.06,RWB:.06,DM:.05,CM:.07,LM:.09,RM:.09,AM:.13,LW:.14,RW:.14,ST:.20};
function scorerShares(lineup){
  const shares=[],fallback=[];
  for(const {p,role} of lineup){
    const e=p.evidence;
    const confidence=e.teamGoals&&p.roles.includes(role)?Math.min(1,e.minutes/2400):0;
    const observed=confidence?(e.goals||0)/e.teamGoals:0;
    const prior=roleShare[role]*p.attrs[1]/65;
    shares.push(role==='GK'?0:confidence*observed);
    // A goalless season should still leave a small chance next year.
    fallback.push(Math.max(1-confidence,observed?0:.1)*prior);
  }
  // Fill the unaccounted share first. Bound the adjustment so one newcomer
  // cannot inherit all the goals of several departed players.
  const sum=values=>values.reduce((a,b)=>a+b,0);
  const missing=sum(fallback);
  const scale=missing?Math.max(.5,Math.min(1.5,(1-sum(shares))/missing)):0;
  const weights=shares.map((share,i)=>share+scale*fallback[i]);
  if(!sum(weights))return lineup.map(()=>1/lineup.length);
  // Renormalise for different XIs. Limit concentration in lone-striker shapes
  // without placing a hard limit on the number of goals a player can score.
  const probs=weights.map(()=>0);
  let remaining=1;
  const limit=1/Math.min(3,weights.filter(Boolean).length);
  while(sum(weights)>0){
    const total=sum(weights);
    const largest=weights.indexOf(Math.max(...weights));
    if(weights[largest]*remaining<=limit*total){
      return probs.map((p,i)=>p+remaining*weights[i]/total);
    }
    probs[largest]=limit;
    weights[largest]=0;
    remaining-=limit;
  }
  return probs;
}
function goalscorers(count,shares=scorerShares(xi)){
  return Array.from({length:count},()=>{
    let n=Math.random();
    const index=shares.findIndex(w=>(n-=w)<0);
    return {p:xi[index<0?shares.findLastIndex(w=>w>0):index].p,minute:1+Math.floor(Math.random()*90)};
  }).sort((a,b)=>a.minute-b.minute);
}
function standings(g){
  return `<table><thead><tr><th>Premier Division</th><th>W</th><th>D</th><th>L</th><th>GD</th><th>Pts</th></tr></thead><tbody>
    ${g.table.map((t,i)=>`<tr class="${t.name===club?'highlight':''}"><td>${i+1}. ${shortName(t.name)}</td><td>${t.w}</td><td>${t.d}</td><td>${day-t.w-t.d}</td><td>${t.gd>0?'+':''}${t.gd}</td><td><b>${t.p}</b></td></tr>`).join('')}
  </tbody></table>`;
}
const raceName=t=>shortName(t.name);
const pointsText=n=>n+' point'+(n===1?'':'s');
function raceMargin(a,b){
  const gap=a.p-b.p;
  if(gap)return 'by '+pointsText(gap);
  if(a.gd!==b.gd)return 'on goal difference';
  if(a.gf!==b.gf)return 'on goals scored';
  return 'on a tie-break';
}
// Only Waterford's goals have times. A late goal in a draw needn't be the equaliser.
function matchStory(g){
  if(!Number.isFinite(g.gf)||!Number.isFinite(g.ga))return '';
  const past=season.slice(0,day-1);
  const goals=g.goals||[],late=goals.at(-1),won=g.gf>g.ga;
  const scorers=new Map();
  for(const {p} of goals)scorers.set(p,(scorers.get(p)||0)+1);
  for(const [p,n] of scorers){
    if(n>=3)return n===3?'A hat-trick for '+p.last+'!':p.last+' scores '+n+' for the Blues!';
    const before=past.reduce((sum,m)=>sum+(m.goals?.filter(goal=>goal.p===p).length||0),0);
    if(!before&&purchases.includes(p))return p.last+' opens his league account for the Blues.';
    if(before<10&&before+n>=10)return p.last+' reaches double figures in the league.';
    if(before+n>=15&&Math.floor(before/5)<Math.floor((before+n)/5))
      return p.last+' takes his league tally to '+(before+n)+'.';
  }
  if(late?.minute>=85&&(g.gf===g.ga||g.gf===g.ga+1))
    return late.p.last+' scores in the '+ordinal(late.minute)+' minute as Waterford take '+(won?'all three points.':'a point.');

  function run(test){
    let n=0;
    for(let i=past.length-1;i>=0&&past[i]&&test(past[i]);i--)n++;
    return n;
  }
  const winless=run(m=>m.gf<=m.ga);
  if(won&&winless>=4)return 'The Blues end a '+winless+'-game wait for a win.';
  if(goals.length&&run(m=>m.gf===0)>=3)return goals[0].p.last+' ends Waterford’s scoring drought.';
  if(!g.ga){
    const clean=run(m=>m.ga===0)+1;
    if(clean>=3)return clean+' clean sheets in a row for Waterford.';
    if(past.length>=3&&past.slice(-3).filter(m=>m.ga===0).length===2)
      return 'Three clean sheets in four for the Blues.';
  }
  if(won){
    const wins=run(m=>m.gf>m.ga)+1;
    if(wins>=3)return wins+' straight wins for the Blues!';
  }
  const double=[...scorers].find(([,n])=>n===2);
  if(double){
    const [p]=double;
    return past.at(-1)?.goals?.filter(goal=>goal.p===p).length===2?
      'Back-to-back braces for '+p.last+'!':p.last+' scores twice for Waterford.';
  }
  if(!won&&winless>=4&&winless%2===0)return (winless+1)+' games without a win for Waterford.';
  if(g.gf>=g.ga){
    const unbeaten=run(m=>m.gf>=m.ga)+1;
    if(unbeaten>=5&&unbeaten%2)return 'The Blues go '+unbeaten+' games unbeaten.';
  }
  return '';
}
// A points tie leaves the tiebreakers in play, even with one match left.
function clinched(g,place,left){
  return g.rank<=place&&g.table[g.rank-1].p>g.table[place].p+3*left;
}
function story(g){
  const last=season[day-2],left=36-day,{rank,table}=g;
  if(!last)return matchStory(g)||(g.gf===g.ga?'A point to open the campaign.':g.gf>g.ga?'The Blues are off to a winning start.':'A tough opening night at the RSC.');
  const us=table[rank-1],[first,second,,fourth,fifth]=table;
  const [safe,playoff,down]=table.slice(-3);
  const secured=place=>clinched(g,place,left);
  const justSecured=place=>secured(place)&&!clinched(last,place,left+1);
  const reachable=t=>t.p<=us.p+3*left;
  const placed=rank<last.rank?'climb to':rank>last.rank?'slip to':'stay';
  const position=(day%2?'Waterford ':'The Blues ')+placed+' '+ordinal(rank);
  const chase=t=>'trail '+raceName(t)+' '+raceMargin(t,us);
  const lead=t=>'lead '+raceName(t)+' '+raceMargin(us,t);
  if(!left){
    if(rank===1)return 'Champions! Waterford finish above '+raceName(second)+' '+raceMargin(us,second)+'.';
    if(rank===10)return 'Waterford finish bottom and are relegated.';
    if(rank===9)return 'Ninth for Waterford. A play-off will decide survival.';
    if(rank===8)return 'Waterford stay up '+raceMargin(us,playoff)+'!';
    return 'That’s the final whistle. Waterford finish '+ordinal(rank)+'.';
  }
  if(justSecured(1))return 'Waterford are champions with '+left+' to play!';
  if(justSecured(4)&&rank>2)return 'Waterford have secured a top-four finish with '+left+' to play.';
  if(justSecured(8)&&rank>4)return 'The Blues are mathematically safe with '+left+' to play!';
  if(rank===10&&!reachable(playoff))return 'Waterford are relegated. Ninth is out of reach.';
  if(rank===9&&!reachable(safe)&&secured(9))return 'Ninth is settled. Waterford will face the play-off.';
  const moment=matchStory(g);
  if(moment)return moment;
  if(rank===10){
    if(day%2)return playoff.p===us.p?'Waterford are level on points with '+raceName(playoff)+' in ninth.':
      'Bottom for the Blues, '+pointsText(playoff.p-us.p)+' from the play-off spot.';
    return 'The Blues are bottom and '+chase(playoff)+' for the play-off spot.';
  }
  if(rank===9){
    if(!reachable(safe))return 'Eighth is out of reach. The Blues '+lead(down)+' for the play-off spot.';
    if(!secured(9)&&day%2&&us.p-down.p<safe.p-us.p)
      return 'Waterford sit ninth and '+lead(down)+' in the fight to avoid the drop.';
    if(safe.p>us.p)return position+', '+pointsText(safe.p-us.p)+' behind '+raceName(safe)+' in eighth.';
    return position+' and '+chase(safe)+' for safety.';
  }
  if(rank===1){
    if(secured(1))return 'The champions have '+pointsText(us.p)+' with '+left+' to play.';
    if(last.rank!==1)return 'Waterford go top and '+lead(second)+'!';
    if(day%2&&us.p>second.p)return 'Waterford stay '+pointsText(us.p-second.p)+' clear at the top.';
    return 'The Blues '+lead(second)+' in the title race.';
  }
  if(rank===2&&reachable(first))return position+' and '+chase(first)+' in the title race.';
  if(rank<=4){
    if(last.rank>4)return 'Waterford climb into the top four with '+left+' to play.';
    if(!secured(4))return position+' and '+lead(fifth)+' in the top-four race.';
    return reachable(table[rank-2])?position+' and '+chase(table[rank-2])+' for '+ordinal(rank-1)+'.':
      'A top-four finish is secure. Waterford sit '+ordinal(rank)+' on '+us.p+' points.';
  }
  if(!secured(8)&&(rank===8||!reachable(fourth)||us.p-playoff.p<fourth.p-us.p))
    return position+' and '+lead(playoff)+' for safety.';
  if(rank===5&&reachable(fourth))return position+' and '+chase(fourth)+' for fourth.';
  const next=table[rank-2];
  if(reachable(next))return position+' and '+chase(next)+' for '+ordinal(rank-1)+'.';
  if(secured(rank))return 'Waterford are guaranteed to finish '+ordinal(rank)+'.';
  return position+' and '+lead(table[rank])+' with '+left+' to play.';
}
function leagueStory(table,final,resolved=false){
  const [first,second,,,fifth,,,safe,playoff,down]=table;
  const name=raceName,lead=raceMargin(first,second),margin=raceMargin(safe,playoff);
  if(!final){
    const available=3*(36-day);
    const race=first.name===club||(second.name===club&&first.p-second.p<=available)?
      name(table[3])+' hold fourth '+raceMargin(table[3],fifth)+' over '+name(fifth)+'.':
      first.p-second.p>available?name(first)+' have clinched the title.':
      name(first)+' lead '+name(second)+' '+lead+'.';
    // The main commentary already handles Waterford's relegation or play-off spot.
    if(playoff.p-down.p>available)return down.name===club?race:race+' '+name(down)+' are relegated.';
    if(safe.p-playoff.p>available&&[playoff,down].some(t=>t.name===club))return race;
    const bottom=safe.p-playoff.p>available?name(playoff)+' lead '+name(down)+' '+raceMargin(playoff,down)+' for ninth.':
      safe.name===club||playoff.name===club?name(down)+' trail '+name(playoff)+' '+raceMargin(playoff,down)+' at the bottom.':
      name(safe)+' hold eighth '+margin+' over '+name(playoff)+'.';
    return race+' '+bottom;
  }
  const title=name(first)+' win the title'+(first.p===second.p?
    ' '+lead+' after finishing level with '+name(second)+' on '+first.p+' points.':
    ', '+pointsText(first.p-second.p)+' clear of '+name(second)+'.');
  const bottom=[
    down.name!==club?name(down)+' go down'+(playoff.p===down.p?' '+raceMargin(playoff,down):'')+'.':'',
    resolved?'':name(playoff)+' face the play-off.',
    safe.name!==club?name(safe)+' stay up '+margin+'.':''
  ].filter(Boolean).join(' ');
  return '<h3>Title and relegation</h3><p>'+title+'</p><p>'+bottom+'</p>';
}
function signingResults(tally){
  if(!purchases.length)return '';
  // The XI is fixed for all league matches. The play-off has a separate line-up.
  const role=p=>xi.find(s=>s.p===p)?.role;
  const defensive=p=>['GK','LB','CB','RB'].includes(role(p));
  const showClean=purchases.some(defensive);
  const clean=season.filter(g=>g.ga===0).length;
  return `<h3>Your signings</h3>
    <table class="signing-results" aria-label="League stats for your signings">
      <thead><tr><th>Player</th><th>Fee</th><th>Goals</th>${showClean?'<th>Clean<br>sheets</th>':''}</tr></thead>
      <tbody>${purchases.map(p=>{
        const stats=role(p)?'<td>'+(tally.get(p)||0)+'</td>'+(showClean?'<td>'+(defensive(p)?clean:'—')+'</td>':''):
          '<td colspan="'+(showClean?2:1)+'">Bench</td>';
        return '<tr><th scope="row">'+p.name+'</th><td>'+(p.price?money(p.price):'Free')+'</td>'+stats+'</tr>';
      }).join('')}</tbody>
    </table>`;
}
function seasonContext(result,us){
  const mean=+(result.us.total/trials).toFixed(1);
  const gap=+(us.p-mean).toFixed(1);
  const change=changesFromOpening(mean);
  const higher=gap<0;
  const count=result.pointsCount.reduce((sum,n,i)=>sum+((higher?i>us.p:i<us.p)?n:0),0);
  const share=100*count/trials;
  const percent=share>=99.5&&count<trials?'Over 99':Math.round(share);
  const comparison=gap===0?'Right on the forecast':Math.abs(gap).toFixed(1)+' points '+(higher?'below':'above')+' forecast';
  const close=season.filter(m=>higher?m.ga===m.gf+1:m.gf===m.ga+1).length;
  const scored=us.gf-Math.round(result.us.scored/trials);
  const conceded=us.gf-us.gd-Math.round((result.us.scored-result.us.difference)/trials);
  const swing=n=>(n>0?'+':'')+n;
  return `<section class="forecast-change season-context">
    <strong>${comparison}</strong>
    <p>${percent}% of ${trials.toLocaleString('en-IE')} simulations finished ${higher?'above':'below'} ${us.p} points.</p>
    <div class="season-deltas"><span>Scored <b>${swing(scored)}</b></span><span>Conceded <b>${swing(conceded)}</b></span><span>One-goal ${higher?'losses':'wins'} <b>${close}</b></span></div>
    ${change?'<p>Forecast · '+openingPoints.toFixed(1)+' → '+mean.toFixed(1)+' ('+pointDelta(change)+')</p>':''}
    <div class="exports"><button id="again" title="Play again with this squad">Replay season</button><button id="view">View forecast</button></div>
  </section>`;
}
function stopPlayback(){clearTimeout(timer)}
function schedule(){
  stopPlayback();
  if(!paused&&day<36)timer=setTimeout(()=>{day++;matchday()},2200/speed);
}
function matchday(){
  const g=season[day-1],line=story(g);
  g.commentary=season[day-2]?.commentary===line?
    'Waterford sit '+ordinal(g.rank)+' on '+pointsText(g.table[g.rank-1].p)+' with '+(36-day)+' to play.':line;
  $('round').textContent='Matchday '+day+' of 36 · '+g.date.slice(8)+'/'+g.date.slice(5,7);
  $('progress').value=day;
  $('score').innerHTML=`<h2 id="headline">${fixture(g)}</h2>${g.goals.length?'<p>'+scorerText(g)+'</p>':''}<strong>${g.commentary}</strong>`;
  $('score').getAnimations().forEach(a=>a.cancel());
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)$('score').animate([{opacity:.3,transform:'translateY(5px)'},{opacity:1,transform:'none'}],260);
  $('live').innerHTML=(day>=30&&day<36?'<p class="race">'+leagueStory(g.table,false)+'</p>':'')+standings(g);
  if(day===36){
    stopPlayback();
    $('controls').innerHTML='<button class="primary" id="read">Read season report →</button>';
    if(g.rank===9)$('read').textContent='Prepare for the play-off →';
    $('read').onclick=finish;
    if(!paused)timer=setTimeout(finish,2300);
  }else schedule();
}
function play(){
  stopPlayback();
  playoff=null;
  $('resume-final').hidden=true;
  season=forecast(...tactics(true).rates);
  const shares=scorerShares(xi);
  for(const g of season)g.goals=goalscorers(g.gf,shares);
  day=1;speed=1;paused=false;
  $('edit').hidden=true;
  $('report').innerHTML=`<div class="eyebrow" id="round"></div><progress id="progress" max="36"></progress>
    <div id="score" aria-live="polite"></div><div id="controls">
    <button id="pause">Pause</button><button id="speed" aria-label="Change playback speed">1×</button><button id="next">Next</button><button id="skip">Skip to end</button></div><div id="live"></div>`;
  $('pause').onclick=()=>{paused=!paused;$('pause').textContent=paused?'Resume':'Pause';schedule()};
  $('speed').onclick=()=>{speed=speed===4?1:speed*2;$('speed').textContent=speed+'×';schedule()};
  $('next').onclick=()=>{day++;matchday()};
  $('skip').onclick=finish;
  matchday();
  if(!$('results').open)$('results').showModal();
  $('results').scrollTop=0;
}
function finish(){
  stopPlayback();
  day=36;
  const g=season.at(-1),rank=g.rank,us=g.table[rank-1],ga=us.gf-us.gd;
  if(rank===9&&!playoff?.complete)return prepareFinal(g);
  const decider=rank===9?playoff.result:null;
  const tally=new Map();
  let run=0,streak=0,biggest=null;
  for(const m of season){
    run=m.gf>=m.ga?run+1:0;
    streak=Math.max(streak,run);
    if(m.gf>m.ga&&(!biggest||m.gf-m.ga>biggest.gf-biggest.ga))biggest=m;
    for(const goal of m.goals)tally.set(goal.p,(tally.get(goal.p)||0)+1);
  }
  const top=[...tally].sort((a,b)=>b[1]-a[1])[0];
  const forecastResult=forecast(...tactics().rates);
  const title=rank===1?'The Blues are champions!':rank<=4?'Waterford make the top four':rank===10?'The Blues finish bottom':rank===9?(decider.survived?'Waterford stay up!':'Waterford are relegated'):rank===8?'The Blues avoid the play-off':rank<7?'Waterford climb the table':'Seventh again for the Blues';
  const topScorer=top?top[0].name+' · '+top[1]+' of '+us.gf+' goals':'No goals';
  const lonergan=top&&top[0]!==tommy&&!sale&&xi.some(s=>s.p===tommy)?['Lonergan',(tally.get(tommy)||0)+' of '+us.gf+' goals']:null;
  const verdict=boardReport(rank,us.p,decider);
  const context=seasonContext(forecastResult,us);
  const stats=[['Points',us.p,43],['Goals scored',us.gf,54],['Goals conceded',ga,61],['Position',rank,7]];
  $('report').innerHTML=`
    <div class="eyebrow">Season review · 2027</div>
    <h2 id="headline">${title}</h2>
    <div class="record">${ordinal(rank)} · ${us.p} points · ${us.w}W ${us.d}D ${36-us.w-us.d}L</div>
    <div class="exports"><button id="share">Share my results</button><button id="download">Download image</button><button id="copy">Copy XI link</button></div>
    <div id="shared" role="status"></div>
    ${decider?finalRecap(playoff)+verdict+context:context+verdict}
    <table><thead><tr><th>Waterford</th><th>2027</th><th>2026</th><th>Change</th></tr></thead><tbody>
    ${stats.map(([label,n,old],i)=>{const change=i===3?old-n:n-old;return `<tr><td>${label}</td><td><b>${i===3?ordinal(n):n}</b></td><td>${i===3?ordinal(old):old}</td><td>${change>0?'+':''}${change}</td></tr>`}).join('')}</tbody></table>
    <h3>League highlights</h3>
    <dl>${[['Biggest win',biggest?fixture(biggest):'No wins'],['Top scorer',topScorer],lonergan,['Unbeaten run',streak+' games']].filter(Boolean).map(([label,val])=>'<dt>'+label+'</dt><dd>'+val+'</dd>').join('')}</dl>
    ${signingResults(tally)}
    ${leagueStory(g.table,true,!!decider)}
    <details><summary>Final league table</summary>${standings(g)}</details>
    <details><summary>All 36 results and scorers</summary>${season.map((m,i)=>`<p><b>${i+1}. ${fixture(m)}</b>${m.goals.length?'<br>'+scorerText(m):''}</p>`).join('')}</details>`;
  $('edit').hidden=false;
  $('again').onclick=play;
  $('view').onclick=()=>simulate(true);
  bindSharing(g,us,decider,top);
  $('results').scrollTop=0;
}
$('play').onclick=play;
$('results').addEventListener('close',stopPlayback);
