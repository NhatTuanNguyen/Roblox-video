import {StoryForge} from './engine.ts';
import type {TimelineScene} from './schema.ts';
import {parseEpisode} from './schema.ts';
import demo from '../episodes/nguoi-thua.json';
const sf=new StoryForge(document.body);
declare global{interface Window{storyforge:StoryForge;storyforgeReady:boolean;}}
window.storyforge=sf;window.storyforgeReady=true;
if(!new URLSearchParams(location.search).has('render')){
 const ep=parseEpisode(demo);let end=0;
 const timeline:TimelineScene[]=ep.scenes.map(s=>{const frames=Math.round(Math.max(2,s.narration.split(/\s+/).length/4.5)*ep.fps);const start=end;end+=frames/ep.fps;return{sceneId:s.id,start,end,frames,voiceStart:start,voiceEnd:end}});
 const width=Math.max(90,Math.floor(Math.min(innerWidth,innerHeight*9/16,720)/9)*9);sf.load(ep,timeline,width,width*16/9);
 const c=document.getElementById('controls')!;c.hidden=false;
 const range=document.getElementById('seek') as HTMLInputElement;
 const label=document.getElementById('time')!;range.max=String(end);
 let playing=true,origin=performance.now(),at=0;
 document.getElementById('play')!.onclick=()=>{playing=!playing;origin=performance.now()-at*1000};
 range.oninput=()=>{at=Number(range.value);origin=performance.now()-at*1000;sf.frame(at)};
 function tick(now:number){if(playing){at=((now-origin)/1000)%end;sf.frame(at);range.value=String(at)}label.textContent=at.toFixed(1)+' / '+end.toFixed(1)+'s';requestAnimationFrame(tick)}requestAnimationFrame(tick);
}
