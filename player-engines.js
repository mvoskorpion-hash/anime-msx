const engineNames={auto:'Авто',native:'Встроенный',hls:'HLS.js',legacy:'HLS.js Legacy',shaka:'Shaka Player',videojs:'Video.js'};
const engineFiles={hls:'hls.js@1.7.5',legacy:'legacy',shaka:'shaka-player@4.16.59',videojs:'video.js@8.24.2'};
let playerEngine=Store.get('philips_player','auto');
if(!Object.keys(engineNames).includes(playerEngine))playerEngine='auto';
let actualEngine=null;
let externalPlayer=null;
const pendingEngines={};

function updateEngineLabel(){
  $('pcEngine').textContent='Плеер: '+engineNames[actualEngine||playerEngine];
}
function chooseEngine(id){
  closeQualMenu();
  if(!currentEp)return;
  const v=$('vid'), position=v.currentTime||0;
  playerEngine=id;
  actualEngine=null;
  Store.set('philips_player',id);
  updateEngineLabel();
  const url=currentEp[currentQual];
  if(url){
    v.pause();
    loadVideo(url.startsWith('http')?url:CDN+url,position,currentEp);
  }
  showCtrl();
}
function openEngineMenu(){
  if(!currentEp)return;
  const menu=$('plyQualMenu');
  menu.innerHTML='';
  const names=Object.keys(engineNames);
  nav.plyQualI=names.indexOf(playerEngine);
  names.forEach(id=>{
    const button=document.createElement('button');
    button.className='ply-qual-opt'+(id===playerEngine?' cur':'');
    button.textContent=engineNames[id];
    button.onclick=()=>chooseEngine(id);
    menu.appendChild(button);
  });
  menu.classList.add('on');
  nav.plyZone='qual';
  applyQualFoc();
  showCtrl();
}
$('pcEngine').addEventListener('click',event=>{event.stopPropagation();openEngineMenu();});
updateEngineLabel();

function engineLibrary(id){
  return {legacy:window.LegacyHls,hls:window.Hls,videojs:window.videojs,shaka:window.shaka}[id];
}
function loadEngine(id){
  if(engineLibrary(id))return Promise.resolve(engineLibrary(id));
  if(!pendingEngines[id]){
    pendingEngines[id]=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      const timer=setTimeout(()=>finish(false),18000);
      function finish(ok){
        clearTimeout(timer);
        script.onload=script.onerror=null;
        delete pendingEngines[id];
        if(ok&&engineLibrary(id))resolve(engineLibrary(id));
        else reject(new Error('Engine unavailable: '+id));
      }
      script.onload=()=>{
        if(id==='legacy'&&window.Hls&&window.Hls.version==='1.4.12'){
          window.LegacyHls=window.Hls;
          window.Hls=window.ModernHls;
        }
        if(id==='hls')window.ModernHls=window.Hls;
        finish(true);
      };
      script.onerror=()=>finish(false);
      script.src=id==='legacy'?'js/hls.min.js?v=122':'js/engines/'+engineFiles[id]+'.js';
      document.head.appendChild(script);
    });
  }
  return pendingEngines[id];
}
function ensureHls(cb,force){
  if(!force&&(_isSamsung||(_isPhilipsDevice&&$('vid').canPlayType('application/vnd.apple.mpegurl')))){cb();return;}
  loadEngine('hls').then(cb,()=>cb());
}
function usePhilipsHls(video){
  return _isPhilipsDevice && !!video.canPlayType('application/vnd.apple.mpegurl');
}
async function refreshStreamUrl(ep,quality,url){
  if(!detRelease||!detRelease.id||!ep||!ep.id||!/^hls_(480|720|1080)$/.test(quality))return url;
  try{
    const release=await api('/anime/releases/'+detRelease.id);
    const fresh=release.episodes.find(item=>String(item.id)===String(ep.id));
    if(fresh&&fresh[quality]){
      const next=new URL(fresh[quality],CDN);
      if(next.protocol==='https:')return next.href;
    }
  }catch(e){ /* Keep the original URL if the catalog is unavailable. */ }
  return url;
}
function loadVideo(url,startTime,ep){
  if(retryAction)$('plyEpL').textContent=episodeCaption;
  resetStream();
  episodeCaption=$('plyEpL').textContent;
  const request=streamAttempt;
  const preferred=playerEngine;
  $('vid').pause();
  $('plySpin').style.display='flex';
  const nativeAvailable=$('vid').canPlayType('application/vnd.apple.mpegurl')||_isSamsung;
  function unavailable(reason){
    if(request!==streamAttempt)return;
    retryAction=()=>loadVideo(url,startTime,ep);
    showStreamError(typeof reason==='string'?reason:'Плеер не загрузился');
  }
  if(preferred==='native'||(preferred==='auto'&&(_isSamsung||usePhilipsHls($('vid'))))){
    if(nativeAvailable)_loadVideo(url,startTime,ep,false,false,false,'native');
    else unavailable();
    return;
  }
  const id=preferred==='auto'?(_isPhilipsDevice?'legacy':'hls'):preferred;
  function fallback(reason){
    if(request!==streamAttempt)return;
    if(preferred!=='auto'){unavailable(reason);return;}
    if(nativeAvailable){_loadVideo(url,startTime,ep,false,true);return;}
    const alternate=id==='legacy'?'hls':'legacy';
    loadEngine(alternate).then(lib=>{
      if(request!==streamAttempt)return;
      if(lib.isSupported())_loadVideo(url,startTime,ep,true,false,false,alternate);
      else unavailable();
    },unavailable);
  }
  loadEngine(id).then(lib=>{
    if(request!==streamAttempt)return;
    if((id==='legacy'||id==='hls')&&!lib.isSupported()){fallback('MSE или кодек недоступен');return;}
    _loadVideo(url,startTime,ep,true,false,false,id);
  },fallback);
}
function releaseExternal(){
  if(!externalPlayer)return;
  const old=externalPlayer;
  externalPlayer=null;
  clearTimeout(old.timeout);
  old.video.pause();
  old.video.removeAttribute('id');
  old.original.id='vid';
  old.original.style.display='';
  old.original.className=old.video.className.replace(/\bvjs-tech\b/g,'').trim();
  if(old.id==='videojs')old.player.dispose();
  else{
    old.video.remove();
    old.player.destroy().catch(()=>{});
  }
}
function createExternal(id,original,preferNative){
  const video=document.createElement('video');
  video.setAttribute('playsinline','');
  video.tabIndex=-1;
  video.className=original.className;
  video.muted=original.muted;
  video.volume=original.volume;
  video.addEventListener('dblclick',toggleFullscreen);
  original.pause();
  original.removeAttribute('src');
  original.load();
  original.id='inactiveVideo';
  original.style.display='none';
  original.parentNode.insertBefore(video,original);
  let player;
  try{
    if(id==='videojs'){
      const html5=preferNative
        ? {vhs:{overrideNative:false}}
        : {vhs:{overrideNative:true},nativeAudioTracks:false,nativeVideoTracks:false};
      player=window.videojs(video,{controls:false,autoplay:false,preload:'auto',children:['mediaLoader'],html5});
      player.el().style.cssText='position:absolute;inset:0;top:0;left:0;width:100%;height:100%;background:#000';
    }else{
      window.shaka.polyfill.installAll();
      if(!window.shaka.Player.isBrowserSupported())throw Error('Shaka unsupported');
      player=new window.shaka.Player();
      if(preferNative)player.configure({streaming:{preferNativeHls:true}});
    }
  }catch(error){
    video.remove();original.id='vid';original.style.display='';throw error;
  }
  video.id='vid';
  externalPlayer={id,video,original,player};
  return video;
}
// Some SAPHI decoders wait for play() before raising canplay.
function armPhilipsStart(v,attempt){
  if(!_isPhilipsDevice)return;
  v.onloadeddata=()=>{
    v.onloadeddata=null;
    setTimeout(()=>{
      if(attempt===streamAttempt&&v.oncanplay&&v.paused&&v.readyState>=2)v.oncanplay(true);
    },1200);
  };
}
function startExternal(id,v,url,position,attempt,onFailure){
  const player=externalPlayer.player;
  let ready=false;
  function failed(error){
    const detail=error&&error.detail||error;
    const code=detail&&detail.code||v.error&&v.error.code;
    if(attempt!==streamAttempt)return;
    if(code===1001&&detail.data&&detail.data[1]){onFailure('HTTP '+detail.data[1]);return;}
    onFailure(code?'Ошибка '+code:'Нет ответа плеера');
  }
  const timeout=setTimeout(()=>{if(!ready)failed();},25000);
  externalPlayer.timeout=timeout;
  v.onplaying=()=>{
    clearTimeout(timeout);
    if(attempt===streamAttempt)$('plySpin').style.display='none';
  };
  v.oncanplay=()=>{
    if(ready||attempt!==streamAttempt)return;
    ready=true;
    clearTimeout(timeout);
    v.oncanplay=null;
    if(position>0&&Math.abs(v.currentTime-position)>1)v.currentTime=position;
    philipsPlay(v);
  };
  armPhilipsStart(v,attempt);
  if(id==='shaka'){
    player.addEventListener('error',event=>{if(event.detail.severity===2)failed(event);});
    player.attach(v).then(()=>{
      if(attempt===streamAttempt)return player.load(url,position||0,'application/x-mpegurl');
    }).catch(failed);
  }else{
    player.one('error',()=>failed(player.error()));
    player.src({src:url,type:'application/x-mpegURL'});
  }
}
