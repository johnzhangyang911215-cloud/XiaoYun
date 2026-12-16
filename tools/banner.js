'use strict';
// Short native-sprite contact sheet. Generate only from checked-in local frames.
const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),dest=path.join(root,'.build/banner');
const names=['idle','working','approval','done'];
const {clips,side,cols}=JSON.parse(fs.readFileSync(path.join(root,'windows/frames/atlas.json')));
(async()=>{
 fs.mkdirSync(dest,{recursive:true});
 const b=await chromium.launch({executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 try{
  const page=await b.newPage();
  await page.route('**/*',route=>{
   const file=new URL(route.request().url()).pathname.slice(1);
   if(file==='')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><canvas width="960" height="308"></canvas>'});
   if(!names.includes(file))return route.abort();
   return route.fulfill({path:path.join(root,'windows/frames',file+'.webp'),contentType:'image/webp'});
  });
  await page.goto('https://banner.test/');
  await page.evaluate(async names=>{window.images=await Promise.all(names.map(async name=>{const im=new Image();im.src='/'+name;await im.decode();return im}))},names);
  const count=40;
  for(let frame=0;frame<count;frame++){
   const png=await page.evaluate(({clips,names,side,cols,frame})=>{
    const canvas=document.querySelector('canvas'),c=canvas.getContext('2d');
    c.fillStyle='#f7f7fe';c.fillRect(0,0,960,308);
    c.imageSmoothingQuality='high';
    const colors=['#dfe4ff','#ffefd2','#ffe0e7','#d7f4ea'];
    const dots=['#9295ff','#ffd24c','#ff6471','#52ebb2'];
    const tags=['待机 · Idle','进行中 · Working','待审批 · Approval','已完成 · Done'];
    for(let i=0;i<4;i++){
     const x=18+i*234,mid=x+111;
     c.fillStyle=colors[i];c.beginPath();c.roundRect(x,16,222,276,26);c.fill();
     c.fillStyle='#ffffff88';
     for(let a=16;a<216;a+=27)for(let b=30;b<292;b+=27){c.beginPath();c.arc(x+a,b,1,0,Math.PI*2);c.fill()}
     const ck=clips[names[i]];let ix=Math.floor(frame*ck.fps/12);
     if(ix>=ck.n)ix=ck.repeat+(ix-ck.n)%(ck.n-ck.repeat);
     c.drawImage(window.images[i],ix%cols*side,Math.floor(ix/cols)*side,side,side,mid-111,15,222,222);
     c.font='600 17px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
     const length=c.measureText(tags[i]).width;
     c.fillStyle='#20233f';c.beginPath();c.roundRect(mid-length/2-24,232,length+48,39,20);c.fill();
     c.fillStyle=dots[i];c.beginPath();c.arc(mid-length/2-5,251.5,4.8,0,Math.PI*2);c.fill();
     c.fillStyle='white';c.textBaseline='middle';c.fillText(tags[i],mid-length/2+7,252);
    }
    return canvas.toDataURL().split(',')[1];
   },{clips,names,side,cols,frame});
   fs.writeFileSync(path.join(dest,String(frame).padStart(3,'0')+'.png'),Buffer.from(png,'base64'));
  }
  execFileSync(process.env.FFMPEG||'ffmpeg',['-v','error','-framerate','12','-i',path.join(dest,'%03d.png'),'-frames:v',String(count),'-filter_complex','[0:v]split[a][b];[a]palettegen=stats_mode=full:max_colors=256[p];[b][p]paletteuse=dither=sierra2_4a:diff_mode=rectangle','-loop','0','-y',path.join(root,'docs/media/states.gif')]);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
