const fs=require('fs'), path=require('path');
const root=__dirname, source=path.join(root,'source');
const out=path.join(root,'web');
async function build(){
 const babel=await import('./tooling/node_modules/@babel/core/lib/index.js');
 const preset=(await import('./tooling/node_modules/@babel/preset-env/lib/index.js')).default;
 const esbuild=require('./tooling/node_modules/esbuild');
 fs.mkdirSync(path.join(out,'js'),{recursive:true});
 let html=fs.readFileSync(path.join(source,'index.html'),'utf8').replace(/\r\n/g,'\n');
 // An unfiltered catalog must include older and announced releases too.
 html=html.replaceAll('window.yearState={from:2000,to:YEAR_MAX}', 'window.yearState={from:null,to:null}');
 html=html.replace('const YEAR_MIN=1990,', 'const YEAR_MIN=1900,');
 html=html.replace("if(els[visIdx]) els[visIdx].classList.add('foc');", "if(els[visIdx]){els[visIdx].classList.add('foc');if(_isPhilips)els[visIdx].scrollIntoView(false);}");
 // The upstream empty-episode path references a spinner ID that does not exist.
 html=html.replace(/\$\('plySpinner'\)\.style\.display='none'; \/\/ actually show it\s*\$\('plySpin'\)\.style\.display='flex';/, "$('plySpin').style.display='none';");
 // SAPHI lacks these glyphs; use plain labels, including timeupdate-generated ones.
 html=html.replaceAll('⏩ ', '').replaceAll('⏭ ', '');
 // Keyboard handling accidentally copied into timeupdate uses undefined k/e.
 html=html.replace(/      if\(nav\.plyZone==='back'\)\{[\s\S]*?    if\(nav\.plyZone==='skip'\)\{ nav\.plyZone='video'; \}/, '');
 // The upstream registers the same fullscreen listeners twice.
 const fullscreenBinding=html.match(/\$\('fsBtn'\)\.addEventListener\('click', toggleFullscreen\);[\s\S]*?\n\}\);/);
 if(fullscreenBinding){const first=html.indexOf(fullscreenBinding[0]);const second=html.indexOf(fullscreenBinding[0],first+fullscreenBinding[0].length);if(second>=0)html=html.slice(0,second)+html.slice(second+fullscreenBinding[0].length);}
 html=html.replace("const _isTizen=!!window.tizen||/Tizen/i.test(navigator.userAgent);",`const _isSamsung=!!window.tizen||/Tizen/i.test(navigator.userAgent);
const _isPhilips=/Philips|NETTV|Saphi/i.test(navigator.userAgent)||/[?&]tv=philips(?:&|$)/i.test(location.search);
// Existing TV navigation and performance paths apply to both platforms.
const _isTizen=_isSamsung||_isPhilips;`);
 html=html.replace('width:calc(1600px / 1.3)!important; height:calc(900px / 1.3)!important;', 'width:calc(100vw / 1.3)!important; height:calc(100vh / 1.3)!important;');
 html=html.replace('const mob=window.innerWidth<=900||', 'const mob=!_isTizen&&(window.innerWidth<=900||');
 html=html.replace("('ontouchstart' in window&&window.innerWidth<=1100);", "('ontouchstart' in window&&window.innerWidth<=1100));");
 // SAPHI engines can ignore inset, leaving the player overlays without bounds.
 html=html.replaceAll('inset:0;', 'top:0;right:0;bottom:0;left:0;');
 html=html.replace("if(_isApp) document.body.classList.add('is-app');", "if(_isApp) document.body.classList.add('is-app');\nif(_isPhilips) document.documentElement.classList.add('philips-tv');");
 html=html.replace('<div class="ply-eps" id="plyEps"></div>', '');
 html=html.replace(/(<button class="pb" id="pcFullscreen"[\s\S]*?<\/button>\s*<\/div>)/, '$1\n<div class="ply-eps" id="plyEps"></div>');
 html=html.replace(/(<button class="ply-qual-btn" id="pcQual"[\s\S]*?<\/button>)\s*([\s\S]*?<button class="pb" id="pcFullscreen"[\s\S]*?<\/button>)/, '<div class="ply-display-tools">$1<div class="ply-display-actions">$2</div></div>');
 html=html.replace("if(_isTizen||typeof Hls!=='undefined'){ cb(); return; }", "if(_isSamsung||$('vid').canPlayType('application/vnd.apple.mpegurl')||typeof Hls!=='undefined'){ cb(); return; }");
 html=html.replace("s.src='https://cdnjs.cloudflare.com/ajax/libs/hls.js/1.4.12/hls.min.js';", "s.src='js/hls.min.js?v=113';\n  s.onerror=()=>{ cb(); };");
 html=html.replace("if(!isTizen && typeof Hls!=='undefined' && Hls.isSupported()){", "if(!nativeHls && typeof Hls!=='undefined' && Hls.isSupported()){");
 // Desktop browsers use MSE when available; native TV playback can fall back once.
 html=html.replace('function ensureHls(cb){','function ensureHls(cb,force=false){');
 html=html.replace("if(_isSamsung||$('vid').canPlayType('application/vnd.apple.mpegurl')||typeof Hls!=='undefined')", "if((!force&&(_isSamsung||(_isPhilips&&$('vid').canPlayType('application/vnd.apple.mpegurl'))))||typeof Hls!=='undefined')");
 html=html.replace('function _loadVideo(url, startTime, ep){','function _loadVideo(url, startTime, ep, forceHls=false){');
 html=html.replace("const nativeHls = v.canPlayType('application/vnd.apple.mpegurl') || isTizen;", "const nativeHls = !forceHls&&(v.canPlayType('application/vnd.apple.mpegurl') || isTizen)&&(_isPhilips||isTizen||!(typeof Hls!=='undefined'&&Hls.isSupported()));");
 html=html.replace("v.addEventListener('error',()=>{\n      $('plySpin').style.display='none'; showCtrl();", "v.addEventListener('error',()=>{\n      v.removeEventListener('loadedmetadata',onReady);\n      const resume=v.currentTime||startTime||0;\n      ensureHls(()=>{if(v.getAttribute('src')!==url)return;if(typeof Hls!=='undefined'&&Hls.isSupported()){v.removeAttribute('src');v.load();_loadVideo(url,resume,ep,true);}else{$('plySpin').style.display='none';$('plyEpL').textContent='Не удалось воспроизвести поток в этом браузере';showCtrl();}},true);");
 // Every playback request must handle asynchronous cancellation by pause/seek.
 // A TV-layout URL must not force native playback or hide fullscreen on a PC.
 html=html.replace('const _isSamsung=', "const _isPhilipsDevice=/Philips|NETTV|Saphi/i.test(navigator.userAgent);\nconst _isSamsung=");
 html=html.replace("(_isPhilips&&$('vid').canPlayType", "(_isPhilipsDevice&&$('vid').canPlayType");
 html=html.replace('&&(_isPhilips||isTizen||!', '&&(_isPhilipsDevice||isTizen||!');
 html=html.replace('if(!_isTizen){\n  $(\'pcFullscreen\')', 'if(!_isSamsung&&!_isPhilipsDevice){\n  $(\'pcFullscreen\')');
 html=html.replace("(wrap.requestFullscreen||wrap.webkitRequestFullscreen||wrap.mozRequestFullScreen).call(wrap);", "const fn=wrap.requestFullscreen||wrap.webkitRequestFullscreen||wrap.mozRequestFullScreen;if(fn){const p=fn.call(wrap);if(p&&p.catch)p.catch(()=>{});}else if($('vid').webkitEnterFullscreen){$('vid').webkitEnterFullscreen();}");
 html=html.replace("(document.exitFullscreen||document.webkitExitFullscreen||document.mozCancelFullScreen).call(document);", "const fn=document.exitFullscreen||document.webkitExitFullscreen||document.mozCancelFullScreen;if(fn){const p=fn.call(document);if(p&&p.catch)p.catch(()=>{});}");
 html=html.replaceAll("v.play().catch(()=>{});", "philipsPlay(v);");
 html=html.replaceAll("v.play();", "philipsPlay(v);");
 html=html.replaceAll("$('vid').play();", "philipsPlay($('vid'));");
 html=html.replace("function doExit(){ if(window.tizen)", "function doExit(){ if(_isPhilips){ if(history.length>1) history.back(); else {closeExit(); alert('Для выхода используйте кнопку Home на пульте.');} return; } if(window.tizen)");
 // Normalize legacy Philips keyCode events before existing key handlers see them.
 const remote=`(function(){
 if(!Element.prototype.matches) Element.prototype.matches=Element.prototype.webkitMatchesSelector;
 if(!Element.prototype.closest) Element.prototype.closest=function(s){var n=this;while(n&&n.nodeType===1){if(n.matches(s))return n;n=n.parentElement;}return null;};
 if(!Element.prototype.scrollTo) Element.prototype.scrollTo=function(o,y){this.scrollTop=typeof o==='object'?(o.top||0):(y||0);this.scrollLeft=typeof o==='object'?(o.left||0):o;};
 var keys={13:'Enter',37:'ArrowLeft',38:'ArrowUp',39:'ArrowRight',40:'ArrowDown',8:'Backspace',27:'Escape',461:'Backspace',10009:'Backspace',415:'MediaPlay',19:'MediaPause',413:'MediaStop',412:'MediaRewind',417:'MediaFastForward',10252:'MediaPlayPause'};
 function normalize(e){var key=keys[e.keyCode];if(!key||e.key===key)return;
 try{Object.defineProperty(e,'key',{value:key});}catch(ignore){}
 }
 document.addEventListener('keydown',normalize,true);
 document.addEventListener('keyup',normalize,true);
})();`;
 html=html.replace("'use strict';", "'use strict';\n"+remote);
 html=html.replace('const r=await fetch(base+path,{','const r=await philipsRequest(base+path,{');
 html=html.replace('signal:AbortSignal.timeout(8000)','');
 html=html.replace('if(base===BASE2) throw e;', "if(base===BASE2){if(window.philipsBoot)philipsBoot.apiError(e.message);throw e;}");
 html=html.replace("localStorage.removeItem('alv_coll_releases');", "try{localStorage.removeItem('alv_coll_releases');}catch(_){}");
 html=html.replace('init().then(_cacheDOM).catch(_cacheDOM);', "init().then(()=>{_cacheDOM();if(document.querySelector('.card'))philipsBoot.ready();}).catch(e=>{_cacheDOM();philipsBoot.fail(e.message);});");
 html=html.replaceAll("document.addEventListener('keydown',e=>{", "document.addEventListener('keydown',e=>{e=philipsKeyEvent(e);");
 html=html.replaceAll("document.addEventListener('keyup',e=>{", "document.addEventListener('keyup',e=>{e=philipsKeyEvent(e);");
 html=html.replace('const obs=new IntersectionObserver(entries=>{', "if(typeof IntersectionObserver==='undefined') return;\n  const obs=new IntersectionObserver(entries=>{");
 html=html.replace('if(_isTizen) el.scrollIntoView({block:', 'if(_isPhilips) el.scrollIntoView(false);\n  else if(_isTizen) el.scrollIntoView({block:');
 html=html.replace("if(k==='MediaPlayPause'||k==='Pause')", "if(k==='MediaPlay'){if(Z==='player'){philipsPlay($('vid'));e.preventDefault();}return;}\n  if(k==='MediaPause'){if(Z==='player'){$('vid').pause();e.preventDefault();}return;}\n  if(k==='MediaStop'){if(Z==='player'){closePlayer();e.preventDefault();}return;}\n  if(k==='MediaPlayPause'||k==='Pause')");
 html=html.replace('<div class="ply-display-actions">','<button class="ply-qual-btn" id="pcEngine" title="Сменить плеер">Плеер: авто</button><div class="ply-display-actions">');
 html=html.replace("'pcQual','pcFit'", "'pcQual','pcEngine','pcFit'");
 html=html.replace(/(const PLY_BTNS_TV\s*=\s*\[[^\]]*?)('pcQual')/, '$1$2,\'pcEngine\'');
 html=html.replace('function _loadVideo(url, startTime, ep, forceHls=false){', `let streamAttempt=0;
let retryTimer=null;
let retryAction=null;
let retryUsed=false;
let stallTimer=null;
let stallRecoveries=0;
function stopStreamWatch(){
  clearInterval(stallTimer);
  stallTimer=null;
}
function watchStream(v,attempt,startTime,recover){
  let lastTime=null;
  let lastFrames=null;
  let frameTime=0;
  let stalled=0;
  let stable=0;
  let started=false;
  stallTimer=setInterval(()=>{
    if(attempt!==streamAttempt){stopStreamWatch();return;}
    const time=v.currentTime;
    const pendingStart=!started && v.paused && !!v.oncanplay;
    if(document.hidden||v.ended||v.seeking||retryTimer||(v.paused&&!pendingStart)){
      stalled=stable=0;
      lastTime=lastFrames=null;
      return;
    }
    const frames=typeof v.webkitDecodedFrameCount==='number' ? v.webkitDecodedFrameCount :
      (v.getVideoPlaybackQuality ? v.getVideoPlaybackQuality().totalVideoFrames : 0);
    const advancing=lastTime!==null && time>lastTime+0.05;
    const frozen=frames>0 && frames===lastFrames && advancing;
    if(!frozen)frameTime=time;
    lastTime=time;
    lastFrames=frames;
    if(advancing&&!frozen){
      started=true;
      stalled=0;
      if(++stable>=30)stallRecoveries=0;
      return;
    }
    stable=0;
    if(++stalled<(started?10:20))return;
    stopStreamWatch();
    recover(frozen?frameTime:(time||startTime||0));
  },1000);
}
let episodeCaption='';
function resetStream(){
  stopStreamWatch();
  stallRecoveries=0;
  streamAttempt++;
  clearTimeout(retryTimer);
  retryTimer=null;
  retryUsed=false;
  retryAction=null;
  $('pcPlay').classList.remove('retry');
  $('vid').onloadeddata=null;
  $('vid').oncanplay=null;
  $('vid').onplaying=null;
}
function showStreamError(reason){
  stopStreamWatch();
  $('plySpin').style.display='none';
  $('pcPlay').classList.add('retry');
  $('plyEpL').textContent=(reason||'Поток недоступен')+' · ОК — повторить';
  nav.plyZone='ctrl';
  nav.plyBtn=1;
  applyPlyFoc();
  showCtrl();
}
function _loadVideo(url, startTime, ep, forceHls, forceNative, fromNative, engine='hls', softwareOnly=false){
  stopStreamWatch();
  clearTimeout(saveTimer);
  saveTimer=null;
  const attempt=++streamAttempt;
  releaseExternal();
  const external=engine==='videojs'||engine==='shaka';
  const allowSwitch=playerEngine==='auto';
  const preferNative=external&&!softwareOnly&&usePhilipsHls($('vid'));
  function externalFailed(reason){
    if(attempt!==streamAttempt)return;
    if(!preferNative){failed(reason);return;}
    const position=v.currentTime||startTime||0;
    _loadVideo(url,position,ep,true,false,false,engine,true);
  }
  function recover(position){
    if(attempt!==streamAttempt)return;
    if(stallRecoveries>=2){
      v.pause();
      failed();
      return;
    }
    stallRecoveries++;
    v.pause();
    $('plySpin').style.display='flex';
    if(allowSwitch && stallRecoveries===2 && !nativeHls && canPlayNativeHls){
      _loadVideo(url,position,ep,false,true);
    }else if(allowSwitch && stallRecoveries===2 && nativeHls){
      ensureHls(()=>{
        if(attempt!==streamAttempt)return;
        if(typeof Hls!=='undefined'&&Hls.isSupported()){
          _loadVideo(url,position,ep,true,false,true);
        }else failed();
      },true);
    }else{
      _loadVideo(url,position,ep,!nativeHls,nativeHls,fromNative,engine,softwareOnly);
    }
  }
  function failed(reason){
    if (attempt !== streamAttempt) return;
    const position=v.currentTime||startTime||0;
    streamAttempt++;
    retryAction=()=>loadVideo(url,position,ep);
    showStreamError(reason);
  }`);
 html=html.replace('const nativeHls = !forceHls&&',"const nativeHls = playerEngine!=='hls'&&!forceHls&&");
 html=html.replace('&&(_isPhilipsDevice||isTizen||!',"&&(playerEngine==='native'||_isPhilipsDevice||isTizen||!");
 html=html.replace('const nativeHls = playerEngine', "const canPlayNativeHls=v.canPlayType('application/vnd.apple.mpegurl')||isTizen;\n  const nativeHls = forceNative||playerEngine");
 html=html.replace("!forceHls&&(v.canPlayType('application/vnd.apple.mpegurl') || isTizen)&&", '!forceHls&&canPlayNativeHls&&');
 html=html.replace('hlsInst.loadSource(url);\n    hlsInst.attachMedia(v);','const activeHls=hlsInst;');
 html=html.replace('hlsInst.on(Hls.Events.MANIFEST_PARSED,()=>{','hlsInst.on(Hls.Events.MANIFEST_PARSED,()=>{\n      if(hlsInst!==activeHls)return;');
 html=html.replace("if(d.fatal){ $('plySpin').style.display='none'; }\n    });", `if(!d.fatal||hlsInst!==activeHls||attempt!==streamAttempt||retryTimer)return;
      const status=d.response&&d.response.code;
      if(!retryUsed && d.type===Hls.ErrorTypes.NETWORK_ERROR &&
          (!status||status===408||status===429||status>=500)){
        retryUsed=true;
        const position=v.currentTime||startTime||0;
        $('plySpin').style.display='flex';
        const quality=currentQual;
        retryTimer=setTimeout(async ()=>{
          if(attempt!==streamAttempt)return;
          const next=status===503?await refreshStreamUrl(ep,quality,url):url;
          if(attempt!==streamAttempt)return;
          retryTimer=null;
          _loadVideo(next,position,ep,true,false,fromNative,engine);
        },1800);
        return;
      }
      if(allowSwitch&&!forceNative&&canPlayNativeHls&&!fromNative){
        _loadVideo(url,v.currentTime||startTime||0,ep,false,true);
      }else{
        failed((status?'HTTP '+status+' · ':'')+(d.details||'Ошибка HLS'));
      }
    });
    if(hlsInst===activeHls){
      activeHls.attachMedia(v);
      activeHls.loadSource(url);
    }`);
 html=html.replace("v.removeEventListener('loadedmetadata',onReady);\n      if(startTime", "v.removeEventListener('loadedmetadata',onReady);\n      if(_isPhilipsDevice||attempt!==streamAttempt)return;\n      if(startTime");
 html=html.replace("const resume=v.currentTime||startTime||0;", "if(attempt!==streamAttempt||v.getAttribute('src')!==url)return;\n      if(!allowSwitch||forceNative){failed();return;}\n      const resume=v.currentTime||startTime||0;");
 html=html.replace("if(v.getAttribute('src')!==url)return;", "if(attempt!==streamAttempt||v.getAttribute('src')!==url)return;");
 html=html.replace("_loadVideo(url,resume,ep,true);", "_loadVideo(url,resume,ep,true,false,true);");
 html=html.replace("$('plySpin').style.display='none';$('plyEpL').textContent='Не удалось воспроизвести поток в этом браузере';showCtrl();", "failed();");
 html=html.replace('function closePlayer(){','function closePlayer(){\n  streamAttempt++;');
 html=html.replace("  if(!nativeHls && typeof Hls","  if (_isPhilipsDevice) {\n    // SAPHI can start its clock before the decoder is ready.\n    v.autoplay = false;\n    v.preload = 'auto';\n    $('plySpin').style.display = 'flex';\n    v.onplaying = function () {\n      v.onplaying = null;\n      if (attempt === streamAttempt) $('plySpin').style.display = 'none';\n    };\n    if(!nativeHls&&v.hasAttribute('src')){v.removeAttribute('src');v.load();}\n    if(!nativeHls)armPhilipsStart(v,attempt);\n    v.oncanplay = function (early) {\n      if (attempt !== streamAttempt || (v.readyState < 3 && early!==true)) return;\n      v.oncanplay = null;\n      if (nativeHls && startTime > 5) v.currentTime = startTime;\n      philipsPlay(v);\n    };\n  }\n  if(!nativeHls && typeof Hls");
 html=html.replace("      lowLatencyMode:false,","      lowLatencyMode:false,\n      startPosition: _isPhilipsDevice && startTime > 5 ? startTime : -1,");
 html=html.replace("if(hlsInst!==activeHls)return;","if(_isPhilipsDevice||hlsInst!==activeHls)return;");
 html=html.replace("    v.src=url;\n    v.load();\n    const onReady=","    const onReady=");

 html=html.replace("    },{once:true});\n  } else {\n    $('plySpin')","    },{once:true});\n    v.src=url;\n    v.load();\n  } else {\n    $('plySpin')");
 html=html.replace("function showStreamError(reason){","function showStreamError(reason){\n  const v=$('vid');\n  v.oncanplay = null;\n  v.onplaying = null;");
 html=html.replace("function closePlayer(){\n  streamAttempt++;","function closePlayer(){\n  streamAttempt++;\n  $('vid').oncanplay=null;\n  $('vid').onplaying=null;");
 html=html.replace('function openPlayerEp(ep){', "function openPlayerEp(ep){\n  resetStream();");
 html=html.replace('    const activeHls=hlsInst;', "    actualEngine=engine;\n    updateEngineLabel();\n    const activeHls=hlsInst;");
 html=html.replace('  } else if(nativeHls){', "  } else if(nativeHls){\n    actualEngine='native';\n    updateEngineLabel();");
 html=html.replace('function closePlayer(){\n  streamAttempt++;', 'function closePlayer(){\n  resetStream();');
 html=html.replace('function togglePlay(){', 'function togglePlay(){\n  if(retryAction){retryAction();return;}');
 html=html.replace('function showCtrl(){', "function showCtrl(){\n  if(retryAction){clearTimeout(ctrlTimer);$('plyOv').classList.add('ctrl');return;}");
 html=html.replace('id="pcPlay">','id="pcPlay"><span class="retry-label">Повторить</span>');
 html=html.replace('</style>', `
#pcPlay .retry-label,#pcPlay.retry svg{display:none;}
#pcPlay.retry .retry-label{display:block;font-size:14px;font-weight:700;}
#pcPlay.retry{width:auto;padding:0 12px;border-radius:12px;}
</style>`);
 html=html.replace('  let _tuf=false;', "  if(external||nativeHls||hlsInst)watchStream(v,attempt,startTime,recover);\n  let _tuf=false;");
 html=html.replace("if(Math.abs(v.currentTime-startTime)>3)", "if(attempt===streamAttempt&&Math.abs(v.currentTime-startTime)>3)");
 const loaderStart=html.indexOf('let _hlsLoaded=');
 const loaderEnd=html.indexOf('const YEAR_MIN=',loaderStart);
 const playerStart=html.indexOf('function loadVideo(url, startTime, ep){');
 const playerEnd=html.indexOf('let streamAttempt=0;',playerStart);
 if(loaderStart<0||loaderEnd<0||playerStart<0||playerEnd<0)throw Error('Missing engine hooks');
 html=html.slice(0,loaderStart)+html.slice(loaderEnd,playerStart)+fs.readFileSync(path.join(root,'player-engines.js'),'utf8')+'\n'+html.slice(playerEnd);
 html=html.replace("if(key) selectQual(key);", "if(key)selectQual(key);else if(opts[nav.plyQualI])opts[nav.plyQualI].click();");
 html=html.replace("  const v=$('vid');\n  if(hlsInst){hlsInst.destroy();hlsInst=null;}", "  let v=$('vid');\n  if(hlsInst){hlsInst.destroy();hlsInst=null;}\n  if(external){try{v=createExternal(engine,v,preferNative);}catch(e){failed();return;}}");
 html=html.replace("  if (_isPhilipsDevice) {\n    // SAPHI", "  if (!external && _isPhilipsDevice) {\n    // SAPHI");
 html=html.replace("  if(!nativeHls && typeof Hls!=='undefined' && Hls.isSupported()){", "  const HlsClass=engine==='legacy'?window.LegacyHls:window.Hls;\n  if(external){\n    actualEngine=engine;updateEngineLabel();\n    try{startExternal(engine,v,url,startTime,attempt,externalFailed);}catch(e){failed();return;}\n  }else if(!nativeHls && HlsClass && HlsClass.isSupported()){");
 html=html.replace('hlsInst=new Hls(', 'hlsInst=new HlsClass(').replaceAll('Hls.Events.', 'HlsClass.Events.').replaceAll('Hls.ErrorTypes.', 'HlsClass.ErrorTypes.');
 html=html.replace("function closePlayer(){\n  resetStream();", "function closePlayer(){\n  resetStream();");
 html=html.replace("v.src='';", "if(externalPlayer){releaseExternal();}else{v.removeAttribute('src');v.load();}");
 html=html.replace('</style>', '#plyQualMenu{max-height:60vh;overflow-y:auto;} #plyOv .video-js video{width:100%;height:100%;position:absolute;top:0;left:0;} .video-js .vjs-hidden,.video-js .vjs-text-track-display{display:none;}</style>');
 html=html.replace('maxBufferLength:30,','maxBufferLength:_isPhilipsDevice?20:30, backBufferLength:_isPhilipsDevice?15:Infinity,');
 const playbackStart=html.indexOf('function _loadVideo(');
 const playbackEnd=html.indexOf('  let _tuf=false;',playbackStart);
 if(playbackStart<0||playbackEnd<0)throw Error('Playback section missing');
 const playback=html.slice(playbackStart,playbackEnd).replace(/startTime\s*>\s*5/g,'startTime > 0');
 html=html.slice(0,playbackStart)+playback+html.slice(playbackEnd);
 const match=html.match(/<script>([\s\S]*?)<\/script>/);
 const result=await babel.transformAsync(match[1],{presets:[[preset,{targets:{chrome:'38'},modules:false,useBuiltIns:false}]],comments:true});
 fs.writeFileSync(path.join(out,'js/app.js'),result.code);
 fs.copyFileSync(path.join(root,'philips-boot.js'),path.join(out,'js/boot.js'));
 html=html.replace(match[0],'<script src="js/boot.js?v=123"></script>\n<script src="js/polyfills.js?v=112" onerror="philipsBoot.fail(\'Не загрузились polyfills.js\')"></script>\n<script src="js/app.js?v=123" onerror="philipsBoot.fail(\'Не загрузился app.js\')"></script>');
 html=html.replace('</style>', `
/* Older SAPHI engines: readable layouts without CSS Grid or flex gap. */
@supports not (display:grid){
 .cat-grid,.coll-grid{display:flex;flex-wrap:wrap;align-content:flex-start;}
 .cat-grid .card,.coll-grid .card{width:160px;flex:0 0 160px;margin:0 12px 12px 0;}
 .sch-grid{display:flex;}.sch-grid>*{flex:1;min-width:0;margin-right:10px;}
 .det-meta{display:block;}.det-meta>*{display:inline-block;margin:3px 10px 3px 0;}
}
html.legacy-gap .track>.card{margin-right:10px;}
html.legacy-gap #nav>*,html.legacy-gap #hdr-r>*{margin-right:12px;}
html.legacy-gap .c-foot>*{margin-right:5px;}
/* Philips player: explicit edges and a separate episode strip. */
.ply-display-tools{margin-left:auto;display:flex;flex-direction:column;align-items:stretch;flex-shrink:0;}
.ply-display-tools #pcQual{margin-left:0!important;width:100%;box-sizing:border-box;}
.ply-display-tools #pcEngine{margin:5px 0 0!important;font-size:12px;padding:6px 8px;}
.ply-display-actions{display:flex;justify-content:center;margin-top:6px;}
.ply-display-actions .pb{width:38px!important;height:34px!important;margin:0 3px!important;border-radius:7px;background:rgba(255,255,255,.08);}
.ply-display-actions .pb svg{width:18px;height:18px;}
html.philips-tv #pgSchedule{position:relative;padding:0;box-sizing:border-box;}
html.philips-tv #pgSchedule .sch-h{height:56px;box-sizing:border-box;}
html.philips-tv #schWrap{position:absolute;top:56px;bottom:8px;left:0;right:0;min-height:0;box-sizing:border-box;}
html.philips-tv #schGrid{display:flex;height:100%;min-height:0;gap:0;}
html.philips-tv .sch-day{flex:1 1 0;min-width:0;height:100%;box-sizing:border-box;margin-right:6px;}
html.philips-tv .sch-day:last-child{margin-right:0;}
html.philips-tv .sch-dh{min-height:34px;letter-spacing:0;font-size:11px;}
html.philips-tv .sch-items{display:block;overflow-x:hidden;}
html.philips-tv .sch-item{width:100%;box-sizing:border-box;margin-bottom:6px;padding:0;}
html.philips-tv .sch-item-img,html.philips-tv .sch-item-ph{height:80px;min-height:80px;aspect-ratio:auto;}
html.philips-tv .sch-item-info{width:100%;box-sizing:border-box;}
html.philips-tv #ctxBox{position:absolute;left:50%!important;top:50%!important;transform:translate(-50%,-50%);box-sizing:border-box;min-width:0;width:340px;max-width:90%;max-height:calc(100vh / 1.3 - 24px);overflow-y:auto;}
html.philips-tv .ctx-hdr{padding:8px 12px;}
html.philips-tv .ctx-poster{width:30px;height:42px;}
html.philips-tv .ctx-item{padding:8px 12px;line-height:18px;}
html.philips-tv .ctx-sep{margin:2px 0;}
html.philips-tv button svg{flex-shrink:0;}
html.philips-tv button{white-space:nowrap;}
html.philips-tv .btn.foc,html.philips-tv #skipBtn.foc{
  outline:none;box-shadow:0 0 0 3px rgba(232,39,47,.5);
}
html.philips-tv #skipNextBtn.foc{
  outline:none;box-shadow:0 0 0 3px rgba(59,130,246,.5);
}

html.philips-tv #collTabs{display:flex;flex-wrap:nowrap;gap:0;width:100%;box-sizing:border-box;}
html.philips-tv #collTabs .ctab{flex:1 1 0;min-width:0;box-sizing:border-box;margin:0 3px;min-height:42px;padding:7px 4px;font-size:13px;white-space:nowrap;}
html.philips-tv .ply-row{display:flex;align-items:center;}
html.philips-tv #plyOv{top:0;right:0;bottom:0;left:0;}
html.philips-tv .ply-wrap{position:absolute;top:0;right:0;bottom:0;left:0;}
html.philips-tv #vid{position:absolute;top:0;left:0;width:100%;height:100%;}
html.philips-tv .ply-ui{display:block;top:0;right:0;bottom:0;left:0;}
html.philips-tv .ply-ctrl{position:absolute;left:0;right:0;bottom:0;padding:18px 4%;}
html.philips-tv .ply-ttl{font-size:20px;line-height:26px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
html.philips-tv .ply-ep{font-size:13px;line-height:18px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-bottom:8px;}
html.philips-tv .ply-row{gap:0;min-height:54px;}
html.philips-tv .ply-row>.pb{width:46px;height:46px;margin-right:12px;}
html.philips-tv .ply-row>.pb.big{width:54px;height:54px;}
html.philips-tv .ply-time{font-size:13px;white-space:nowrap;}
html.philips-tv .ply-qual-btn{margin-left:auto;padding:10px 16px;font-size:15px;}
html.philips-tv .ply-eps{gap:0;margin:12px 0 0;max-width:100%;height:34px;overflow:hidden;}
html.philips-tv .pep{margin-right:7px;padding:7px 12px;font-size:13px;line-height:18px;}
html.philips-tv .ply-qual-menu{right:4%;bottom:150px;min-width:130px;display:none;gap:0;}
html.philips-tv .ply-qual-menu.on{display:block;}
html.philips-tv .ply-qual-opt{display:block;width:100%;margin:3px 0;padding:10px 18px;}
html.philips-tv .ply-back-btn{top:20px;left:4%;}
html.philips-tv #skipBtn{right:4%;bottom:235px;}
html.philips-tv #skipNextBtn{right:4%;bottom:285px;}
</style>`);
 html=html.replace('<script src="js/app.js?v=123"', `<script>var gapTest=document.createElement('div');gapTest.style.cssText='display:flex;flex-direction:column;row-gap:1px;position:absolute';gapTest.appendChild(document.createElement('div'));gapTest.appendChild(document.createElement('div'));document.body.appendChild(gapTest);if(gapTest.scrollHeight!==1)document.documentElement.className+=' legacy-gap';gapTest.parentNode.removeChild(gapTest);</script>\n<script src="js/app.js?v=123"`);
 // Resolve CSS variables for engines predating custom properties.
 const vars={};html.replace(/--([\w-]+):([^;}]+)/g,(_,k,v)=>{if(!(k in vars))vars[k]=v;return _;});
 html=html.replace(/var\(--([\w-]+)\)/g,(m,k)=>vars[k]||m);
 fs.writeFileSync(path.join(out,'index.html'),html);
 fs.copyFileSync(path.join(source,'icon.png'),path.join(out,'icon.png'));
 await esbuild.build({stdin:{contents:"require('core-js/stable'); require('whatwg-fetch');",resolveDir:path.join(root,'tooling')},bundle:true,target:'es5',outfile:path.join(out,'js/polyfills.js')});
 if(!fs.existsSync(path.join(out,'js/hls.min.js'))){const hls=await fetch('https://cdnjs.cloudflare.com/ajax/libs/hls.js/1.4.12/hls.min.js');if(!hls.ok)throw Error('HLS download failed');fs.writeFileSync(path.join(out,'js/hls.min.js'),await hls.text());}
 fs.writeFileSync(path.join(out,'UPSTREAM.txt'),'Source: https://github.com/CoreDip/anilibria-tizen-wgt\nCommit: d027ab80c83ee9eed22251e47e5db759d4bff0f3\nUpstream README declares MIT; repository contains no standalone LICENSE.\nAdaptation: Philips SAPHI, remote keys, legacy JS/CSS, MSX local launcher.\nBundled dependencies retain their license notices; core-js MIT, whatwg-fetch MIT, hls.js Apache-2.0.\n');
 console.log('Built '+out);
}
build().catch(e=>{console.error(e);process.exitCode=1;});



