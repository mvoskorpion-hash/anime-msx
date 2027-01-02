(function(){'use strict';
var API='https://api.yani.tv',limit=30,offset=0,catalogMode='catalog',items=[],view='catalog',release=null,videos=[],groups=[],players=[],chosenPlayer=null,group=null,current=null,catalogFocus=0,requestId=0,pending=null,busy=false,playerOrigin='',isKodik=false,isCvh=false,isAksor=false,position=0,duration=0,paused=true;
function $(id){return document.getElementById(id)}
function message(s){$('status').textContent=s}
function focusFirst(){var b=$('grid').querySelector('button');if(b)b.focus();else $('back').focus()}
function resetGrid(title){if(posterObserver)posterObserver.disconnect();$('grid').className='';$('releaseCard').hidden=true;$('heading').hidden=false;$('heading').textContent=title;$('grid').textContent='';$('description').textContent='';$('more').hidden=true}
function button(text,fn,cls){var b=document.createElement('button');b.className=cls||'choice';b.textContent=text;b.onclick=fn;$('grid').appendChild(b);return b}
function safeUrl(raw){if(typeof raw!=='string')return '';var a=document.createElement('a');a.href=raw.indexOf('//')===0?'https:'+raw:raw;return a.protocol==='https:'?a.href:''}
function supportedVideoUrl(v){var url=safeUrl(v.iframe_url),a=document.createElement('a');a.href=url;if(!url||Number(v.data&&v.data.player_id)===12||/(^|\.)yummyplayer\.me$/i.test(a.hostname))return '';return url}
function origin(url){var a=document.createElement('a');a.href=url;return a.protocol+'//'+a.host}
function request(path,done){var id=++requestId;if(pending)pending.abort();var x=new XMLHttpRequest();pending=x;busy=true;message('Загрузка…');x.open('GET',API+path,true);x.timeout=15000;x.onload=function(){if(id!==requestId)return;busy=false;pending=null;var j;try{j=JSON.parse(x.responseText)}catch(e){message('Сервис вернул неверный ответ. Повторите попытку.');return}if(x.status<200||x.status>=300||!j.response){message(x.status===401||x.status===403?'API ограничил доступ. Для подключения потребуется публичный токен приложения YummyAnime.':'Ошибка сервиса '+x.status+'. Повторите попытку.');return}done(j.response)};x.onerror=x.ontimeout=function(){if(id!==requestId)return;busy=false;pending=null;message('Не удалось связаться с YummyAnime. Повторите поиск или откройте каталог.');};x.send()}
function loadPoster(img,poster,onMissing,preview){
  if(img._posterCancel)img._posterCancel();
  var urls=[],timer=null,index=0,attempt=0,finished=false;
  poster=poster||{};
  function add(url){if(url&&urls.indexOf(url)<0)urls.push(url)}
  var cache=window.YUMMY_POSTERS||{};
  var full=safeUrl(poster.fullsize);
  if(preview&&cache[full])add(cache[full].replace(/^posters\//,'posters-small/'));
  if(preview&&!cache[full])['medium','small','big'].forEach(function(size){add(safeUrl(poster[size]))});
  if(cache[full])add(cache[full]);
  add(full);
  ['big','medium','small'].forEach(function(size){add(safeUrl(poster[size]))});
  img.style.visibility='';
  function cancel(){finished=true;clearTimeout(timer);img.onload=img.onerror=null}
  img._posterCancel=cancel;
  function next(){
    if(finished)return;
    clearTimeout(timer);
    var token=++attempt;
    if(index>=urls.length){cancel();img.removeAttribute('src');onMissing();return}
    img.onload=function(){if(token!==attempt||finished)return;cancel()};
    img.onerror=function(){if(token!==attempt||finished)return;next()};
    timer=setTimeout(function(){if(token===attempt&&!finished)next()},6000);
    img.src=urls[index++];
  }
  next();
}
var posterObserver=window.IntersectionObserver?new IntersectionObserver(function(entries,observer){
  entries.forEach(function(entry){
    var img=entry.target;
    if(!entry.isIntersecting||!img._loadPreview)return;
    observer.unobserve(img);
    img._loadPreview();
  });
},{rootMargin:'200px 0px'}):null;
function loadCardPoster(img,poster){
  img._loadPreview=function(){
    img._loadPreview=null;
    loadPoster(img,poster,function(){img.style.visibility='hidden'},true);
  };
  if(posterObserver)posterObserver.observe(img);
  else img._loadPreview();
}
function renderCards(){resetGrid(catalogMode==='top'?'Топ-100':$('query').value?'Результаты поиска':'Из каталога');
$('catalog').setAttribute('aria-pressed',catalogMode!=='top'&&!$('query').value.trim());
$('top').setAttribute('aria-pressed',catalogMode==='top');
items.forEach(function(r,i){var b=button('',function(){catalogFocus=i;openRelease(r.anime_url)},'card'),img=document.createElement('img'),label=document.createElement('span');img.alt='';label.textContent=r.title;b.appendChild(img);loadCardPoster(img,r.poster);b.appendChild(label);if(r.year){var year=document.createElement('span');year.className='card-year';year.textContent=r.year;b.appendChild(year)}var score=ratingText(r);if(score){var badge=document.createElement('strong');badge.className='score';badge.textContent=score;b.appendChild(badge)}});$('more').hidden=items.length===0||offset%limit!==0||(catalogMode==='top'&&offset>=100);message(items.length?'':'Ничего не найдено')}
function catalog(reset){if(busy&&!reset)return;view='catalog';if(reset){offset=0;items=[];catalogFocus=0;resetGrid('Каталог')}var count=catalogMode==='top'?Math.min(limit,100-offset):limit;if(count<=0)return;
request('/anime?limit='+count+'&offset='+offset+(catalogMode==='top'?'&sort=top&sort_forward=true':'&sort=rating&sort_forward=false&q='+encodeURIComponent($('query').value)),function(list){if(!Array.isArray(list)){message('Неверный формат каталога');return}var first=items.length;items=items.concat(list);offset+=list.length;renderCards();$('more').hidden=list.length<count||(catalogMode==='top'&&offset>=100);var cards=$('grid').querySelectorAll('button');if(cards[first])cards[first].focus()})}
function openRelease(slug){view='players';resetGrid('Плееры');request('/anime/'+encodeURIComponent(slug),function(r){release=r;$('heading').textContent=r.title;request('/anime/'+encodeURIComponent(r.anime_id)+'/videos',function(list){videos=Array.isArray(list)?list:[];groups=[];videos.forEach(function(v){if(!supportedVideoUrl(v))return;var d=v.data||{},key=(d.dubbing||'Без названия')+' / '+(d.player||'Плеер'),g=null;for(var i=0;i<groups.length;i++)if(groups[i].key===key)g=groups[i];if(!g){g={key:key,voice:d.dubbing||'Без названия',player:d.player||'Плеер',playerId:d.player_id,videos:[]};groups.push(g)}addEpisode(g.videos,v)});players=[];groups.forEach(function(g){var found=null;for(var i=0;i<players.length;i++)if(players[i].id===String(g.playerId||g.player))found=players[i];if(!found){found={id:String(g.playerId||g.player),name:g.player,groups:[]};players.push(found)}found.groups.push(g)});chosenPlayer=null;renderPlayers()})})}
function focusChoice(index){var bs=$('grid').querySelectorAll('button');if(bs[index])bs[index].focus();else focusFirst()}
function ratingText(anime){
  var score=Number(anime.rating&&anime.rating.average);
  return score>0&&score<=10?score.toFixed(1):'';
}
function showReleaseDetails(){
  var score=ratingText(release);
  $('rating').textContent=score?'Рейтинг YummyAnime · '+score+' / 10':'';
  $('rating').hidden=!score;
  $('synopsis').textContent=String(release.description||'').replace(/<[^>]*>/g,'').trim();
  $('synopsis').hidden=!$('synopsis').textContent;
  $('synopsis').scrollTop=0;
  var poster=$('releasePoster');
  poster.hidden=false;
  loadPoster(poster,release.poster,function(){poster.hidden=true});
  $('releaseTitle').textContent=release.title;
  var meta=[release.year,release.type&&release.type.name,release.anime_status&&release.anime_status.title].filter(Boolean);
  $('releaseMeta').textContent=meta.join(' · ');
  $('releaseMeta').hidden=!meta.length;
  $('heading').hidden=true;
  $('releaseCard').hidden=false;
}
function renderPlayers(){view='players';resetGrid(release.title);showReleaseDetails();players.forEach(function(p){button(p.name.replace(/^Плеер\s+/,'')+' · озвучек: '+p.groups.length,function(){chosenPlayer=p;group=null;renderVoices()})});message(players.length?'Выберите плеер':'Источник не предоставил доступные серии для этого релиза');focusChoice(players.indexOf(chosenPlayer))}
function renderVoices(){view='voices';resetGrid(release.title);$('description').textContent=chosenPlayer.name+' - Озвучка';$('grid').className='voice-grid';
chosenPlayer.groups.forEach(function(g){
  var choice=button('',function(){group=g;renderEpisodes()},'choice voice-choice');
  var name=document.createElement('span'),count=document.createElement('small');
  name.textContent=g.voice;count.textContent='серий: '+g.videos.length;
  choice.appendChild(name);choice.appendChild(document.createTextNode(' '));choice.appendChild(count);
});message('Выберите озвучку');focusChoice(chosenPlayer.groups.indexOf(group))}
function renderEpisodes(){view='episodes';resetGrid(release.title);$('description').textContent=group.key;group.videos.sort(function(a,b){return Number(a.index||a.number)-Number(b.index||b.number)}).forEach(function(v){button('Серия '+v.number,function(){play(v)},'choice episode')});message('Выберите серию');focusFirst()}
function playerUrl(video){
  var url=supportedVideoUrl(video),a=document.createElement('a');if(!url)return '';a.href=url;
  if(Number(video.data&&video.data.player_id)===3&&a.hostname==='ru.yummyani.me'&&a.pathname==='/iframeCVH.html')return 'cvh-compat/'+a.search;
  return url;
}
function command(method,extra){if(isCvhSource())return;if(!isKodik&&!isCvh&&!isAksor)return;var value={method:method};if(extra)Object.keys(extra).forEach(function(k){value[k]=extra[k]});var f=$('player');if(f&&f.contentWindow)f.contentWindow.postMessage(isAksor?(method==='volume'?{key:'player_set_volume',value:{volume:value.volume,muted:value.volume===0}}:method==='seek'?{key:'player_seek',value:value.seconds}:{key:method==='play'?'player_play':'player_pause'}):isCvh?value:{key:'kodik_player_api',value:value},playerOrigin)}

function declaredHeight(video){
  var url=safeUrl(video.iframe_url);
  var match=/\/(360|480|540|576|720|1080|1440|2160)p(?=[/?#]|$)/i.exec(url);
  return match?Number(match[1]):0;
}
function addEpisode(list,video){
  for(var i=0;i<list.length;i++){
    if(String(list[i].number)!==String(video.number))continue;
    if(declaredHeight(video)>declaredHeight(list[i]))list[i]=video;
    return;
  }
  list.push(video);
}
var playRetryTimer, playRequested=true;
function stopStartupTimer(){
  clearTimeout(playRetryTimer);
}
function isCvhSource(){
  return isCvh&&current&&Number(current.data.player_id)===3;
}
// CVH keeps its native controls; remote commands are used only by the other adapters.
function retryPlay(frame,attempt){
  if(frame!==$('player')||view!=='player'||!playRequested||(attempt>0&&!paused))return;
  command('play');
  var maxRetries=4;
  if(attempt<maxRetries)playRetryTimer=setTimeout(function(){retryPlay(frame,attempt+1)},1500);
}
function play(v){var url=playerUrl(v);if(!url){message('Нет доступной ссылки плеера');return}if(view!=='player'&&window.history.pushState)window.history.pushState({yummyPlayer:true},'');current=v;view='player';stopStartupTimer();playRequested=true;position=0;duration=0;paused=true;playerOrigin=origin(url);isKodik=/^https:\/\/(?:[a-z0-9-]+\.)?(?:kodikplayer\.com|kodik\.info|kodik\.biz)$/.test(playerOrigin);isCvh=(Number(v.data&&v.data.player_id)===3||Number(v.data&&v.data.player_id)===8)&&(playerOrigin==='https://ru.yummyani.me'||Number(v.data&&v.data.player_id)===3&&playerOrigin===origin(location.href));isAksor=Number(v.data&&v.data.player_id)===1&&playerOrigin==='https://player.aksor.tv';$('frameHolder').textContent='';var f=document.createElement('iframe');f.id='player';f.title='Видео';f.tabIndex=0;f.setAttribute('allow','autoplay; fullscreen; encrypted-media; picture-in-picture');f.setAttribute('allowfullscreen','');f.src=url;f.onload=function(){if(f!==$('player'))return;if(isCvhSource()){f.focus();return}if(playRequested&&(isKodik||isCvh||isAksor))startRemotePlay()};$('frameHolder').appendChild(f);$('screen').hidden=false;document.body.classList.add('playing');$('screen').focus();
  if(isCvhSource())f.focus();
}
function addCvhAlternatives(){
  if(!isCvhSource()||!current)return;
  var number=String(current.number);
  var alternatives=[];
  players.forEach(function(provider){
    if(provider===chosenPlayer)return;
    provider.groups.forEach(function(voice){
      var episode=voice.videos.find(function(video){return String(video.number)===number});
      if(episode)alternatives.push({provider:provider,voice:voice,episode:episode});
    });
  });
  if(!alternatives.length)return;
  var originalVoice=group.voice;
  alternatives.sort(function(a,b){
    return Number(b.voice.voice===originalVoice)-Number(a.voice.voice===originalVoice);
  });
  var choice=button('Серия '+number+' в другом плеере',function(){
    view='alternatives';
    resetGrid('Серия '+number);
    $('grid').className='voice-grid';
    alternatives.forEach(function(option){
      button(option.provider.name+' · '+option.voice.voice,function(){
        chosenPlayer=option.provider;
        group=option.voice;
        play(option.episode);
      },'choice voice-choice');
    });
    message('Выберите плеер и озвучку');
    focusFirst();
  });
  var selected=$('grid').querySelector('.episode.foc')||document.activeElement;
  if(selected&&selected.parentNode===$('grid'))$('grid').insertBefore(choice,selected.nextSibling);
}
function closePlayer(){if(window.history.state&&window.history.state.yummyPlayer)window.history.back();stopStartupTimer();$('frameHolder').textContent='';$('screen').hidden=true;document.body.classList.remove('playing');if(document.fullscreenElement&&document.exitFullscreen){var p=document.exitFullscreen();if(p&&p.catch)p.catch(function(){})}renderEpisodes();var bs=$('grid').querySelectorAll('button'),i=group.videos.findIndex(function(v){return String(v.number)===String(current.number)});if(bs[i])bs[i].focus();addCvhAlternatives()}
function back(){if(view==='player'){closePlayer();return}if(pending){++requestId;pending.abort();pending=null;busy=false}if(view==='alternatives'){renderEpisodes();return}if(view==='episodes'){renderVoices();return}if(view==='voices'){renderPlayers();return}if(view==='players'){view='catalog';renderCards();var bs=$('grid').querySelectorAll('button');if(bs[catalogFocus])bs[catalogFocus].focus();return}if(window.history.length>1)window.history.back()}
function toggleRemotePlay(){
  if(paused)startRemotePlay();
  else pauseRemotePlay();
}
function startRemotePlay(){
  playRequested=true;
  stopStartupTimer();
  retryPlay($('player'),0);
}
function pauseRemotePlay(){
  playRequested=false;
  stopStartupTimer();
  command('pause');
}
function seek(delta){command('seek',{seconds:Math.max(0,duration?Math.min(duration,position+delta):position+delta)})}
function move(key){var root=document,all=root.querySelectorAll('button,input,#synopsis'),list=[],active=document.activeElement,i;for(i=0;i<all.length;i++)if(!all[i].disabled&&all[i].offsetWidth>0&&all[i].offsetHeight>0)list.push(all[i]);if(!list.length)return;var a=active&&active.getBoundingClientRect(),best=null,score=Infinity;if(a&&list.indexOf(active)>=0){var ax=a.left+a.width/2,ay=a.top+a.height/2;list.forEach(function(b){if(b===active)return;var r=b.getBoundingClientRect(),dx=r.left+r.width/2-ax,dy=r.top+r.height/2-ay,primary=(key===37?-dx:key===39?dx:key===38?-dy:dy),cross=(key===37||key===39)?Math.abs(dy):Math.abs(dx);if(primary<5)return;var s=primary+cross*3;if(s<score){score=s;best=b}})}else best=list[0];if(best){best.focus();if(view!=='player')best.scrollIntoView({block:'nearest'})}}
document.addEventListener('keydown',function(e){var k=e.keyCode;if(e.target.tagName==='INPUT'){if(k===40){e.preventDefault();focusFirst()}else if(k===27||k===461||k===10009||(e.key==='GoBack'||e.key==='BrowserBack')){e.preventDefault();$('catalog').focus()}return}if(k===8||k===27||k===461||k===10009||(e.key==='GoBack'||e.key==='BrowserBack')){e.preventDefault();back();return}if(view==='player'){
  if(isCvhSource()){$('player').focus();return}
  if(k===13&&e.target.tagName!=='BUTTON'){
  e.preventDefault();
  if(isKodik||isCvh||isAksor){
    toggleRemotePlay();
  }else $('player').focus();
  return;
}if(k>=37&&k<=40){
  e.preventDefault();
  if(k===38)$('screen').focus();
  else if(k===40)$('player').focus();
  else seek(k===37?-10:10);
  return;
}if(k===19||k===413||e.key==='Pause'||e.key==='MediaPause'||e.key==='MediaStop'){
  e.preventDefault();pauseRemotePlay();return
}
if(k===415||k===179||k===10252||e.key==='MediaPlay'||e.key==='MediaPlayPause'){
  if(!isKodik&&!isCvh&&!isAksor){$('player').focus();return}
  e.preventDefault();
  if(!e.repeat){
    if(k===179||k===10252||e.key==='MediaPlayPause')toggleRemotePlay();
    else startRemotePlay();
  }
  return;
}if(k===412||k===417){e.preventDefault();seek(k===412?-10:10);return}}if(view==='players'&&e.target===$('synopsis')&&(k===38||k===40)){
  var synopsis=e.target;
  var canScroll=k===38?synopsis.scrollTop>0:synopsis.scrollTop+synopsis.clientHeight<synopsis.scrollHeight-1;
  if(canScroll){e.preventDefault();synopsis.scrollTop+=(k===38?-1:1)*Math.max(36,Math.floor(synopsis.clientHeight*.65));return}
}if(k>=37&&k<=40){e.preventDefault();move(k)}else if(k===13&&e.target.tagName==='BUTTON'){e.preventDefault();e.target.click()}});
window.addEventListener('message',function(e){var f=$('player');if(!f||e.source!==f.contentWindow||e.origin!==playerOrigin||!e.data||typeof e.data!=='object')return;var d=e.data;if(isCvhSource()&&d.key==='anime_msx_back'){closePlayer();return}if((isCvh||isAksor)&&typeof d.key==='string'&&d.key.indexOf('player_')===0)d={key:'kodik_'+d.key,value:d.value};if(d.key==='kodik_player_time_update'&&typeof d.value==='number'){position=d.value;if(position>0){stopStartupTimer();paused=false;}}else if(d.key==='kodik_player_duration_update'&&typeof d.value==='number')duration=d.value;else if(d.key==='kodik_player_play'||d.key==='kodik_player_video_started'){stopStartupTimer();paused=false}else if(d.key==='kodik_player_pause'){paused=true}});
$('top').onclick=function(){catalogMode='top';$('query').value='';catalog(true)};
$('random').onclick=function(){
  request('/anime?limit=1&sort=random',function(list){
    if(Array.isArray(list)&&list[0]&&list[0].anime_url)openRelease(list[0].anime_url);
    else message('Не удалось выбрать случайное аниме');
  });
};
$('back').onclick=back;$('catalog').onclick=function(){if(view==='player')closePlayer();catalogMode='catalog';$('query').value='';catalog(true)};$('searchForm').onsubmit=function(e){e.preventDefault();catalogMode='catalog';catalog(true)};$('more').onclick=function(){catalog(false)};
window.addEventListener('popstate',function(){if(view==='player'&&!(window.history.state&&window.history.state.yummyPlayer))closePlayer()});

catalog(true);
})();

