(function(){'use strict';
var q=new URLSearchParams(location.search),title=q.get('anime_id')||'',episode=q.get('episode')||'',voice=q.get('dubbing_code')||'';
function back(){window.parent.postMessage({key:'anime_msx_back'},location.protocol+'//'+location.host)}
document.addEventListener('keydown',function(e){var k=e.keyCode;if(k===8||k===27||k===461||k===10009||e.key==='BrowserBack'||e.key==='GoBack'){e.preventDefault();e.stopPropagation();back()}},true);
if(!/^\d+$/.test(title)||!/^\d+(?:\.\d+)?$/.test(episode)||!window.customElements||!customElements.get('video-player')){
  var error=document.getElementById('error');error.hidden=false;error.textContent='Не удалось открыть совместимый CVH. Нажмите «Назад» и повторите выбор серии.';return;
}
var player=document.createElement('video-player');player.tabIndex=0;
// Preserve the public YummyAnime CVH embed settings, including provider restrictions.
var attrs={'priority-voice':voice,'episode':episode,'data-aggregator':'mali','data-title-id':title,'data-publisher-id':'745','is-show-voice-only':'true','disable-licensed':'true','tv-mode':'true'};
Object.keys(attrs).forEach(function(k){player.setAttribute(k,attrs[k])});
player.addEventListener('ready',function(){player.focus()});
document.body.appendChild(player);player.focus();
})();
