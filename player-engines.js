const engineNames={auto:'Авто',native:'Встроенный',shaka:'Shaka Player',videojs:'Video.js'};
const engineFiles={shaka:'shaka-player@4.16.59',videojs:'video.js@8.24.2'};
if(_isPhilips)delete engineNames.shaka;
let playerEngine=Store.get('philips_player','auto');
if(!Object.keys(engineNames).includes(playerEngine)){
  playerEngine='auto';
  Store.set('philips_player',playerEngine);
}
let actualEngine=null;
let externalPlayer=null;
const pendingEngines={};

function updateEngineLabel(){
  $('pcEngine').textContent='Плеер: '+engineNames[actualEngine||playerEngine];
}
function chooseEngine(id){
  closeQualMenu();
  if(!currentEp||!Object.keys(engineNames).includes(id))return;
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
  const names=_isPhilips?['auto','videojs','native']:Object.keys(engineNames);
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
  return {videojs:window.videojs,shaka:window.shaka}[id];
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
      script.onload=()=>finish(true);
      script.onerror=()=>finish(false);
      script.src='js/engines/'+engineFiles[id]+'.js';
      document.head.appendChild(script);
    });
  }
  return pendingEngines[id];
}
function streamMode(v){
  if(actualEngine==='native')return 'HLS ТВ';
  if(!externalPlayer||externalPlayer.video!==v)return 'Загрузка';
  const p=externalPlayer.player;
  if(actualEngine==='shaka'){
    const mode=p.getLoadMode();
    const modes=window.shaka.Player.LoadMode;
    if(mode===modes.MEDIA_SOURCE)return 'Shaka MSE';
    if(mode===modes.SRC_EQUALS)return 'HLS ТВ';
  }else if(p.tech(true) && p.tech(true).vhs)return 'Video.js VHS';
  return v.currentSrc && !v.currentSrc.startsWith('blob:')?'HLS ТВ':'Загрузка';
}
function releaseExternal(){
  if(!externalPlayer)return;
  const old=externalPlayer;
  externalPlayer=null;
  clearTimeout(old.timeout);
  old.video.onwaiting=null;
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
function createExternal(id,original){
  const nativeHls=_isPhilipsDevice && !!original.canPlayType('application/vnd.apple.mpegurl');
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
      const html5={vhs:{overrideNative:true},nativeAudioTracks:false,nativeVideoTracks:false};
      player=window.videojs(video,{controls:false,autoplay:false,preload:'auto',children:['mediaLoader'],html5});
      player.el().style.cssText='position:absolute;inset:0;top:0;left:0;width:100%;height:100%;background:#000';
    }else{
      window.shaka.polyfill.installAll();
      if(!window.shaka.Player.isBrowserSupported())throw Error('Shaka unsupported');
      player=new window.shaka.Player();
      player.configure({streaming:{preferNativeHls:nativeHls,bufferingGoal:_isPhilipsDevice?45:30,rebufferingGoal:_isPhilipsDevice?10:5}});
    }
  }catch(error){
    video.remove();original.id='vid';original.style.display='';throw error;
  }
  video.id='vid';
  externalPlayer={id,video,original,player};
  return video;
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
    startBuffered(v,attempt);
  };
  if(_isPhilipsDevice){
    v.onloadeddata=()=>{
      v.onloadeddata=null;
      setTimeout(()=>{
        if(attempt===streamAttempt&&v.oncanplay&&v.paused&&v.readyState>=2)v.oncanplay();
      },1200);
    };
  }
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

let streamAttempt=0;
let retryAction=null;

let refill=null;
function cancelBufferWait(){
  clearTimeout(preloadTimer);
  preloadTimer=null;
  if(refill)$('plySpin').style.display='none';
  refill=null;
}
let preloadTimer=null;
let lastInterruption='';
const streamInfo=document.createElement('div');
streamInfo.style.cssText='font-size:16px;line-height:1.4;color:#fff;margin-bottom:8px;display:none';
$('plyBar').parentNode.insertBefore(streamInfo,$('plyBar'));
function bufferAhead(v,t=v.currentTime){
  const ranges=v.buffered;
  if(!ranges||!ranges.length)return null;
  for(let i=0;i<ranges.length;i++){
    if(ranges.start(i)<=t+0.05 && ranges.end(i)>=t)return ranges.end(i)-t;
  }
  return 0;
}
function startBuffered(v,attempt){
  if(!_isPhilipsDevice || stallRecoveries){philipsPlay(v);return;}
  const deadline=Date.now()+4000;
  function check(){
    preloadTimer=null;
    if(attempt!==streamAttempt||!v.paused||v.ended)return;
    const goal=v.duration>0?Math.min(20,v.duration-v.currentTime):20;
    if(Date.now()>=deadline || (!v.seeking && (bufferAhead(v)||0)>=goal-0.1)){
      philipsPlay(v);
      return;
    }
    preloadTimer=setTimeout(check,250);
  }
  check();
}
let stallTimer=null;
let stopFrameWatch=null;
let stallRecoveries=0;
function stopStreamWatch(){
  cancelBufferWait();
  clearInterval(stallTimer);
  stallTimer=null;
  if(stopFrameWatch){const cleanup=stopFrameWatch;stopFrameWatch=null;cleanup();}
}
function watchStream(v,attempt,startTime,recover){
  let lastTime=null;
  let lastFrames=null;
  let frameTime=0;
  let frozenTicks=0;
  let stalled=0;
  let stable=0;
  let started=false;
  let retriedSeek=false;
  const managed=_isPhilipsDevice && externalPlayer && externalPlayer.video===v;
  let presentedTime=null, lastPresentedTime=null, presentationSamples=0, presentationTrusted=false, frameRequest=null, frameEpoch=0, watching=true;
  // Sample an actually presented frame, not just the media clock; one request per watchdog tick.
  function sampleFrame(){
    if(!_isPhilipsDevice || !watching || frameRequest!==null || typeof v.requestVideoFrameCallback!=='function')return;
    try{
      const epoch=frameEpoch;
      frameRequest=v.requestVideoFrameCallback((now,metadata)=>{
        if(epoch!==frameEpoch)return;
        frameRequest=null;
        if(!watching || attempt!==streamAttempt || document.hidden || v.seeking || v.paused || v.ended)return;
        if(metadata && typeof metadata.mediaTime==='number' && isFinite(metadata.mediaTime)){
          presentedTime=metadata.mediaTime;
          if(++presentationSamples>=2)presentationTrusted=true;
        }
      });
    }catch(error){frameRequest=null;}
  }
  function resetPresentation(){
    frameEpoch++;
    if(frameRequest!==null && typeof v.cancelVideoFrameCallback==='function'){
      try{v.cancelVideoFrameCallback(frameRequest);}catch(error){}
    }
    frameRequest=null;presentedTime=lastPresentedTime=null;presentationSamples=0;
  }
  function onSeek(){
    // A resume seek belongs to the initial preload; cancel only a refill.
    if(refill)cancelBufferWait();
    resetPresentation();
    frameTime=v.currentTime;
    lastTime=lastFrames=null;frozenTicks=stalled=stable=0;
  }
  function onWait(){holdForData(true);}
  if(_isPhilipsDevice){
    if(v.addEventListener)v.addEventListener('seeking',onSeek);
    v.onwaiting=onWait;
    stopFrameWatch=()=>{
      watching=false;resetPresentation();
      if(v.onwaiting===onWait)v.onwaiting=null;
      if(v.removeEventListener)v.removeEventListener('seeking',onSeek);
    };
  }
  sampleFrame();
  function holdForData(waiting=false){
    if(attempt!==streamAttempt||!started||refill||v.paused||v.ended||v.seeking||document.hidden)return;
    const reserve=bufferAhead(v);
    // Native HLS: respond to real waiting events, not a possibly stale buffer estimate.
    if(!managed && !waiting)return;
    if(v.duration-v.currentTime<1.5)return;
    const low=reserve!==null && reserve<=0.8;
    if(!low && !(waiting && v.readyState<3))return;
    const clock=v.currentTime;
    const behind=waiting || reserve===0 || v.readyState<2;
    const position=behind && lastTime!==null ? Math.max(0,Math.min(clock,frameTime)) : clock;
    refill={time:position,until:Date.now()+15000};
    lastInterruption='Ожидание '+fmt(v.currentTime)+' · буфер '+(reserve===null?'-':reserve.toFixed(1))+' с';
    v.pause();
    $('plySpin').style.display='flex';
  }
  stallTimer=setInterval(()=>{
    if(attempt!==streamAttempt){stopStreamWatch();return;}
    const time=v.currentTime;
    let quality=null;
    try{quality=v.getVideoPlaybackQuality && v.getVideoPlaybackQuality();}catch(error){}
    const frames=quality && quality.totalVideoFrames ?
      Math.max(0,quality.totalVideoFrames-(quality.droppedVideoFrames||0)) :
      Math.max(0,(v.webkitDecodedFrameCount||0)-(v.webkitDroppedFrameCount||0));
    const sampled=presentationTrusted;
    const frameCounterAvailable=!!(quality && quality.totalVideoFrames || v.webkitDecodedFrameCount);
    sampleFrame();
    if(_isPhilipsDevice){
      if(managed||refill){
        if(refill && (!v.paused||v.ended||v.seeking))cancelBufferWait();
        if(refill && !document.hidden){
          const goal=v.duration>0?Math.min(10,v.duration-refill.time):10;
          const ready=(bufferAhead(v,refill.time)||0)>=goal-0.1 && v.readyState>=3;
          if(ready||Date.now()>=refill.until){
            const position=refill.time;
            cancelBufferWait();
            const atResume=bufferAhead(v,position);
            if(!ready && (v.readyState<3 || (atResume!==null && atResume<0.2))){stopStreamWatch();recover(position,false);return;}
            if(Math.abs(v.currentTime-position)>0.15){
              try{v.currentTime=position;}catch(error){stopStreamWatch();recover(position,true);return;}
            }
            resetPresentation();lastTime=lastFrames=null;frozenTicks=stalled=stable=0;
            philipsPlay(v);
            return;
          }
        }else if(managed && !refill)holdForData();
      }
      const ahead=bufferAhead(v);
      const reserve=ahead===null?'—':ahead.toFixed(1)+' с';
      const drops=quality && quality.totalVideoFrames?quality.droppedVideoFrames:v.webkitDroppedFrameCount;
      const delta=frameCounterAvailable && lastFrames!==null?Math.max(0,frames-lastFrames):null;
      const active=!document.hidden&&!v.paused&&!v.seeking&&!v.ended;
      const gap=active && started && lastTime!==null && time>=lastTime && time-lastTime<2 &&
        (time-lastTime<0.05 || (sampled?presentedTime===lastPresentedTime:delta===0) || v.readyState<2);
      if(gap && !stalled && !frozenTicks){
        lastInterruption='Сбой '+fmt(time)+' · буфер '+reserve+' · кадров '+(delta===null?'—':delta);
      }
      const state=(refill||preloadTimer)?'Накопление':v.seeking?'Перемотка':v.paused?'Пауза':v.readyState<3?'Ожидание':'Просмотр';
      streamInfo.textContent=streamMode(v)+' · '+state+' · Буфер '+reserve+' · Кадров за замер '+(delta===null?'—':delta)+
        ' · Пропущено '+(typeof drops==='number'?drops:'—')+(lastInterruption?'  |  '+lastInterruption:'');
      streamInfo.style.display='block';
    }
    const pendingStart=!started && v.paused && !!v.oncanplay;
    if(document.hidden||v.ended||v.seeking||(v.paused&&!pendingStart)){
      stalled=stable=frozenTicks=0;
      lastTime=lastFrames=null;
      resetPresentation();
      return;
    }
    const advancing=lastTime!==null && time>lastTime+0.05;
    // Some TV decoders expose no frame counters while the media clock runs.
    const ranges=v.buffered;
    const pastBuffer=ranges && ranges.length && time>ranges.end(ranges.length-1)+0.15;
    const noData=v.readyState<2 || (pastBuffer && (!frameCounterAvailable || v.readyState<3)) || (_isPhilipsDevice && v.readyState<3 && bufferAhead(v)===0);
    // Starvation is evidence even if the decoder's frame counter keeps increasing.
    const starved=started && (_isPhilipsDevice || !frames) && noData && (!sampled || presentedTime===lastPresentedTime);
    const unchanged=starved || (sampled?presentedTime===lastPresentedTime:frameCounterAvailable && frames===lastFrames);
    if(!unchanged || time<lastTime){
      frameTime=sampled && presentedTime!==null?Math.max(0,Math.min(time,presentedTime)):time;
      frozenTicks=0;
    }else if(advancing){
      frozenTicks++;
    }
    const frozen=frozenTicks>0;
    lastTime=time;
    lastFrames=frames;
    lastPresentedTime=presentedTime;
    if(advancing&&!frozen){
      started=true;
      stalled=0;
      if(++stable>=30){stallRecoveries=0;retriedSeek=false;}
      return;
    }
    stable=0;
    if(++stalled<(started?10:20)&&frozenTicks<2)return;
    // Seek once within the existing stream before discarding the decoder and buffer.
    if(frozen && !retriedSeek && v.seekable && v.seekable.length){
      for(let i=0;i<v.seekable.length;i++){
        if(frameTime<v.seekable.start(i)||frameTime>v.seekable.end(i))continue;
        retriedSeek=true;
        try{
          v.currentTime=frameTime;
          stalled=frozenTicks=0;
          lastTime=frameTime;
          return;
        }catch(error){break;}
      }
    }
    stopStreamWatch();
    recover(frozen?frameTime:(time||startTime||0),frozen);
  },1000);
}
let episodeCaption='';
function resetStream(){
  lastInterruption='';
  streamInfo.style.display='none';
  stopStreamWatch();
  stallRecoveries=0;
  streamAttempt++;
  retryAction=null;
  $('pcPlay').classList.remove('retry');
  $('vid').onloadeddata=null;
  $('vid').oncanplay=null;
  $('vid').onplaying=null;
}
function showStreamError(reason){
  $('vid').oncanplay=null;
  $('vid').onplaying=null;
  stopStreamWatch();
  $('plySpin').style.display='none';
  $('pcPlay').classList.add('retry');
  $('plyEpL').textContent=(reason||'Поток недоступен')+' · ОК — повторить';
  nav.plyZone='ctrl';
  nav.plyBtn=1;
  applyPlyFoc();
  showCtrl();
}
function loadVideo(url,startTime,ep){
  if(retryAction)$('plyEpL').textContent=episodeCaption;
  resetStream();
  episodeCaption=$('plyEpL').textContent;
  const nativeAvailable=$('vid').canPlayType('application/vnd.apple.mpegurl')||_isSamsung;
  const engines=playerEngine==='auto'?(_isPhilips?['videojs']:['shaka','videojs']):[playerEngine];
  if(playerEngine==='auto'&&nativeAvailable){
    if(_isSamsung&&!_isPhilips)engines.unshift('native');
    else engines.push('native');
  }
  function next(position,reason){
    const engine=engines.shift();
    const ticket=++streamAttempt;
    stopStreamWatch();
    $('vid').pause();
    if(!engine){
      retryAction=()=>loadVideo(url,position,ep);
      showStreamError(reason);
      return;
    }
    $('plySpin').style.display='flex';
    if(engine==='native'){
      if(nativeAvailable)_loadVideo(url,position,ep,engine,next);
      else next(position,'Встроенный плеер недоступен');
      return;
    }
    loadEngine(engine).then(()=>{
      if(ticket===streamAttempt)_loadVideo(url,position,ep,engine,next);
    },()=>{
      if(ticket===streamAttempt)next(position,'Плеер не загрузился');
    });
  }
  next(startTime);
}
function _loadVideo(url,startTime,ep,engine='native',next){
  stopStreamWatch();
  clearTimeout(saveTimer);
  saveTimer=null;
  const attempt=++streamAttempt;
  releaseExternal();
  let v=$('vid');
  const external=engine!=='native';
  function failed(reason){
    if(attempt!==streamAttempt)return;
    const position=v.currentTime||startTime||0;
    next(position,reason);
  }
  function recover(position,frozen){
    if(attempt!==streamAttempt)return;
    v.pause();
    if(++stallRecoveries>2||(stallRecoveries===2&&playerEngine==='auto')){
      next(position,'Воспроизведение остановилось');
      return;
    }
    $('plySpin').style.display='flex';
    _loadVideo(url,position,ep,engine,next);
  }
  actualEngine=engine;
  updateEngineLabel();
  if(external){
    try{
      v=createExternal(engine,v);
      startExternal(engine,v,url,startTime,attempt,failed);
    }catch(error){failed('Плеер недоступен');return;}
  }else{
    v.autoplay=false;
    v.preload='auto';
    v.onplaying=()=>{
      if(attempt===streamAttempt)$('plySpin').style.display='none';
    };
    v.oncanplay=()=>{
      if(attempt!==streamAttempt||v.readyState<3)return;
      v.oncanplay=null;
      if(startTime>0)v.currentTime=startTime;
      startBuffered(v,attempt);
    };
    v.addEventListener('error',()=>{
      if(v.getAttribute('src')===url)failed('Ошибка встроенного плеера');
    },{once:true});
    v.src=url;
    v.load();
  }
  watchStream(v,attempt,startTime,recover);
  bindEpisodeEvents(v,ep);
}
