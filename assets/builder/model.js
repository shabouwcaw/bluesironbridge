// Fixed random draws make comparisons between two lineups reproducible.
const club = 'Waterford FC';
const trials = 2000;
// A points-only projection uses identical draws to a full forecast. Remember
// each season's seed so the market can skip the other 144 fixtures per trial.
const trialSeeds=[];
function forecast(attack, defence, playable=false, trend=0, spread=.2, pointsOnly=false) {
  let seed = 2027;
  function random() {
    if(playable)return Math.random();
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return ((seed >>> 0) + .5) / 4294967296;
  }
  function noise(sd) {
    return Math.exp(sd * Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random()));
  }
  function goals(rate) {
    let mass = Math.exp(-rate), u = random(), n = 0;
    while ((u -= mass) > 0 && n < 40) mass *= rate / ++n;
    return n;
  }
  const teams = Object.entries(league.teams).map(([name,[a,concede]]) =>
    ({name,a,concede,total:0,difference:0,scored:0}));
  const us = teams.find(t => t.name === club);
  const games = league.fixtures.map(([date,venue,name]) => {
    const opponent = teams.find(t => t.name === name);
    return {date,venue,name,w:0,d:0,home:venue==='H'?us:opponent,away:venue==='A'?us:opponent};
  });
  const rivals = teams.filter(t => t!==us);
  const path = games.map(()=>0);
  const places=teams.map(()=>0);
  const pointsCount=Array(3*games.length+1).fill(0);
  const matchdayCounts=!playable&&!pointsOnly?games.map((_,j)=>new Uint16Array(3*(j+1)+1)):null;
  let top = 0, bottom = 0;
  const order=()=>[...teams].sort((a,b)=>b.p-a.p||b.gd-a.gd||b.gf-a.gf);

  function adjustForDate(index){
    const shift=Math.exp(trend*.018*index/35);
    us.at=initialAttack*shift;
    us.def=initialDefence/shift;
  }
  let initialAttack,initialDefence;
  function match(h,a) {
    const x = goals(league.home*h.at*a.def);
    const y = goals(league.away*a.at*h.def);
    const diff = x-y;
    h.gf += x;
    a.gf += y;
    h.gd += diff;
    a.gd -= diff;
    h.p += diff>0 ? 3 : +(diff===0);
    a.p += diff<0 ? 3 : +(diff===0);
    if(playable){
      h.w+=diff>0; a.w+=diff<0;
      h.d+=diff===0; a.d+=diff===0;
      return [x,y];
    }
  }
  for (let i=0;i<trials;i++) {
    if(!playable)trialSeeds[i]=seed;
    for (const t of teams) {
      t.at=t.a*noise(t===us?spread:.2);
      t.def=t.concede*noise(t===us?spread:.2);
      t.p=t.gd=t.gf=t.w=t.d=0;
    }
    us.at*=attack;
    us.def*=defence;
    initialAttack=us.at; initialDefence=us.def;
    if(playable){
      // Rotate the eight remaining clubs around Waterford's opponent.
      // Reversing home advantage on away dates gives two home and two away each.
      return games.map((g,index)=>{
        adjustForDate(index);
        const [home,away]=match(g.home,g.away);
        const k=rivals.indexOf(g.home===us?g.away:g.home);
        for(let i=1;i<=4;i++){
          const a=rivals[(k+i)%9], b=rivals[(k+9-i)%9];
          if(g.home===us)match(a,b); else match(b,a);
        }
        const table=order().map(({name,p,gf,gd,w,d})=>({name,p,gf,gd,w,d}));
        return {name:g.name,date:g.date,venue:g.venue,home,away,table,rank:table.findIndex(t=>t.name===club)+1,
          gf:g.home===us?home:away,ga:g.home===us?away:home};
      });
    }
    games.forEach((g,j)=>{
      adjustForDate(j);
      const before = us.p;
      match(g.home,g.away);
      if(pointsOnly)return;
      g.w += us.p-before===3;
      g.d += us.p-before===1;
      path[j]+=us.p/trials;
      matchdayCounts[j][us.p]++;
    });
    if(pointsOnly){
      us.total+=us.p;
      if(trialSeeds[i+1]!==undefined)seed=trialSeeds[i+1];
      else if(i+1<trials){
        // Two games per ordered pair of rivals, with two goal draws each.
        for(let k=0;k<4*rivals.length*(rivals.length-1);k++)random();
      }
      continue;
    }
    for (const h of rivals) for (const a of rivals) if (a!==h) {
      match(h,a);
      match(h,a);
    }
    for (const t of teams) {
      t.total+=t.p;
      t.difference+=t.gd;
      t.scored+=t.gf;
    }
    const place=order().indexOf(us)+1;
    pointsCount[us.p]++;
    places[place-1]++;
    top+=place<=4;
    bottom+=place>=9;
  }
  if(pointsOnly)return us.total/trials;
  const range=matchdayCounts.map(counts=>{
    let total=0,low;
    for(let points=0;points<counts.length;points++){
      total+=counts[points];
      if(low===undefined&&total>=.1*trials)low=points;
      if(total>=.9*trials)return [low,points];
    }
  });
  teams.sort((a,b)=>b.total-a.total||b.difference-a.difference||b.scored-a.scored);
  return {teams,us,games,path,range,top,bottom,places,pointsCount,rank:teams.indexOf(us)+1};
}

function pointsFor([attack,defence,,trend,spread]){
  return +forecast(attack,defence,false,trend,spread,true).toFixed(1);
}
