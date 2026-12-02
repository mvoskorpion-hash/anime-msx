(function(){'use strict';
function $(id){return document.getElementById(id)}
function syntax(code){try{new Function(code);return true}catch(e){return false}}
var modern=syntax('var a={};return a?.x ?? 0'),classes=syntax('class A {}'),
  elements=!!(window.customElements&&window.customElements.define),
  shadow=!!(window.Element&&Element.prototype.attachShadow),
  mse=!!(window.MediaSource||window.WebKitMediaSource),video=document.createElement('video'),
  h264=!!video.canPlayType('video/mp4; codecs="avc1.42E01E, mp4a.40.2"'),
  nativeHls=!!video.canPlayType('application/vnd.apple.mpegurl'),loaded=false,failed=false,scriptError=false,done=false,timer;
function registered(){return !!(window.customElements&&window.customElements.get&&window.customElements.get('video-player'))}
function finish(){
  if(done)return;done=true;clearTimeout(timer);
  var widget=registered();
  $('code').textContent='Код: J'+Number(modern)+Number(classes)+' W'+Number(elements)+Number(shadow)+' M'+Number(mse)+Number(h264)+Number(nativeHls)+' C'+Number(loaded)+Number(widget)+Number(scriptError)+Number(failed);
  $('component').textContent=widget?'Компонент CVH загружен и зарегистрирован.':failed?'Не удалось загрузить скрипт CVH. Возможны проблемы сети, сертификата или доступа к CDN.':loaded?'Скрипт получен, но компонент CVH не зарегистрирован. Возможна несовместимость браузера.':'Ответ CVH не получен за 30 секунд. Причина требует дополнительной проверки.';
}
$('features').textContent='Современный JavaScript: '+(modern&&classes?'да':'нет')+'; Web Components: '+(elements&&shadow?'да':'нет')+'; MediaSource: '+(mse?'да':'нет')+'; H.264/AAC: '+(h264?'заявлена поддержка':'не заявлена')+'; встроенный HLS: '+(nativeHls?'да':'нет');
$('browser').textContent=navigator.userAgent;
$('return').onclick=function(){if(history.length>1)history.back();else location.href='./?v=46'};
$('repeat').onclick=function(){location.reload()};
$('return').focus();
document.addEventListener('keydown',function(e){var k=e.keyCode;if(k===8||k===27||k===461||k===10009||e.key==='BrowserBack'||e.key==='GoBack'){e.preventDefault();$('return').click()}else if(k>=37&&k<=40){e.preventDefault();(document.activeElement===$('return')?$('repeat'):$('return')).focus()}else if(k===13&&e.target.tagName==='BUTTON'){e.preventDefault();e.target.click()}});
window.addEventListener('error',function(e){if(e.target===window)scriptError=true});
var script=document.createElement('script');script.src='https://player.cdnvideohub.com/s2/stable/video-player.umd.js';
script.onload=function(){loaded=true;finish()};script.onerror=function(){failed=true;finish()};
timer=setTimeout(finish,30000);document.head.appendChild(script);
})();

