// Same league data, seed and point totals as the interactive forecast.
importScripts('league.js','model.js');
self.onmessage=({data})=>{
  self.postMessage(data.map(([id,rates])=>[id,pointsFor(rates)]));
};
