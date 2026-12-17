'use strict';
const config=window.STORE||{};
const $=id=>document.getElementById(id);
const icon=id=>{const el=document.createElementNS('http://www.w3.org/2000/svg','svg');const use=document.createElementNS('http://www.w3.org/2000/svg','use');use.setAttribute('href','#'+id);el.append(use);return el};
const element=(tag,cls,txt)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(txt!==undefined)el.textContent=txt;return el};
const price=199;
function normalizeMessenger(raw){
 try{
  const value=String(raw||'').trim();
  if(!value)return '';
  const url=new URL(value.startsWith('https://')?value:'https://'+value);
  if(url.protocol!=='https:'||url.username||url.password||url.port)return '';
  const host=url.hostname.toLowerCase();
  const parts=url.pathname.split('/').filter(Boolean);
  if((host==='m.me'||host==='www.m.me')&&parts.length===1&&/^[\w.\-]+$/.test(parts[0]))return 'https://m.me/'+parts[0];
  if((host==='facebook.com'||host==='www.facebook.com')&&parts.length===1&&/^[\w.\-]+$/.test(parts[0])&&!['profile.php','home.php','login','share','watch','groups','marketplace'].includes(parts[0].toLowerCase()))return 'https://m.me/'+parts[0];
 }catch{}
 return '';
}
const officialMessenger=normalizeMessenger(config.messengerUrl);
let testMessenger='';
try{testMessenger=normalizeMessenger(sessionStorage.getItem('demoMessenger'))}catch{}
let messenger=officialMessenger||testMessenger;
const isPreview=!officialMessenger||!config.folders?.length||!config.samples?.length;
$('preview-panel').hidden=!isPreview;
$('brand-name').textContent=config.name||'Music Bundle';
document.title=(config.name||'Music Bundle')+' — ₱199';
const folders=Array.isArray(config.folders)?config.folders:[];
const sampleData=Array.isArray(config.samples)?config.samples:[];
const sections=[
 {key:'event',title:'Event Music Bundle',description:'Event playlists and program music',badge:'MAIN COLLECTION'},
 {key:'freebies',title:'Music Freebies Bundle',description:'DJ remixes, mashups, edits, mixtapes and more',badge:'INCLUDED FREE'}
];
const normalize=s=>String(s||'').toLowerCase().normalize('NFKC').replace(/\s+/g,' ').trim();
let activeFilter='all';
let currentSearch='';
const makePreviewButton=(title,src,className='image-view-link')=>{
 const b=element('button',className,title);b.type='button';
 b.addEventListener('click',()=>openImage(src,title==='View folder image'?'Folder-list preview':title));
 return b;
};
function safeMedia(src){
 try{const u=new URL(src,location.href);return (u.origin===location.origin&&['http:','https:'].includes(u.protocol))?u.href:''}catch{return ''}
}
// Listen to the public, user-supplied sample previews. Audio loads on demand.
const audioPreviews=Array.isArray(config.audioPreviews)?config.audioPreviews:[];
const player=$('sample-player');
const audioStatus=$('audio-status');
const audioButtons=[];
const formatDuration=seconds=>Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
let selectedAudio=-1;
function selectAudio(index,play=false){
 const item=audioPreviews[index];
 if(!item)return;
 const url=safeMedia(item.src);
 if(!url){audioStatus.textContent='This preview is unavailable.';return}
 if(index!==selectedAudio){
  player.pause();
  selectedAudio=index;
  player.src=url;
  $('audio-title').textContent=item.title;
  $('audio-subtitle').textContent='Music preview · '+formatDuration(item.duration);
  audioButtons.forEach((b,i)=>{
   b.classList.toggle('is-selected',i===index);
   b.setAttribute('aria-pressed',String(i===index));
  });
 }
 audioStatus.textContent='';
 if(play){
  activateVisualizer();
  const attempt=player.play();
  if(attempt&&typeof attempt.catch==='function')attempt.catch(()=>{audioStatus.textContent='Press Play on the audio player to start listening.'});
 }
}
$('audio-count').textContent=audioPreviews.length+' audio samples';
const audioGroups=[['categories','Music categories'],['previews','All About Sounds PH previews']];
audioGroups.forEach(([section,title])=>{
 const group=element('div','audio-track-group');
 group.append(element('h3','audio-track-heading',title));
 audioPreviews.forEach((item,index)=>{
  if(item.section!==section)return;
  const b=element('button','audio-track');b.type='button';
  b.setAttribute('aria-pressed','false');
  const playIcon=element('span','audio-track-play');playIcon.append(icon('music'));
  const name=element('span','audio-track-name',item.title);
  const duration=element('span','audio-duration',formatDuration(item.duration));
  b.append(playIcon,name,duration);
  b.addEventListener('click',()=>selectAudio(index,true));
  audioButtons[index]=b;group.append(b);
 });
 $('audio-tracks').append(group);
});
// The spectrum is derived from the actual same-origin MP3 playback.
const audioArt=$('audio-art');
const visualizer=$('visualizer-bars');
const visualizerStatus=$('visualizer-status');
const visualizerBars=Array.from({length:32},()=>{
 const b=element('span','visualizer-bar');
 visualizer.append(b);return b;
});
const AudioContextClass=window.AudioContext||window.webkitAudioContext;
const motionPreference=window.matchMedia?.('(prefers-reduced-motion: reduce)');
let audioContext=null,mediaSource=null,analyser=null,frequencyData=null,raf=null;
let visualizerUnavailable=!AudioContextClass,actuallyPlaying=false;
function visualizerText(text){
 if(visualizerStatus.textContent!==text)visualizerStatus.textContent=text;
}
function resetSpectrum(){
 if(raf!==null){window.cancelAnimationFrame(raf);raf=null}
 visualizerBars.forEach(bar=>{bar.style.transform='scaleY(.055)'});
 visualizer.classList.toggle('is-live',false);
}
function renderSpectrum(){
 raf=null;
 if(!actuallyPlaying||!analyser||audioContext.state!=='running'||motionPreference?.matches)return;
 analyser.getByteFrequencyData(frequencyData);
 const hzPerBin=audioContext.sampleRate/analyser.fftSize;
 const maxHz=Math.min(14000,audioContext.sampleRate/2);
 visualizerBars.forEach((bar,i)=>{
  const low=48*Math.pow(maxHz/48,i/visualizerBars.length);
  const high=48*Math.pow(maxHz/48,(i+1)/visualizerBars.length);
  const start=Math.min(frequencyData.length-1,Math.max(1,Math.floor(low/hzPerBin)));
  const end=Math.min(frequencyData.length,Math.max(start+1,Math.ceil(high/hzPerBin)));
  let sum=0,peak=0;
  for(let bin=start;bin<end;bin++){const value=frequencyData[bin];sum+=value;peak=Math.max(peak,value)}
  const strength=(0.7*(sum/(end-start))+0.3*peak)/255;
  const height=0.055+0.945*Math.pow(strength,1.25);
  bar.style.transform='scaleY('+height.toFixed(3)+')';
 });
 raf=window.requestAnimationFrame(renderSpectrum);
}
function updateVisualizer(){
 if(!actuallyPlaying){resetSpectrum();visualizerText('Paused');return}
 if(motionPreference?.matches){resetSpectrum();visualizerText('Reduced motion');return}
 if(analyser&&audioContext.state==='running'){
  visualizerText('Live · music reactive');
  visualizer.classList.toggle('is-live',true);
  if(raf===null)raf=window.requestAnimationFrame(renderSpectrum);
 }else{
  resetSpectrum();
  visualizerText(visualizerUnavailable?'Spectrum unavailable':'Connecting to audio…');
 }
}
function activateVisualizer(){
 if(visualizerUnavailable||motionPreference?.matches)return;
 try{
  if(!audioContext){
   audioContext=new AudioContextClass();
   audioContext.addEventListener?.('statechange',()=>{
    if(!actuallyPlaying)return;
    if(audioContext.state==='running')activateVisualizer();
    else updateVisualizer();
   });
  }
  const attach=()=>{
   if(audioContext.state!=='running')return;
   if(!mediaSource){
    // Connect the media element only once, and preserve its normal audible output.
    const nextAnalyser=audioContext.createAnalyser();
    nextAnalyser.fftSize=2048;
    nextAnalyser.smoothingTimeConstant=.65;
    nextAnalyser.minDecibels=-85;
    nextAnalyser.maxDecibels=-20;
    mediaSource=audioContext.createMediaElementSource(player);
    mediaSource.connect(audioContext.destination);
    mediaSource.connect(nextAnalyser);
    analyser=nextAnalyser;
    frequencyData=new Uint8Array(analyser.frequencyBinCount);
   }
   if(actuallyPlaying)updateVisualizer();
  };
  if(audioContext.state==='running'){attach()}
  else{
   // Request resume in the interaction that starts playback. Do not attach the
   // MP3 to a suspended context, which could otherwise silence native audio.
   const resumed=audioContext.resume();
   if(resumed?.then)resumed.then(attach).catch(()=>{if(actuallyPlaying){resetSpectrum();visualizerText('Tap play to enable spectrum')}});
  }
 }catch{
  visualizerUnavailable=true;
  if(actuallyPlaying)updateVisualizer();
 }
}
function setPlaying(value){
 actuallyPlaying=value;
 audioArt.classList.toggle('is-playing',value);
 if(value){activateVisualizer();updateVisualizer()}
 else{resetSpectrum();visualizerText('Paused')}
}
// Native controls and track selection can both unlock audio processing.
player.addEventListener('pointerdown',activateVisualizer);
player.addEventListener('keydown',e=>{if(e.key===' '||e.key==='Enter')activateVisualizer()});
player.addEventListener('play',activateVisualizer);
player.addEventListener('playing',()=>{audioStatus.textContent='';setPlaying(true)});
['pause','ended','waiting','seeking','emptied'].forEach(name=>player.addEventListener(name,()=>setPlaying(false)));
player.addEventListener('seeked',()=>{if(!player.paused&&!player.ended&&player.readyState>=3)setPlaying(true)});
player.addEventListener('error',()=>{setPlaying(false);audioStatus.textContent='Unable to play this sample right now. Please select another preview or try again.'});
motionPreference?.addEventListener?.('change',()=>{if(actuallyPlaying){activateVisualizer();updateVisualizer()}});
if(audioPreviews.length)selectAudio(0);

const imageDialog=$('image-preview');
const swipeArea=$('image-swipe-area');
const imageNavigation=$('image-navigation');
const previewGallery=sampleData.filter(s=>s.type==='image'&&safeMedia(s.src));
let lastPreviewTrigger=null;
let galleryIndex=-1;
let swipeStart=null;
function updatePreview(src,title){
 const url=safeMedia(src);if(!url)return;
 $('image-title').textContent=title;
 $('image-full').alt=title;
 $('image-full').src=url;
 $('image-original').href=url;
 swipeArea.scrollTop=0;swipeArea.scrollLeft=0;
 const inGallery=galleryIndex>=0;
 imageNavigation.hidden=!inGallery;
 swipeArea.classList.toggle('swipe-enabled',inGallery);
 if(inGallery){
  $('image-position').textContent=(galleryIndex+1)+' / '+previewGallery.length;
  $('image-prev').disabled=galleryIndex===0;
  $('image-next').disabled=galleryIndex===previewGallery.length-1;
 }
}
function openImage(src,title){
 const url=safeMedia(src);if(!url)return;
 lastPreviewTrigger=document.activeElement;
 galleryIndex=previewGallery.findIndex(item=>safeMedia(item.src)===url);
 const entry=previewGallery[galleryIndex];
 updatePreview(src,entry?entry.title:title);
 if(!imageDialog.open)imageDialog.showModal();
 swipeArea.scrollTop=0;
}
function movePreview(delta){
 if(!imageDialog.open||galleryIndex<0)return;
 const next=galleryIndex+delta;
 if(next<0||next>=previewGallery.length)return;
 galleryIndex=next;
 const entry=previewGallery[galleryIndex];
 updatePreview(entry.src,entry.title);
}
$('image-prev').addEventListener('click',()=>movePreview(-1));
$('image-next').addEventListener('click',()=>movePreview(1));
imageDialog.addEventListener('keydown',e=>{
 if(galleryIndex<0||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
 if(e.key==='ArrowLeft'){e.preventDefault();movePreview(-1)}
 if(e.key==='ArrowRight'){e.preventDefault();movePreview(1)}
});
swipeArea.addEventListener('touchstart',e=>{
 if(galleryIndex<0||e.touches.length!==1){swipeStart=null;return}
 const t=e.touches[0];
 swipeStart={x:t.clientX,y:t.clientY,id:t.identifier};
},{passive:true});
swipeArea.addEventListener('touchmove',e=>{
 if(e.touches.length!==1)swipeStart=null;
},{passive:true});
swipeArea.addEventListener('touchcancel',()=>{swipeStart=null},{passive:true});
swipeArea.addEventListener('touchend',e=>{
 const start=swipeStart;swipeStart=null;
 if(!start||galleryIndex<0||e.touches.length)return;
 const t=Array.from(e.changedTouches).find(t=>t.identifier===start.id);
 if(!t)return;
 const dx=t.clientX-start.x,dy=t.clientY-start.y;
 if(Math.abs(dx)>=48&&Math.abs(dx)>Math.abs(dy)*1.5)movePreview(dx<0?1:-1);
},{passive:true});
$('product-image-button').addEventListener('click',()=>openImage('assets/product.webp','All About Sounds PH — Event Music Bundle'));
$('image-close').addEventListener('click',()=>imageDialog.close());
imageDialog.addEventListener('close',()=>{galleryIndex=-1;swipeStart=null;lastPreviewTrigger?.focus();});
imageDialog.addEventListener('click',e=>{if(e.target===imageDialog){const r=imageDialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)imageDialog.close()}});
function renderFolders(){
 const list=$('folder-list');list.replaceChildren();
 const q=normalize(currentSearch);
 let total=0,shown=0;
 sections.filter(s=>activeFilter==='all'||s.key===activeFilter).forEach(section=>{
  const groupMatches=folders.filter(g=>g.section===section.key).map(g=>{
   const groupHit=normalize(g.name+' '+section.title).includes(q);
   const items=groupHit?g.items:g.items.filter(item=>normalize(item).includes(q));
   return {...g,filtered:items};
  }).filter(g=>g.filtered.length);
  if(!groupMatches.length)return;
  const block=element('section','catalog-section '+section.key);
  const heading=element('div','catalog-section-head');
  const copy=element('div');
  copy.append(element('h3','',section.title),element('p','',section.description));
  heading.append(copy,element('span','bundle-badge',section.badge));
  block.append(heading);
  groupMatches.forEach(g=>{
   const details=element('details','catalog-group');
   details.open=!!q;
   const summary=element('summary','folder-row');
   const square=element('span','folder-icon');square.append(icon('folder'));
   const txt=element('div','folder-name');
   txt.append(element('strong','',g.name),element('small','',g.filtered.length+' listed '+(g.filtered.length===1?'item':'items')+(q&&g.filtered.length!==g.items.length?' of '+g.items.length:'')));
   const chevron=element('span','folder-chevron','⌄');
   summary.append(square,txt,chevron);
   const contents=element('div','folder-contents');
   const actions=element('div','folder-actions');
   actions.append(makePreviewButton('View folder image',g.image));
   const ul=element('ul','folder-items');
   g.filtered.forEach(item=>{
    const li=element('li','folder-item');const image=item.toLowerCase().includes('.mp3')?icon('music'):icon('folder');
    li.append(image,element('span','',item));ul.append(li);
   });
   contents.append(actions,ul);details.append(summary,contents);block.append(details);
   total+=g.filtered.length;shown++;
  });
  list.append(block);
 });
 if(!shown)list.append(element('p','empty','No matching folders or files. Try a different keyword or select All.'));
 $('folder-count').textContent=q?total+' matching listings':shown+' catalog groups';
}
$('folder-search').addEventListener('input',e=>{currentSearch=e.target.value;renderFolders()});
document.querySelectorAll('.filter').forEach(b=>b.addEventListener('click',()=>{
 activeFilter=b.dataset.filter;
 document.querySelectorAll('.filter').forEach(x=>{const active=x===b;x.classList.toggle('active',active);x.setAttribute('aria-pressed',String(active))});
 renderFolders();
}));
renderFolders();
$('sample-count').textContent=sampleData.length+' preview images';
sections.forEach(section=>{
 const options=sampleData.filter(s=>s.section===section.key);
 if(!options.length)return;
 const container=element('div','preview-group '+section.key),top=element('div','preview-group-head');
 const title=element('div');title.append(element('h3','',section.title),element('p','',options.length+' folder-list images'));
 top.append(title,element('span','bundle-badge',section.badge));
 const grid=element('div','samples-grid');
 const hiddenCards=[];
 options.forEach((s,i)=>{
  const card=element('article','sample-card'),art=element('button','sample-image preview-button'),body=element('div','sample-body');
  art.type='button';art.setAttribute('aria-label','Enlarge '+s.title);
  const media=safeMedia(s.src);
  if(media){
   const img=element('img');img.src=media;img.alt=s.title+' folder-list image';img.loading='lazy';art.append(img);
   art.addEventListener('click',()=>openImage(s.src,s.title));
   art.append(element('span','enlarge-badge','↗ Enlarge'));
  }
  body.append(element('strong','',s.title));
  card.append(art,body);grid.append(card);
  if(i>=3){card.hidden=true;hiddenCards.push(card)}
 });
 container.append(top,grid);
 if(hiddenCards.length){
  const toggle=element('button','button secondary gallery-toggle','View all '+options.length+' previews');toggle.type='button';toggle.setAttribute('aria-expanded','false');
  toggle.addEventListener('click',()=>{
   const expanded=toggle.getAttribute('aria-expanded')==='true';
   hiddenCards.forEach(c=>c.hidden=expanded);toggle.setAttribute('aria-expanded',String(!expanded));
   toggle.textContent=expanded?'View all '+options.length+' previews':'Show fewer previews';
  });container.append(toggle);
 }
 $('samples-grid').append(container);
});
$('messenger-input').value=messenger;
$('setup-form').hidden=!!officialMessenger;
$('setup-status').textContent=messenger?'Test destination configured.':'Messenger destination is not connected yet.';
$('setup-form').addEventListener('submit',e=>{
 e.preventDefault();const m=normalizeMessenger($('messenger-input').value);
 if(!m){$('setup-status').textContent='Enter a valid https://m.me/yourpage link or a Facebook Page username URL.';return}
 testMessenger=m;messenger=officialMessenger||testMessenger;
 try{sessionStorage.setItem('demoMessenger',testMessenger)}catch{}
 $('setup-status').textContent='Test link set: '+messenger+' — this applies only in this browser tab.';
});
const dialog=$('confirmation');
const email=$('gmail');
const error=$('gmail-error');
function showError(str){error.textContent=str;error.hidden=false;email.setAttribute('aria-invalid','true');email.focus()}
email.addEventListener('input',()=>{error.hidden=true;email.removeAttribute('aria-invalid')});
$('order-form').addEventListener('submit',e=>{
 e.preventDefault();const gmail=email.value.trim();
 if(!gmail||!email.validity.valid||!/^[^\s@]+@gmail\.com$/i.test(gmail)){showError('Please enter a valid Gmail address ending in @gmail.com.');return}
 error.hidden=true;email.removeAttribute('aria-invalid');
 $('message-preview').value='ORDER ₱'+price+'\nGmail: '+gmail;
 $('modal-status').textContent=messenger?'After copying, paste the message into the Messenger chat.':'Preview only: the seller’s Messenger link has not been connected. You can still test copying the order.';
 $('accept-text').textContent=messenger?'Accept & open Messenger':'Accept & copy order';
 $('manual-open').hidden=true;$('accept-order').disabled=false;
 dialog.showModal();
});
$('close-modal').addEventListener('click',()=>dialog.close());$('cancel-order').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}});
async function copyMessage(text){
 try{if(navigator.clipboard&&window.isSecureContext){await navigator.clipboard.writeText(text);return true}}catch{}
 try{const ta=$('message-preview');ta.focus();ta.select();ta.setSelectionRange(0,ta.value.length);if(document.execCommand('copy'))return true}catch{}
 return false;
}
$('accept-order').addEventListener('click',async()=>{
 $('accept-order').disabled=true;
 const copied=await copyMessage($('message-preview').value);
 if(copied){
  $('modal-status').textContent=messenger?'Copied! Opening Messenger… Paste your order into the chat and send it.':'Order copied. Preview complete — configure your Messenger link to enable redirection.';
  $('accept-text').textContent=messenger?'Copied!':'Copied!';
  if(messenger)location.assign(messenger);else $('accept-order').disabled=false;
 }else{
  $('modal-status').textContent='Automatic clipboard access was blocked. Select and copy the message above manually, then open Messenger.';
  $('message-preview').focus();$('message-preview').select();
  $('accept-order').disabled=false;
  if(messenger){$('manual-open').href=messenger;$('manual-open').hidden=false}
 }
});
