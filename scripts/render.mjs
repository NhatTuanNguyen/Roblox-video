import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {parseArgs} from 'node:util';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
import {parseEpisode,splitCaption} from '../src/schema.ts';
import {CONTACT_PHASE} from '../src/motion.ts';
import {tiktokCaptionLayout} from './caption-layout.ts';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
process.env.PLAYWRIGHT_BROWSERS_PATH??=path.join(root,'.storyforge','browsers');
const {chromium}=await import('playwright');
const args=parseArgs({allowPositionals:true,options:{
 assets:{type:'string',default:'assets/private'},out:{type:'string'},
 preview:{type:'boolean',default:false},silent:{type:'boolean',default:false},'reuse-audio':{type:'string'},'timeline-file':{type:'string'},'captions-file':{type:'string'},
 width:{type:'string',default:'1080'},'output-width':{type:'string',default:'1080'},
 framing:{type:'string',default:'tiktok'},workers:{type:'string',default:'1'},seed:{type:'string',default:'9'},'approved-take':{type:'string',multiple:true},'full-quality':{type:'boolean',default:false},help:{type:'boolean'}
}});
if(args.values.help){console.log('npm run render -- episodes/nguoi-thua.json [--assets assets/private] [--preview|--silent] [--width 720] [--workers 2] [--framing tiktok|original] [--full-quality] [--reuse-audio APPROVED.mp4 --timeline-file timeline.json --captions-file captions.ass]');process.exit(0)}
const epPath=path.resolve(args.positionals[0]??path.join(root,'episodes/nguoi-thua.json'));
const ep=parseEpisode(JSON.parse(fs.readFileSync(epPath,'utf8')));
const out=path.resolve(args.values.out??path.join(root,'output',ep.slug+(args.values.silent?'-silent':'')));fs.mkdirSync(out,{recursive:true});
const framing=args.values.framing;if(!['tiktok','original'].includes(framing))throw Error('framing must be tiktok or original');
const workers=Number(args.values.workers);if(!Number.isInteger(workers)||workers<1||workers>3)throw new Error('workers must be an integer in 1..3');
const width=Number(args.values.width),height=width*16/9,finalWidth=Number(args.values['output-width']),finalHeight=finalWidth*16/9;
if(![360,540,576,720,1080].includes(width)||![360,540,720,1080].includes(finalWidth))throw new Error('Use a supported 9:16 width (360,540,576,720,1080)');
const epFile=path.join(out,'episode.normalized.json');fs.writeFileSync(epFile,JSON.stringify(ep,null,2));
function run(cmd,argv,opts={}){const r=spawnSync(cmd,argv,{cwd:root,stdio:'inherit',...opts});if(r.error||r.status!==0)throw new Error(`${cmd} failed: ${r.error?.message??r.status}`);return r}
function estimate(){let frame=0;return ep.scenes.map(s=>{
 const n=Math.ceil(Math.max(1.5,s.narration.trim().split(/\s+/).length/4.4)*ep.fps);
 const st=frame/ep.fps;frame+=n;const en=frame/ep.fps;
 return{sceneId:s.id,start:st,end:en,frames:n,voiceStart:st,voiceEnd:en-.05};
})}
function timeAss(t){const v=Math.round(t*100),h=Math.floor(v/360000),m=Math.floor((v%360000)/6000),s=Math.floor((v%6000)/100),c=v%100;return`${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}.${String(c).padStart(2,'0')}`;}
function silentAssets(timeline){
 const duration=timeline.at(-1).end;
 run('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','lavfi','-i','anullsrc=r=48000:cl=stereo','-t',String(duration),path.join(out,'mix.wav')]);
 const h='[Script Info]\nScriptType: v4.00+\nPlayResX: 1080\nPlayResY: 1920\n[V4+ Styles]\nFormat: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding\nStyle: Main,Noto Sans,69,&H00FFFFFF,&H00FFFFFF,&H00161521,&H90000000,-1,0,0,0,100,100,0,0,1,7,3,2,85,85,328,1\n[Events]\nFormat: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text\n';
 const lines=timeline.flatMap((tl,i)=>{const cs=ep.scenes[i].captions??splitCaption(ep.scenes[i].narration);return cs.map((t,j)=>`Dialogue: 0,${timeAss(tl.start+(tl.end-tl.start)*j/cs.length)},${timeAss(tl.start+(tl.end-tl.start)*(j+1)/cs.length)},Main,,0,0,0,,${t.replace(/[{}\\]/g,'')}`)});
 fs.writeFileSync(path.join(out,'captions.ass'),h+lines.join('\n')+'\n');
 fs.writeFileSync(path.join(out,'timeline.json'),JSON.stringify(timeline,null,2));
 // Prevent accidental reuse of a silent mix in a voice render.
 fs.rmSync(path.join(out,'audio-key.txt'),{force:true});
}
const reuseSource=args.values['reuse-audio']?path.resolve(args.values['reuse-audio']):null;
if([args.values['reuse-audio'],args.values['timeline-file'],args.values['captions-file']].filter(Boolean).length!==0&&(!reuseSource||!args.values['timeline-file']||!args.values['captions-file']||args.values.silent))throw new Error('Reuse requires --reuse-audio, --timeline-file, --captions-file together (not --silent)');
function probeFile(f){const r=spawnSync('ffprobe',['-v','error','-show_entries','format=duration,size:stream=codec_name,width,height,r_frame_rate,nb_frames,duration','-of','json',f],{encoding:'utf8'});if(r.status!==0)throw new Error('Unable to probe '+f);return JSON.parse(r.stdout);}
function packetHashes(f){const r=spawnSync('ffprobe',['-v','error','-select_streams','a:0','-show_packets','-show_data_hash','sha256','-show_entries','packet=data_hash','-of','json',f],{encoding:'utf8',maxBuffer:16*1024*1024});if(r.status!==0)throw new Error('Audio packet validation failed');return JSON.parse(r.stdout).packets.map(p=>p.data_hash);}
let timeline;
if(reuseSource){
 timeline=JSON.parse(fs.readFileSync(path.resolve(args.values['timeline-file']),'utf8'));
 const source=probeFile(reuseSource),video=source.streams.find(s=>s.codec_name==='h264'),audio=source.streams.find(s=>s.codec_name==='aac');
 const end=timeline.at(-1)?.end,count=timeline.reduce((n,t)=>n+t.frames,0);
 if(!audio||!video||video.r_frame_rate!==`${ep.fps}/1`||Number(video.nb_frames)!==count||Math.abs(Number(source.format.duration)-end)>.05)throw Error('Approved source duration/FPS/frame count differs from supplied timeline');
 fs.copyFileSync(path.resolve(args.values['captions-file']),path.join(out,'captions.ass'));fs.writeFileSync(path.join(out,'timeline.json'),JSON.stringify(timeline,null,2));
 if(!args.values.preview){
  const python=process.env.STORYFORGE_PYTHON??(process.platform==='win32'?'python':'python3');
  run(python,[path.join(root,'scripts/audit-mix.py'),reuseSource,epFile,path.join(out,'timeline.json'),'--assets',path.resolve(args.values.assets),'--out',path.join(out,'mix-audit.json')]);
 }
 console.log('Preserving the approved source AAC stream and exact shot timeline');
}else if(args.values.preview){timeline=estimate()}
else if(args.values.silent){timeline=estimate();silentAssets(timeline)}
else {
 const assetDir=path.resolve(args.values.assets);
 if(!fs.existsSync(path.join(assetDir,'boxy/voice.npz')))throw new Error('Import the authorized Boxy bundle first: python scripts/import-assets.py PATH_TO_ZIP');
 const python=process.env.STORYFORGE_PYTHON??(process.platform==='win32'?'python':'python3');
 run(python,[path.join(root,'scripts/voice.py'),epFile,'--assets',assetDir,'--out',out,'--seed',args.values.seed,...(args.values['approved-take']??[]).flatMap(x=>['--approved-take',x])]);
 timeline=JSON.parse(fs.readFileSync(path.join(out,'timeline.json'),'utf8'));
 // Narration must end before the camera cut, not exactly on it.
 if(timeline.some(t=>t.end-t.voiceEnd<.379))throw new Error('Voice timing lacks the required 380 ms scene hold');
 const qa=JSON.parse(fs.readFileSync(path.join(out,'speech-quality.json'),'utf8'));
 if(qa.some(q=>!q.verified||!q.headVerified||q.coverage<.78||q.rawTailEnergyRatio>.018))throw new Error('Voice QA failed; do not render unverified speech');
}
const duration=timeline.at(-1).end,totalFrames=timeline.reduce((a,s)=>a+s.frames,0);
if(Math.abs(duration-ep.targetSeconds)>ep.targetSeconds*.18&&!args.values.preview)console.warn(`Actual narration duration ${duration.toFixed(1)}s differs from requested ${ep.targetSeconds}s; review the script rather than cutting speech.`);
let server,browser;const extraBrowsers=[];
try{
 server=await createServer({root,cacheDir:path.join(root,'.storyforge','vite',ep.slug),server:{host:'127.0.0.1',port:4173,strictPort:false,hmr:false,watch:null},logLevel:'error'});await server.listen();
 const port=server.httpServer.address().port;
 let localChromium=process.env.CHROMIUM_PATH,extra=[];
 if(!localChromium&&!fs.existsSync(chromium.executablePath())&&process.platform==='linux'){
  // The optional packaged Linux browser is a fallback for environments without a system Chromium.
  const {default:packaged}=await import('@sparticuz/chromium');
  localChromium=await packaged.executablePath();
  extra=['--single-process','--no-zygote','--in-process-gpu'];
 }
 const launchConfig={headless:true,executablePath:localChromium,chromiumSandbox:false,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--mute-audio',...extra]};
 const openPage=async instance=>{
  const page=await instance.newPage({viewport:{width,height},deviceScaleFactor:1});page.setDefaultTimeout(60000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`http://127.0.0.1:${port}/?render=1`,{waitUntil:'networkidle'});
  await page.waitForFunction(()=>window.storyforgeReady===true);
  const initialized=await page.evaluate(({ep,timeline,width,height,framing})=>window.storyforge.load(ep,timeline,width,height,framing),{ep,timeline,width,height,framing});
  console.log('Renderer ready:',JSON.stringify(initialized));return {page,errors};
 };
 browser=await chromium.launch(launchConfig);const {page,errors}=await openPage(browser);
 if(args.values.preview){
  const dir=path.join(out,'previews');fs.mkdirSync(dir,{recursive:true});
  for(const [i,s] of timeline.entries()){
   const marks=new Map([[.15,'15'],[.58,'58'],[.88,'88']]);
   for(const a of ep.scenes[i].actors){const beats=a.beats??[];for(const [j,b] of beats.entries()){
    if(b.pose!=='strike'||!b.target||j===beats.length-1||(j>0&&beats[j-1].pose==='strike'))continue;
    let end=j+1;while(end<beats.length-1&&beats[end].pose==='strike')end++;
    const contact=b.at+(beats[end].at-b.at)*CONTACT_PHASE;
    for(const [offset,label] of [[-.055,'pre'],[0,'hit'],[.055,'post']])marks.set(Math.max(0,Math.min(.99,contact+offset)),`${a.id}-${label}`);
   }}
   for(const [frac,label] of marks){
    const b64=await page.evaluate(({t})=>window.storyforge.capture(t,.94),{t:s.start+(s.end-s.start)*frac});
    fs.writeFileSync(path.join(dir,`${String(i+1).padStart(2,'0')}-${label}-${s.sceneId}.jpg`),Buffer.from(b64,'base64'));
   }
  }
  if(errors.length)throw new Error(errors.join('; '));console.log('Preview frames:',dir);
 }else{
  if(!reuseSource&&!fs.existsSync(path.join(out,'mix.wav')))throw new Error('Audio missing');
  const file=path.join(out,ep.slug+'.mp4');
  const rate=Math.max(850,Math.min(3600,Math.floor((17.4*1024*1024*8/duration)/1000-170)));
  const quality=args.values['full-quality']?['-crf','18']:['-b:v',rate+'k','-maxrate',Math.ceil(rate*1.14)+'k','-bufsize',rate*2+'k'];
  let captions='captions.ass';
  if(ep.scenes.some(s=>s.look==='cinematic')){
   // Visual caption treatment only: preserve measured ASR times and text.
   const raw=fs.readFileSync(path.join(out,'captions.ass'),'utf8');
   const stylized=raw.replace('Style: Main,Noto Sans,69,','Style: Main,Noto Sans,74,').replaceAll('{\\fad(35,35)}','{\\fad(55,55)\\fscx96\\fscy96\\t(0,100,\\fscx104\\fscy104)\\t(100,180,\\fscx100\\fscy100)}');
   captions='captions.cinematic.ass';fs.writeFileSync(path.join(out,captions),stylized);
  }
  if(framing==='tiktok'){
   const safe=tiktokCaptionLayout(fs.readFileSync(path.join(out,captions),'utf8'));
   captions='captions.tiktok.ass';fs.writeFileSync(path.join(out,captions),safe);
  }
  const filter=`scale=${finalWidth}:${finalHeight}:flags=lanczos:in_range=full:out_range=tv,subtitles=${captions},format=yuv420p`;
  // Checkpoint independent frames. A browser restart or interrupted encode does not lose rendered shots.
  const hash=createHash('sha256').update(JSON.stringify({ep,timeline,width,height,framing})).update(fs.readFileSync(path.join(root,'package-lock.json')));
  for(const f of fs.readdirSync(path.join(root,'src')).filter(x=>x.endsWith('.ts')).sort())hash.update(fs.readFileSync(path.join(root,'src',f)));
  const frameDir=path.join(out,'frames',hash.digest('hex').slice(0,20));fs.mkdirSync(frameDir,{recursive:true});
  let reused=0,done=0;
  // Independent deterministic ranges share only the frame checkpoint directory.
  // The default remains one worker; use 2–3 only on machines with enough RAM.
  const pages=[{page,errors}];
  for(let i=1;i<workers;i++){const b=await chromium.launch(launchConfig);extraBrowsers.push(b);pages.push(await openPage(b));}
  async function captureRange({page,errors},from,to){
   for(let i=from;i<to;i++){
    const framePath=path.join(frameDir,String(i).padStart(6,'0')+'.jpg');
    if(fs.existsSync(framePath)&&fs.statSync(framePath).size>100){reused++;done++;continue}
    const b64=await page.evaluate(({t})=>window.storyforge.capture(t,.93),{t:i/ep.fps});
    if(errors.length)throw new Error(errors.join('; '));
    const jpg=Buffer.from(b64,'base64');
    if(jpg.length<100||jpg[0]!==0xff||jpg[1]!==0xd8)throw new Error('Invalid captured frame '+i);
    fs.writeFileSync(framePath+'.tmp',jpg);fs.renameSync(framePath+'.tmp',framePath);
    done++;if(done%90===1)console.log(`Rendered ${done}/${totalFrames}`);
   }
  }
  const outcomes=await Promise.allSettled(pages.map((p,i)=>captureRange(p,Math.floor(i*totalFrames/workers),Math.floor((i+1)*totalFrames/workers))));
  const failed=outcomes.find(x=>x.status==='rejected');if(failed)throw failed.reason;
  console.log(`Frames complete: ${totalFrames} (${reused} reused)`);
  const temp=path.join(out,ep.slug+'.pending.mp4');
  run('ffmpeg',['-hide_banner','-loglevel','error','-y','-framerate',String(ep.fps),'-i',path.join(frameDir,'%06d.jpg'),'-i',reuseSource??'mix.wav','-map','0:v:0','-map','1:a:0','-vf',filter,'-c:v','libx264','-preset','veryfast',...quality,'-threads','5','-color_range','tv',...(reuseSource?['-c:a','copy']:['-c:a','aac','-b:a','160k','-ar','48000','-ac','2']),'-t',String(duration),'-movflags','+faststart',temp],{cwd:out});
  const probe=spawnSync('ffprobe',['-v','error','-show_entries','format=duration,size:stream=codec_name,width,height,r_frame_rate,nb_frames,channels,duration','-of','json',temp],{encoding:'utf8'});
  if(probe.status!==0)throw new Error('ffprobe failed');
  const report=JSON.parse(probe.stdout);const v=report.streams.find(s=>s.codec_name==='h264'),a=report.streams.find(s=>s.codec_name==='aac');
  if(!v||!a||v.width!==finalWidth||v.height!==finalHeight||Number(v.nb_frames)!==totalFrames||Math.abs(Number(report.format.duration)-duration)>1/ep.fps+.06)throw new Error('Output validation failed: '+JSON.stringify(report));
  run('ffmpeg',['-v','error','-i',temp,'-f','null','-']);
  if(reuseSource){const a=packetHashes(reuseSource),b=packetHashes(temp);if(a.length!==b.length||a.some((x,i)=>x!==b[i]))throw Error('Approved AAC packet payload changed');report.approvedAacPacketsCopied=b.length;}
  fs.renameSync(temp,file);
  fs.writeFileSync(path.join(out,'verified.json'),JSON.stringify(report,null,2));
  console.log('MP4 verified:',file,JSON.stringify(report));
  // Preserve the original master resolution/FPS; independently encode and copy the approved mix.
  if(!reuseSource)run(process.execPath,[path.join(root,'scripts/export-delivery.mjs'),file,'--audio',path.join(out,'mix.wav')]);
 }
}finally{
 await Promise.allSettled(extraBrowsers.map(b=>b.close()));await browser?.close();await server?.close();
}
