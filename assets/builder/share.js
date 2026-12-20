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
async function seasonImage(g,us,decider){
  const canvas=document.createElement('canvas');
  canvas.width=1080;
  canvas.height=1440;
  const c=canvas.getContext('2d');
  function block(x,y,w,h,fill){c.fillStyle=fill;c.fillRect(x,y,w,h)}
  function write(text,x,y,size,color='white',align='left',max=970){
    c.fillStyle=color;c.textAlign=align;
    c.font='800 '+size+'px Archivo, Arial, sans-serif';
    c.fillText(text,x,y,max);
  }
  block(0,0,1080,1440,'#071e55');
  write('BLUES IRON BRIDGE    /    WATERFORD 2027',54,72,30,'#cafa63');
  write(ordinal(g.rank)+'  ·  '+us.p+' points'+(decider?'  ·  '+(decider.survived?'Stayed up':'Relegated'):''),54,170,86);
  write($('formation').value+'   /   '+$('style').value+'   /   '+us.gf+' scored   ·   '+(us.gf-us.gd)+' conceded',54,228,35);
  for(let i=0;i<10;i++)block(50,267+91*i,980,91,i%2?'#167d5a':'#208763');
  c.strokeStyle='#ffffff88';c.lineWidth=3;
  c.strokeRect(70,287,940,870);
  c.strokeRect(310,287,460,134);c.strokeRect(310,1023,460,134);
  c.beginPath();c.moveTo(70,722);c.lineTo(1010,722);c.stroke();
  c.beginPath();c.arc(540,722,105,0,Math.PI*2);c.stroke();
  await Promise.all(xi.map(async(s,i)=>{
    const x=50+9.8*s.x,y=267+9.1*s.y;
    const image=new Image();
    const svg=document.querySelectorAll('.shirt svg')[i].cloneNode(true);
    svg.setAttribute('width',108);svg.setAttribute('height',95);
    image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg));
    await image.decode();
    c.drawImage(image,x-54,y-70,108,95);
    const w=xi.filter(t=>Math.abs(t.y-s.y)<12).length>=5?178:210;
    block(x-w/2,y+26,w,40,'#071e55');
    write(s.p.last,x,y+55,28,'white','center',w-10);
  }));
  write('SIGNINGS   /   '+money(spent())+'   /   '+money(wageBill())+' PER WEEK',54,1233,26,'#cafa63');
  const names=purchases.map(p=>p.last);
  const mid=names.length>6?Math.ceil(names.length/2):names.length;
  write(names.slice(0,mid).join(' · ')||'No new signings',54,1284,34);
  write(names.slice(mid).join(' · '),54,1325,34);
  write('bluesironbridge.ie',54,1390,31,'#cafa63');
  write('Simulated season',1026,1390,26,'white','right');
  return new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
}
function bindSharing(g,us,decider){
  const url=lineupLink();
  const summary='My Waterford XI finished '+ordinal(g.rank)+' with '+us.p+' points. '+us.gf+' scored, '+(us.gf-us.gd)+' conceded. '+(decider?'We '+(decider.survived?'stayed up':'went down')+' after the play-off. '+decider.score+'. ':'');
  const image=seasonImage(g,us,decider).catch(()=>null);
  const local=['localhost','127.0.0.1'].includes(location.hostname)||location.protocol==='file:';
  async function copy(text){
    try{
      await navigator.clipboard.writeText(text);
      $('shared').textContent=local?'Copied. This preview link only works on this computer.':'Copied to clipboard.';
    }catch{
      const input=document.createElement('textarea');
      input.value=text;$('shared').replaceChildren(input);input.select();
    }
  }
  $('copy').onclick=()=>copy(url);
  $('download').onclick=async()=>{
    const blob=await image;
    if(!blob){$('shared').textContent='Couldn’t create the image. Try copying the XI link instead.';return}
    const link=document.createElement('a');
    link.href=URL.createObjectURL(blob);
    link.download='waterford-2027.png';link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  };
  $('share').onclick=async()=>{
    const blob=await image;
    const files=blob?[new File([blob],'waterford-2027.png',{type:'image/png'})]:[];
    const payload={text:summary};
    if(!local)payload.url=url;
    if(files.length&&navigator.canShare?.({files}))payload.files=files;
    try{
      if(navigator.share)await navigator.share(payload);
      else await copy(summary+(local?'':url));
    }catch(e){if(e.name!=='AbortError')await copy(summary+(local?'':url))}
  };
}
