function lineupLink(){
  return location.href.split('#')[0]+'#xi='+btoa(state());
}
if(location.hash.startsWith('#xi=')){
  const data=location.hash.slice(4);
  try{
    if(data.length>3000)throw Error();
    restore(atob(data));
    historyStack.length=0;
    $('undo').disabled=true;
    $('hint').textContent='Shared XI loaded. Reload to restore the opening side.';
  }catch{initialiseSquad();$('hint').textContent='Couldn’t open that lineup. Starting with the opening XI.'}
  try{history.replaceState(null,'',location.href.split('#')[0])}catch{location.hash=''}
}
// The link contains a compact season summary and the same XI as a lineup link.
// The preview service renders social cards from the same payload. Without it
// the game can still open direct links on a local or static-only host.
const previewOrigin=document.currentScript.dataset.previews;
function resultLink(result){
  const payload=btoa(JSON.stringify([JSON.parse(state()),result])).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  return previewOrigin?previewOrigin+'/r/'+payload:location.origin+location.pathname+'?result='+payload;
}
function resultSummary([rank,w,d,gf,ga,id,goals,outcome]){
  return 'My Waterford XI finished '+ordinal(rank)+' with '+(3*w+d)+' points. '+w+'W '+d+'D '+(36-w-d)+'L. '+gf+' scored, '+ga+' conceded.'+
    (outcome?' '+(outcome===1?'Stayed up':'Relegated')+' after the play-off.':'')+
    (goals?' Top scorer: '+players[id].name+' ('+goals+').':'');
}
async function seasonImage([rank,w,d,gf,ga,id,goals,outcome]){
  const canvas=document.createElement('canvas');
  canvas.width=1080;canvas.height=1350;
  const c=canvas.getContext('2d');
  const navy='#071e55',lime='#cafa63',blue='#1446da';
  function block(x,y,width,height,fill){c.fillStyle=fill;c.fillRect(x,y,width,height)}
  function write(text,x,y,size,color='white',align='left',max=970,weight=800){
    c.fillStyle=color;c.textAlign=align;
    c.font=weight+' '+size+'px Archivo, Arial, sans-serif';
    c.fillText(text,x,y,max);
  }
  const lineup=xi.map((s,i)=>{
    const svg=document.querySelectorAll('.shirt svg')[i].cloneNode(true);
    svg.setAttribute('width',100);svg.setAttribute('height',88);
    const image=new Image();
    image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg));
    return {...s,image};
  });
  const signings=purchases.map(p=>p.last).join(' · ');
  const setup=formationName(xi)+'   /   '+$('style').value;
  await Promise.all([document.fonts.ready,...lineup.map(s=>s.image.decode())]);
  block(0,0,1080,1350,navy);
  block(0,0,1080,12,lime);
  write('WATERFORD  /  2027',46,70,37,lime);
  write('SQUAD BUILDER',1034,70,28,'#bdd5ff','right');
  write(ordinal(rank)+' place',42,173,96,'white','left',560,900);
  write((3*w+d)+' pts',1034,173,90,lime,'right',400,900);
  block(0,207,1080,78,blue);
  const stats=[w+'W',d+'D',(36-w-d)+'L',gf+' GF',ga+' GA'];
  stats.forEach((value,i)=>{
    if(i)block(40+200*i,224,2,44,'#88a4ff');
    write(value,140+200*i,260,40,'white','center',180);
  });
  for(let i=0;i<10;i++)block(40,310+77*i,1000,77,i%2?'#10694f':'#177958');
  c.strokeStyle='#ffffff88';c.lineWidth=3;
  c.strokeRect(56,326,968,738);
  c.strokeRect(310,326,460,116);c.strokeRect(310,948,460,116);
  c.beginPath();c.moveTo(56,695);c.lineTo(1024,695);c.stroke();
  c.beginPath();c.arc(540,695,97,0,Math.PI*2);c.stroke();
  for(const s of lineup){
    const x=40+10*s.x,y=310+7.7*s.y;
    const neighbours=lineup.filter(t=>t!==s&&Math.abs(t.y-s.y)<15);
    const width=Math.min(202,2*(x-42),2*(1038-x),...neighbours.map(t=>10*Math.abs(t.x-s.x)-4));
    const labelWidth=Math.max(100,width);
    c.drawImage(s.image,x-44,y-55,88,77);
    block(x-labelWidth/2,y+22,labelWidth,37,navy);
    write(s.p.last,x,y+50,27,'white','center',labelWidth-10);
  }
  write(setup,44,1132,34);
  const result=outcome?(outcome===1?'Won play-off':'Lost play-off'):rank===1?'Champions':rank===10?'Relegated':'36 league games';
  write(result,1036,1132,32,lime,'right');
  write('TOP SCORER',44,1194,24,'#bdd5ff');
  write(goals?players[id].name+'  ·  '+goals+' '+(goals===1?'goal':'goals'):'No goals',294,1194,32,'white','left',738);
  write('SIGNINGS',44,1245,24,'#bdd5ff');
  write(signings||'No new signings',294,1245,30,'white','left',738);
  block(44,1273,992,2,'#345182');
  write('bluesironbridge.ie',44,1321,30,lime);
  write('Simulated season',1036,1321,26,'#bdd5ff','right');
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error()),'image/png'));
}
async function copyResult(text,status){
  try{
    await navigator.clipboard.writeText(text);
    status.textContent='Copied to clipboard.';
  }catch{
    const input=document.createElement('textarea');
    input.value=text;status.replaceChildren(input);input.select();
  }
}
const filename='waterford-2027.png';
function downloadCard(blob,status){
  if(!blob){status.textContent='The graphic couldn’t load. You can still copy the link.';return}
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);
  link.download=filename;link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
function showResult(result,image,visitor=false){
  const sheet=$('share-sheet'),status=$('share-status'),preview=$('season-card');
  const url=resultLink(result),summary=resultSummary(result);
  $('share-title').textContent=visitor?'Shared Waterford XI':'Share my results';
  $('try-xi').hidden=!visitor;
  $('share-close').onclick=$('try-xi').onclick=()=>sheet.close();
  $('copy-result').onclick=()=>copyResult(url,status);
  $('copy-caption').onclick=()=>copyResult(summary,status);
  $('facebook').href='https://www.facebook.com/sharer/sharer.php?'+new URLSearchParams({u:url});
  $('twitter').href='https://twitter.com/intent/tweet?'+new URLSearchParams({text:summary,url});
  preview.alt=summary+' '+xi.map(s=>s.p.name).join(', ')+'.';
  preview.hidden=false;
  status.textContent='Preparing image…';
  $('save-card').disabled=true;
  $('send-card').hidden=true;
  $('instagram').onclick=null;
  $('share-guide').textContent='For Instagram, download the image and select it when creating a post.';
  sheet.showModal();
  sheet.scrollTop=0;
  let closed=false;
  sheet.onclose=()=>{
    closed=true;
    if(preview.src)URL.revokeObjectURL(preview.src);
    preview.removeAttribute('src');
  };
  image.then(blob=>{
    if(closed)return;
    if(!blob){
      preview.hidden=true;
      status.textContent='The graphic couldn’t load. You can still share the results link.';
      return;
    }
    preview.src=URL.createObjectURL(blob);
    status.textContent='';
    $('save-card').disabled=false;
    $('save-card').onclick=()=>downloadCard(blob,status);
    if(!navigator.share||!navigator.canShare)return;
    const files=[new File([blob],filename,{type:'image/png'})];
    if(navigator.canShare({files})){
      const send=async()=>{
        try{await navigator.share({files})}
        catch(e){if(e.name!=='AbortError')status.textContent='Download the PNG to attach it manually.'}
      };
      $('send-card').hidden=false;
      $('send-card').onclick=send;
      $('instagram').onclick=e=>{e.preventDefault();send()};
      $('share-guide').textContent='Choose Instagram, Facebook or X from your device’s share menu to send the image. If the app is missing, download the PNG.';
    }
  });
}
function bindSharing(g,us,decider,top){
  const result=[g.rank,us.w,us.d,us.gf,us.gf-us.gd,top?top[0].id:-1,top?top[1]:0,decider?(decider.survived?1:-1):0];
  const image=seasonImage(result).catch(()=>null);
  $('copy').onclick=()=>copyResult(lineupLink(),$('shared'));
  $('download').onclick=async()=>downloadCard(await image,$('shared'));
  $('share').onclick=()=>showResult(result,image);
}
function loadSharedResult(data){
  if(data.length>3000)throw Error();
  const [team,result]=JSON.parse(atob(data.replaceAll('-','+').replaceAll('_','/')));
  if(!Array.isArray(result)||result.length!==8||!result.every(Number.isSafeInteger))throw Error();
  const [rank,w,d,gf,ga,id,goals,outcome]=result;
  if(rank<1||rank>10||w<0||d<0||w+d>36||gf<0||ga<0||gf>1440||ga>1440||
    goals<0||goals>gf||(rank===9?Math.abs(outcome)!==1:outcome!==0)||
    (gf?(!goals||!team[4].some(s=>s[0]===id)):id!==-1))throw Error();
  restore(JSON.stringify(team));
  showResult(result,seasonImage(result).catch(()=>null),true);
}
const sharedSeason=new URLSearchParams(location.search).get('result');
if(sharedSeason){
  try{history.replaceState(null,'',location.pathname)}catch{}
  try{loadSharedResult(sharedSeason)}
  catch{initialiseSquad();$('hint').textContent='Couldn’t open those results. Starting with the opening XI.'}
}
