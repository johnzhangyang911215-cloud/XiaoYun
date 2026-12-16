'use strict';
(()=>{
const $=q=>document.querySelector(q), all=q=>Array.from(document.querySelectorAll(q));
const params=new URLSearchParams(location.search), explicit=params.get('lang');
let lang=explicit==='en'?1:explicit==='zh'?0:/^zh/i.test(navigator.language)?0:1;
const L=pair=>pair[lang], local=(zh,en)=>lang?en:zh;
const make=(tag,cls='',text='')=>{const el=document.createElement(tag);el.className=cls;el.textContent=text;return el};
const icon=id=>{
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 const use=document.createElementNS(svg.namespaceURI,'use');
 use.setAttribute('href','#'+id);svg.setAttribute('aria-hidden','true');svg.append(use);return svg;
};
const enabled=window.XIAOYUN_DOWNLOADS===true;
const states=[
 ['idle','blue',['待机','Idle'],['待机 · 摸摸我','Idle · Pet me'],8,39],
 ['working','yellow',['进行中','Working'],['进行中  02:36','Working  02:36'],56,72],
 ['approval','red',['待审批','Review'],['等待审批','Needs approval'],21,66],
 ['done','green',['已完成','Done'],['已完成  03:12','Done  03:12'],14,52],
 ['remote','purple',['远程','Remote'],['远程加班中','Remote overtime'],42,69]
];
const scenes=[
 ['idle',['挥挥手','Wave'],['摸摸小云，或者按住一秒再松手，哄它睡着。','Pet the cloud, or hold for a second and release to send it to sleep.']],
 ['working',['敲键盘','Typing'],['小云会跟着任务进度换道具，点一下给它打打气。','Its props change as a task runs. Click to cheer it on.']],
 ['approval',['待审批','Approval'],['红色提醒你回到 Codex 查看。小云不能替你批准。','Red asks you to check Codex. XiaoYun cannot approve requests.']],
 ['done',['完成撒花','Confetti'],['一轮任务正常结束。再点一次「完成撒花」就能重放。','A turn has ended normally. Choose Confetti again to replay it.']],
 ['fish',['偷偷钓鱼','Fishing'],['戳一下它，抓个现行！手机开启「看我」后，离开约 30 秒也有机会见到。','Tap to catch it! On Pixel, enable Look at me and step away for about 30 seconds after it sees you.']],
 ['caught',['被抓现行','Caught!'],['再戳一下，看看它是不是脸红了。','Tap again to see it blush.']],
 ['coffee',['喝口咖啡','Coffee'],['开工 5 分钟，来口咖啡。','Five minutes in. Time for a coffee.']],
 ['study',['认真研究','Glasses'],['15 分钟后，小云戴上眼镜继续研究。','At 15 minutes it puts its glasses on and digs in.']],
 ['hurry',['忙冒汗了','Hurry'],['30 分钟后，它有点冒汗了。汗珠代表任务时长，CPU 负载看蓝色小条。','After 30 minutes the cloud starts sweating. Sweat marks elapsed time. The blue bar shows CPU use.']],
 ['overtime',['咖啡续杯','Refill'],['任务超过一小时，咖啡杯堆起来了。','After an hour the empty mugs start piling up.']],
 ['failed',['抱抱键盘','Keyboard hug'],['遇到错误，小云就抱着键盘。回 Codex 查看发生了什么。','A failed turn gets a keyboard hug. Check Codex for the details.']],
 ['letter',['等你收信','Letter'],['点一下绿色信封，给这封模拟来信签收。','Click the green envelope to acknowledge the sample mail.']],
 ['remote',['远程加班','Remote'],['手机上的工位牌允许访客敲门。演示不会通知任何人。','A visitor can knock on the phone sign. This preview never contacts anyone.']],
 ['nap',['打个盹','Nap'],['小声点……摸一下就能叫醒它。','Shhh. Tap the cloud to wake it.']]
];
const cards=[
 ['fish',['偷偷摸鱼','Gone fishing'],['起身离开，回来抓个现行。','Step away and catch it slacking off.']],
 ['coffee',['咖啡时间','Coffee break'],['一轮跑得越久，杯子越多。','The longer a turn runs, the more mugs appear.']],
 ['letter',['有你的信','You’ve got mail'],['任务完成了，戳信封签收。','After a turn, tap the envelope to sign.']],
 ['remote',['远程加班中','Working remotely'],['人不在工位，也能听到敲门。','Let visitors knock from your phone.']]
];
const platforms=[
 ['mac','macOS','XiaoYun-macOS-4.0.zip',['macOS 13 及以上 · Apple 芯片和 Intel · 已实机验证','macOS 13+ · Apple silicon and Intel · Tested on a Mac']],
 ['win','Windows','XiaoYun-Windows-x64-4.0.zip',['Windows 10 / 11 · x64 便携版 · 待真机验证','Windows 10 / 11 · Portable x64 · Not yet tested on Windows']],
 ['phone','Pixel 3','XiaoYun-Pixel3-4.0.apk',['Android · 中文界面 · 配对后同步 · 已实机验证','Android · Chinese UI · Pair to sync · Tested on Pixel 3']]
];
function repository(){
 if(!location.hostname.endsWith('.github.io'))return '';
 const owner=location.hostname.split('.')[0],repo=location.pathname.split('/').filter(Boolean)[0]||'';
 if(!/^[A-Za-z0-9-]+$/.test(owner))return '';
 return 'https://github.com/'+owner+'/'+(/^[a-z0-9_.-]+$/i.test(repo)&&repo!=='index.html'?repo:location.hostname);
}
const source=repository();
if(source)$('#source').href=source;
const files=source?source+'/releases/download/v4.0.0/':'downloads/';
function buildGuide(){
 const faq=$('#faq'), was=all('details').map(x=>x.open);
 faq.replaceChildren();
 window.XiaoYunGuide.forEach(([heading,...items],i)=>{
  const info=make('details'), title=make('summary','',L(heading));
  title.append(icon('plus'));info.append(title);info.open=was[i]??(i===0);
  for(const line of items){
   const p=make('p');
   if(line.url){
    const a=make('a','',L(line.text));a.href=line.url;a.rel='noopener noreferrer';a.target='_blank';p.append(a);
   }else p.textContent=L(line);
   info.append(p);
  }
  faq.append(info);
 });
 const group=$('#platforms');group.replaceChildren();
 for(const [type,platform,file,requirements] of platforms){
  const card=make('article','platform'),a=make('a','downloadLink');
  a.href=enabled?files+file:source||'../BUILD.md';
  if(enabled)a.download=file;
  a.append(icon(enabled?'dl':'go'),document.createTextNode(enabled?local('下载 ','Download ')+'4.0 · '+(type==='phone'?'APK':'ZIP'):local('查看构建说明','Build from source')));
  a.setAttribute('aria-label',platform+' '+a.textContent);
  card.append(icon(type),make('h3','',platform),make('p','',L(requirements)),a);group.append(card);
 }
 $('#hashes').hidden=!enabled;
 $('#hashes').href=files+'SHA256SUMS';
 $('#releaseNote').textContent=enabled?local('个人发布版。Mac 包为本地签名，未经 Apple 公证。Windows 包尚未签名，仍待 Windows 真机验收。安装前请核对来源及校验值，也可从源码构建。','Community build. The Mac app is ad hoc signed and not notarized. The Windows executable is unsigned and awaits validation on Windows hardware. Verify the source and checksums or build locally.'):local('这份源码包不附带安装文件，构建步骤见 BUILD.md。','This source package omits installers. See BUILD.md for instructions.');
}
let selection=0,scene='fish',hero,actor,visible=true;
const motionPref=matchMedia('(prefers-reduced-motion: reduce)');
let paused=motionPref.matches;
const noop=()=>{},theatre=$('#theatre'),movie=$('#movie');
function opts(target,ready){
 return {ready,hide:noop,blank:noop,nap:noop,welcome:noop,
  fallback(){if(target==='#cloud'){$('#cloud').hidden=true;$('#fallback').hidden=false}else $('#hint').textContent=local('请保留整个 docs 目录。','Please keep the docs folder intact.')},
  openMail:()=>{if(target==='#actor'&&scene==='letter')acceptLetter()}
 };
}
function apply(pet,name){
 if(!pet||!pet.loaded)return;
 const work={working:0,coffee:302,study:901,hurry:1802,overtime:3604,caught:32};
 const other=['approval','done','failed'].includes(name)?name:'idle';
 const state=name in work?'running':other;
 // Reset the entry clock when re-selecting the same scene, including confetti.
 pet.scene='replay';
 pet.update(state,true,name==='remote',{seconds:work[name]||0,mail:name==='letter'?3:0,scene:name==='fish'?'fishing':name});
 if(name==='nap'){pet.rest=true;pet.restAt=performance.now()/1000-2}
 if(!pet.enabled){
  pet.enable(true);pet.loop();pet.enable(false);
 }
}
function updateStage(){
 const info=scenes.find(s=>s[0]===scene);
 $('#hint').textContent=L(info[2]);$('#sceneLabel').textContent=L(info[1]);
 all('#choices button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.id===scene)));
}
function play(name){
 scene=name;
 if(!theatre.open){theatre.showModal();updateMotion()}
 updateStage();
 if(!actor)actor=new window.Companion($('#actor'),opts('#actor',()=>apply(actor,scene)));
 else{actor.enable(true);apply(actor,scene)}
}
function acceptLetter(){
 if(!actor||!actor.mail)return;
 actor.update('idle',true,false,{mail:0});actor.signed();
 $('#sceneLabel').textContent=local('已签收','Received');
 $('#hint').textContent=local('演示信件已签收。真实任务没有改变。','Demo mail received. Real tasks are untouched.');
}
function header(){
 const [,color,,label,cpu,ram]=states[selection];
 $('#caption').textContent=L(label);
 $('.status').style.setProperty('--color','var(--'+color+')');
 for(const [key,num] of [['cpu',cpu],['ram',ram]]){
  const el=$('#'+key);el.textContent=key.toUpperCase()+' '+num+'%';el.style.setProperty('--level',num+'%');
 }
 all('#states button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===selection)));
 $('.note').hidden=selection===2||selection===4;
}
function select(i){selection=i;header();apply(hero,states[i][0])}
function updateMotion(){
 const on=!paused&&visible&&!movie.open&&!theatre.open;
 if(hero&&hero.enabled!==on)hero.enable(on);
 const control=$('.motion');
 control.setAttribute('aria-label',paused?local('播放动画','Play animations'):local('暂停动画','Pause animations'));
 control.querySelector('use').setAttribute('href',paused?'#playIcon':'#pauseIcon');
 all('.card img').forEach(img=>{
  const file='media/'+img.dataset.id+(paused?'.png':'.webp');
  if(img.getAttribute('src')!==file)img.src=file;
 });
}
function translate(){
 document.documentElement.lang=lang?'en':'zh-CN';
 document.title=local('小云 XiaoYun · Codex 桌面宠物','XiaoYun · A desktop pet for Codex');
 all('[data-zh]').forEach(el=>el.textContent=lang?el.dataset.en:el.dataset.zh);
 $('#en').setAttribute('aria-pressed',String(!!lang));$('#zh').setAttribute('aria-pressed',String(!lang));
 all('.close').forEach(b=>b.setAttribute('aria-label',local('关闭','Close')));
 const group=$('#states');group.replaceChildren();
 states.forEach(([name,color,label],i)=>{
   const button=make('button');button.dataset.id=name;button.style.setProperty('--color','var(--'+color+')');
   button.append(make('b'),document.createTextNode(L(label)));button.onclick=()=>select(i);group.append(button);
 });
 header();
 $('#choices').replaceChildren();
 scenes.forEach(([key,name])=>{
  const btn=make('button','',L(name));btn.dataset.id=key;btn.onclick=()=>play(key);$('#choices').append(btn);
 });
 $('#cards').replaceChildren();
 cards.forEach(([key,title,desc])=>{
   const card=make('button','card'),img=make('img'),plus=make('span','openIcon');
   img.alt='';img.dataset.id=key;img.loading='lazy';img.width=246;img.height=246;
   plus.append(icon('plus'));card.append(img,make('strong','',L(title)),make('small','',L(desc)),plus);
   card.onclick=()=>play(key);$('#cards').append(card);
 });
 buildGuide();updateStage();updateMotion();
}
for(const [i,k] of ['zh','en'].entries())$('#'+k).onclick=()=>{
 lang=i;translate();
 if(/^https?:$/.test(location.protocol)){
  const link=new URL(location.href);link.searchParams.set('lang',k);history.replaceState(null,'',link);
 }
};
$('.motion').onclick=()=>{paused=!paused;updateMotion()};
motionPref.addEventListener('change',e=>{paused=e.matches;updateMotion()});
$('#all').onclick=()=>play('idle');
$('#watch').onclick=()=>{
 movie.showModal();updateMotion();const v=movie.querySelector('video');
 v.currentTime=0;v.play().catch(noop);
};
for(const d of [movie,theatre]){
 d.querySelector('.close').onclick=()=>d.close();
 d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}});
 d.addEventListener('close',()=>{if(d===movie)$('video').pause();else if(actor)actor.enable(false);updateMotion()});
}
function interact(){
 if(scene==='fish')play('caught');
 else if(scene==='nap')play('idle');
 else if(scene==='letter')acceptLetter();
 else if(scene==='done')play('done');
 else if(actor)actor.greet();
}
$('#actor').addEventListener('click',()=>{if(['fish','nap','letter','done'].includes(scene))interact()});
$('#actor').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();interact()}};
$('#cloud').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();if(hero)hero.greet()}};
translate();
if(window.Companion){
 hero=new window.Companion($('#cloud'),opts('#cloud',()=>{updateMotion();select(selection)}));
 if('IntersectionObserver'in window)new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;updateMotion()}).observe($('#desk'));
 window.addEventListener('resize',()=>{if(paused)apply(hero,states[selection][0])});
}else{$('#fallback').hidden=false;$('#cloud').hidden=true}
})();
