// The bid preview and the actual transfer share the same replacement plan.
// Forecast a copy so viewing an offer never changes the XI or negotiation history.
function withoutLonergan(){
  const lineup=xi.map(s=>({...s}));
  const place=lineup.find(s=>s.p===tommy);
  let note='';
  if(place){
    const available=bench();
    const backup=available.sort((a,b)=>fit(b,place.role)-fit(a,place.role))[0];
    const wide=lineup.find(s=>s.p===players[8]&&s.role==='RM');
    if(wide&&place.role==='ST'&&available.includes(players[11])&&fit(backup,'ST')<72){
      place.p=wide.p;
      wide.p=players[11];
      note='Voilås up front · McLaughlin on the right';
    }else{
      place.p=backup;
      note=backup.last+' takes over at '+place.role+'.';
    }
  }
  return {lineup,note};
}

const selectedFee=()=>Number($('bid-fees').querySelector('input:checked').value);
$('sell').onclick=()=>{
  const {lineup}=withoutLonergan();
  // The chosen fee changes the club's cash, not the pre-signing XI.
  function outlook(rates){
    const {us,top,bottom}=forecast(...rates);
    const percent=n=>Math.round(100*n/trials)+'%';
    return {points:(us.total/trials).toFixed(1),top:percent(top),bottom:percent(bottom)};
  }
  const keep=outlook(tactics().rates);
  const sell=outlook(tactics(false,lineup,bench(lineup,true)).rates);
  const wagesLeft=wageRoom(false)-wageBill();
  function previewOffer(){
    const fee=selectedFee();
    $('accept').textContent='Accept '+money(fee);
    $('bid-summary').innerHTML=`
      <div class="bid-player"><strong>${tommy.rating}</strong><div><b>Tommy Lonergan</b>
      <div>ST · ${tommy.evidence.goals} league goals in 2026</div></div></div>
      <table><thead><tr><th>Your squad</th><th>Keep</th><th>Sell</th></tr></thead>
      <tbody><tr><td>Fees left</td><td>${money(funds())}</td><td>${money(funds()+fee)}</td></tr>
      <tr><td>Wages left / week</td><td>${money(remainingPay())}</td><td>${money(wagesLeft)}</td></tr>
      <tr class="highlight"><td>Expected points</td><td>${keep.points}</td><td>${sell.points}</td></tr>
      <tr><td>Top four chance</td><td>${keep.top}</td><td>${sell.top}</td></tr>
      <tr><td>Bottom two risk</td><td>${keep.bottom}</td><td>${sell.bottom}</td></tr></tbody></table>`;
  }
  $('bid-fees').onchange=previewOffer;
  previewOffer();
  $('bid').showModal();
  $('bid').scrollTop=0;
};
$('bid-close').onclick=()=>$('bid').close();
$('reject').onclick=()=>{
  $('bid').close();
  bidRejected=true;
  $('bid-status').textContent='Bid rejected';
  $('notice').textContent='';
};
$('accept').onclick=()=>{
  $('bid').close();
  $('fee').value=selectedFee();
  transact(selectedFee());
  $('keep').focus({preventScroll:true});
};

function boardReport(rank,points,playoffResult=null){
  const fees=spent(),pay=wageBill();
  const balance=sale-fees;
  const weekly=pay-(sale?lonerganWage:0);
  const annual=weekly*52;
  const net=balance-annual;
  const signed=n=>(n>0?'+':n<0?'−':'')+money(Math.abs(n));
  // Express spending as a share of the resources available, with no cliff at a
  // particular wage or fee. The two budgets remain separate during negotiation.
  const capacity=funds()+fees+52*wageRoom(!sale);
  const committed=fees+52*pay;
  const used=Math.round(100*committed/capacity)+'%';
  const playoff=rank===9?playoffResult:null;
  const relegated=rank===10||playoff?.survived===false;
  const difference=Math.abs(points-43);
  const margin=difference+(difference===1?' point':' points');
  const verdict=relegated?(net>0?'A surplus can’t make up for relegation':'Survival had to come first'):
    playoff?'Too close for comfort':
    rank===9?'Survival hangs on the play-off':
    rank===1?(net>0?'Silverware and a surplus':'A season for the history books'):
    rank<=4?(net>0?'Outstanding on both fronts':'A finish worth celebrating'):
    rank===8?'One place too close to the drop':
    rank<7?(net>0?'Stronger on the pitch and in the bank':rank===5?'Two places gained on last season':'One place gained on last season'):
    points===43?'Holding our ground':margin+(points>43?' better than':' short of')+' last season';

  // Grade the negotiation against the reported November bid in 20% steps.
  // Account for reinvestment separately so spending on players never changes
  // the grade for negotiating the very same fee.
  const november=600000;
  const premium=sale-november;
  const feeGrade=premium>=november*.6?'Exceptional':premium>=november*.4?'Strong':
    premium>=november*.2?'Good':'Modest';
  const spendGrade=committed===0?'None':committed<capacity/3?'Modest':
    committed<2*capacity/3?'Moderate':'High';
  const assessment=sale?'Lonergan fee<b>'+feeGrade+'</b>':'New spending<b>'+spendGrade+'</b>';
  const balanceLabel=net>0?'First-year surplus':net<0?'First-year cost':'First-year balance';
  const accounts=[
    ['Transfer income',money(sale)],['Transfer fees paid',money(fees)],
    ['Net transfers',signed(balance)],['Unspent fee budget',money(funds())],
    ['New wages / week',money(pay)],['Wages released / week',money(sale?lonerganWage:0)],
    ['Weekly wage change',signed(weekly)],['Annual wage change',signed(annual)],
    ['Signing budget used',used],
    ['First-year balance',signed(net)]
  ];
  return `<section class="board"><small>The board’s verdict</small><h3>${verdict}</h3>
    <div class="board-pair"><div>${assessment}</div><div>${balanceLabel}<b>${signed(net)}</b></div></div>
    ${sale?'<p>'+money(sale)+' · '+signed(premium)+' vs November</p>':''}
    <details><summary>Club finances · ${money(funds())} unspent</summary>
      <dl>${accounts.map(([k,v])=>'<dt>'+k+'</dt><dd>'+v+'</dd>').join('')}</dl>
      <p>Fees and 52 weeks of wages · ${money(committed)} of ${money(capacity)}.</p>
      <p>First-year balance = net transfers − annual wage change.</p>
    </details></section>`;
}
