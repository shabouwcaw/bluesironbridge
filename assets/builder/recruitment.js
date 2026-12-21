// Fan-game assumptions in euros per week. No individual salary or agent data.
// Opening window, December 2026. A source supports the football context.
// The decision to exclude a move is a game rule, not a claim about negotiations.
const retained='https://waterfordfc.ie/2026/11/11/waterford-fc-2026-retained-list/';
const summer='https://waterfordfc.ie/2026/07/29/summer-transfer-window-recap/';
const recentMoves=new Map([
  ['Kacper Radkowski',['Górnik Łęczna','https://www.gornikleczna.pl/posts/kacper-radkowski-zawodnikiem-gornika-leczna/6571']],
  ['Sam Sargeant',['Bohemians','https://bohemians.ie/bohemian-fc-complete-signing-of-goalkeeper-sam-sargeant/']],
  ['Gbemi Arubi',['Burton Albion','https://www.dundalkfc.com/arubi-transfer-to-burton-albion-confirmed']],
  ['Cian Kavanagh',['Finn Harps','https://donegalnews.com/cian-kavanagh-signs-for-harps/']],
  ['Kevin Long',['Cork City','https://www.corkcityfc.ie/pages/mens-first-team-squad']],
  ['Colm Whelan',['St Pat’s','https://mail.stpatsfc.com/news.php?id=10004']],
  ['Joseph Anang',['Reading','https://www.rte.ie/sport/soccer/2026/1210/1602434-loi-transfers-lee-steps-up-to-premier-with-galway-united/']],
  ['Paddy Barrett',['Galway United','https://www.galwayunitedfc.ie/news/paddy-barrett-returns-to-galway-united']],
  ['Conor Carty',['Halifax Town','https://fchalifaxtown.com/news/conor-carty-joins-the-shaymen/']],
  ['Deon Woodman',['Bromley','https://www.wealdstonefc.com/farewell-woodman-makes-bromley-move/']],
  ['Barney Stewart',['West Brom','https://falkirkfc.co.uk/barney-stewart-departs/']],
  ['Alassana Jatta',['Casa Pia','https://www.abola.pt/noticias/mercado-oficial-casa-pia-apresenta-goleador-proveniente-de-historico-ingles-2026072908451593633']],
  ['Linus Carlstrand',['AIK','https://ostersif.se/nyheter/osters-if-saljer-linus-carlstrand']]
]);
const exclusions=new Map([
  ['Sean Maguire',['Cork City','A long-term deal and previous rejected bids make this move unrealistic in our game.','https://www.corkindependent.com/2026/02/04/seani-extends-stay-with-cork-city-fc/']],
  ['Romeo Akachukwu',['Southampton','He returned from Colchester and scored for Southampton’s first team. A return to Waterford is outside this window’s recruitment plans.','https://www.southamptonfc.com/en/teams/profile/romeo-akachukwu']],
  ['Lucas Ness',['Notts County','A regular in League One. We have ruled out a mid-season move.','https://theanalyst.com/players/2840/lucas-ness']],
  ['Michael Cheek',['Bromley','Playing regularly in League One. We have ruled out a mid-season move.','https://theanalyst.com/players/2662/michael-cheek']],
  ['James Berry',['Forest Green','Already on a season-long loan from Wycombe.','https://www.fgr.co.uk/team/player/james-berry/']],
  ['Finlay Armstrong',['Recent exit','Left Waterford by mutual consent in July. No immediate return in this game.',summer]]
]);
for(const name of ['Jordan Houston','Dean McMenamy','Samuel Glenfield']){
  exclusions.set(name,['Released','Waterford let his contract expire. No immediate return in this game.',retained]);
}
// A loan needs a credible route. Never infer one from a discount or a former club.
const loanRoutes=new Map([
  ['Will Johnson',['Previous Waterford loan',retained]],
  ['Blair McKenzie',['Previous Waterford loan',retained]],
  ['Cian Barrett',['Previous Waterford loan',summer]],
  ['Maleace Asamoah',['Recent loan in Ireland','https://www.shamrockrovers.ie/news/maleace-asamoah-s-loan-spell-comes-to-an-end/']],
  ['Evan Watts',['Recent loan in Ireland','https://www.galwayunitedfc.ie/news/mens-first-team-squad-update']],
  ['Killian Barrett',['Recent loan at Slough','https://www.barrowafc.com/post/killian-barrett-joins-slough-town-on-loan']],
  ['Lucas Sibelius',['Recent loan at Varbergs','https://fotbolltransfers.com/nyheter/officiellt-varbergs-bois-lanar-lucas-sibelius/218846']]
]);
const contenders=new Set(['Shamrock Rovers','St Pat’s','Bohemians','Derry City','Shelbourne']);
function restriction(p){
  if(p.price===null)return null;
  const e=p.evidence;
  if(exclusions.has(p.name))return exclusions.get(p.name);
  if(recentMoves.has(p.name)){
    const [club,url]=recentMoves.get(p.name);
    return [club,'Recently signed for '+club+'. We have ruled out another move this window.',url];
  }
  if(p.kind==='Loan'){
    if(e.other>=1800||e.value>=350)return ['First-team prospect','Regular senior minutes abroad or a high valuation put this loan outside Waterford’s reach in the game.'];
    if(!loanRoutes.has(p.name))return ['No loan route','No recent evidence of a suitable loan move.'];
  }
  if(contenders.has(e.club)&&e.minutes>=2000&&e.end>=2027&&
    (p.marketRating>=84||(p.marketRating>=80&&e.end>=2028))){
    return [e.club,'A key player with '+e.minutes.toLocaleString('en-IE')+' league minutes and a contract listed to '+e.end+'. This game assumes '+e.club+' would keep him.'];
  }
  return null;
}
// Assumed recurring revenue allocated to wages after all other existing contracts.
// The only adjustable obligations are Lonergan and the new signings.
const annualWageAllocation=158600;
const weeklyLimit=annualWageAllocation/52;
const lonerganWage=1250;
const wageRoom=keepingLonergan=>weeklyLimit-(keepingLonergan?lonerganWage:0);
const roundPay=n=>Math.round(n/50)*50;
const offers=new Map();
const wages=new Map();
const wageBill=()=>purchases.reduce((sum,p)=>sum+wages.get(p.id),0);
const remainingPay=()=>wageRoom(sale===0)-wageBill();
function terms(p){
  const e=p.evidence;
  const rival=contenders.has(e.club);
  const overseas=!!p.route||!!(e.comp&&!['IR1','IR2'].includes(e.comp));
  const loan=p.kind==='Loan';
  const premium=e.value>=300?200:e.value>=200?100:0;
  // Higher-value overseas recruits compete for the same recurring wage budget.
  const marquee=overseas&&!loan&&p.price>=250000;
  const base=850*1.087**(p.marketRating-73)+premium+(marquee?roundPay(p.price/1000):0)+(rival?150:0)+(overseas?250:0);
  // A loan only charges Waterford's share. The parent club pays the balance.
  const weekly=loan?Math.max(350,roundPay(base*(overseas ? .70 : .60))):Math.max(450,roundPay(base));
  return {rival,overseas,loan,weekly,marquee};
}
function standardOffer(p){
  if(p.blocked)return {chance:0,pay:0,reasons:[p.blocked[1]]};
  const {rival,overseas,loan,weekly,marquee}=terms(p);
  const e=p.evidence;
  const reasons=[];
  let chance=66;
  function adjust(points,label){
    chance+=points;
    reasons.push((points>0?'+ ':'− ')+label);
  }
  // Estimate competition from everyone available, including players on the bench.
  const pool=players.filter(q=>q!==p&&(q.price===null||purchases.includes(q))&&(!sale||q!==tommy));
  const natural=xi.filter(s=>p.roles.includes(s.role));
  const opportunity=natural.some(s=>{
    const places=xi.filter(t=>t.role===s.role).length;
    return pool.filter(q=>fit(q,s.role,q.marketRating)>=p.marketRating).length<places;
  });
  if(!natural.length)adjust(-20,'No natural role in this shape');
  else if(opportunity)adjust(12,'Clear route into the XI');
  else adjust(-16,'Competition for minutes');
  if(p.former&&!loan&&!overseas)adjust(5,'Former Blue');
  if(loan)adjust(-10,'Parent club approval needed');
  else if(!p.price)adjust(12,'No transfer fee');
  else if(p.name==='Ryan Edmondson')adjust(-7,'Retained by St Pat’s for 2027');
  else if(e.end>=2027||p.name==='Richard Ferizaj')adjust(e.end>=2028?-14:-7,'Under contract in the data');
  if(e.comp==='IR2')adjust(10,'Step up from the First Division');
  if(rival&&p.price&&!loan)adjust(-21,'Recent spell at '+e.club);
  if(overseas)adjust(loan?-6:-15,'Move from abroad');
  if(!loan&&p.price&&(e.minutes>=2300||e.other>=2300))adjust(-8,'Established regular');
  if(p.marketRating>=79||e.value>=300)adjust(-Math.min(27,12+Math.max(0,p.marketRating-79)*3),'Strong competition for his signature');
  // A vacant shirt cannot overrule the selling club or guarantee a loan.
  let ceiling=90;
  if(loan)ceiling=opportunity?(overseas?35:50):20;
  else if(rival&&p.price)ceiling=e.minutes>=2000||p.marketRating>=80?10:25;
  else if(overseas&&p.kind==='Veteran'&&!p.price&&p.marketRating>=80){
    ceiling=p.marketRating>=83?5:10;
    reasons.push('Established international with other options');
  }
  else if(marquee){
    ceiling=e.end>=2028||e.other>=2200?5:10;
    reasons.push(e.end>=2028?'Multiple seasons left on contract':'High-value overseas transfer');
  }
  else if(overseas&&p.price){
    // Recruiting mid-season from a second tier abroad leaves less room to negotiate.
    const winterCompetition=['A2','BE2','DK2','NL2','PL2','TS2','E3G1','E3G2','SL1'].includes(e.comp);
    ceiling=e.other>=1800||p.marketRating>=79?15:winterCompetition?(e.end>=2027||e.value>=175?15:25):35;
  }
  else if(overseas)ceiling=e.value>=350?15:e.value>=200||e.other>=1800?30:45;
  else if(e.end>=2027&&e.minutes>=1800)ceiling=p.marketRating>=79?20:40;
  else if(e.comp==='IR2'&&(e.end>=2027||p.name==='Richard Ferizaj'))ceiling=45;
  else if(!e.minutes&&!e.other&&!e.value)ceiling=30;
  if(chance>ceiling)reasons.push(loan?'Loan depends on playing time and club approval':rival?'Difficult move from a rival':overseas?'Competing with clubs abroad':e.end||p.name==='Richard Ferizaj'?'Established player under contract':'Limited recent data');
  return {pay:weekly,chance:Math.min(ceiling,Math.max(5,Math.round(chance/5)*5)),reasons};
}
function quote(p){
  if(p.blocked)return {chance:0,pay:0};
  const previous=offers.get(p.id);
  if(previous)return previous;
  return standardOffer(p);
}
function affordable(p){
  return p.price!==null&&!p.blocked&&!purchases.includes(p)&&!offers.get(p.id)?.declined&&p.price<=funds()&&quote(p).pay<=remainingPay();
}
function wagePanel(p){
  if(p.blocked){
    const [label,why,url]=p.blocked;
    return `<p class="declined"><b>Unavailable · ${label}</b><br>${why}${url?' <a href="'+url+'">Source ↗</a>':''}</p>`;
  }
  const {pay,chance,reasons}=quote(p);
  const previous=offers.get(p.id);
  if(purchases.includes(p))return '<b>Signed · '+money(wages.get(p.id))+' / week</b>';
  if(previous?.declined)return '<p class="declined">Offer declined · Talks closed</p>';
  const cash=funds()-p.price, room=remainingPay()-pay;
  const short=[];
  if(cash<0)short.push(money(-cash)+' short on fees');
  if(room<0)short.push(money(-room)+'/week over the wage limit');
  return `<section class="terms">
    <div class="row"><b>${p.kind==='Loan'?'Loan · ':''}${p.price?money(p.price):'Free'}</b><b>${money(pay)}/wk</b>
    <button id="why-offer" aria-expanded="false" aria-controls="reasons">${chance}% chance</button></div>
    <p id="reasons" hidden>${reasons.join(' · ')}</p>
    ${loanRoutes.has(p.name)?'<p class="fine"><a href="'+loanRoutes.get(p.name)[1]+'">'+loanRoutes.get(p.name)[0]+'</a> · availability unconfirmed</p>':''}
    <p id="balance">${short.length?short.join(' · '):'Left · '+money(cash)+' in fees · '+money(room)+'/wk'}</p>
    <button id="offer" class="primary" ${short.length?'disabled':''}>Send offer</button>
  </section>`;
}
let refusalTimer;
function showRefusal(p){
  const toast=$('refusal');
  clearTimeout(refusalTimer);
  toast.hidden=false;
  toast.textContent=p.name+' declined. Talks closed.';
  refusalTimer=setTimeout(()=>toast.hidden=true,5000);
}
function sendOffer(p){
  if(!affordable(p))return;
  $('refusal').hidden=true;
  const {pay,chance}=quote(p);
  const declined=Math.random()*100>=chance;
  offers.set(p.id,{pay,chance,declined});
  if(declined){
    render();
    if($('profile').open){
      profile(p);
      $('bio').querySelector('.declined').scrollIntoView({block:'nearest'});
    }else{
      showRefusal(p);
    }
  }else{
    if($('profile').open)$('profile').close();
    wages.set(p.id,pay);
    purchases.unshift(p);
    market=false;
    render(p.last+' signed.',p);
    if(innerWidth<=800)$('grass').scrollIntoView({block:'center'});
  }
}
