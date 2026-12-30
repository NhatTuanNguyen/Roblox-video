"""Rebuild audio/captions and video from existing 3D frames, preserving all spoken syllables."""
import argparse,json,math,subprocess
from pathlib import Path
import numpy as np,soundfile as sf
from scipy import signal
from speech_qa import Word,assess,normalized,strip_detached_tail,add_sentence_pauses
from voice import ff,chunks,ass,effects,scene_pause,SR

p=argparse.ArgumentParser();p.add_argument('output',type=Path);p.add_argument('--assets',type=Path,default=Path('assets/private'));p.add_argument('--retake',action='append',default=[],help='scene-id=verified single-scene output directory');a=p.parse_args();out=a.output.resolve();replacements={k:Path(v).resolve() for k,v in (x.split('=',1) for x in a.retake)}
ep=json.loads((out/'episode.normalized.json').read_text());old_tl=json.loads((out/'timeline.json').read_text());old_qa=json.loads((out/'speech-quality.json').read_text());fps=ep['fps'];timeline=[];qa=[];clips=[];captions=[];pos=0;reports=[]

def load_takes(directory,idx,scene_id):
 metadata=json.loads((directory/'speech-quality.json').read_text());takes=[]
 for q in [x for x in metadata if x['sceneId']==scene_id]:
  files=[]
  for f in (directory/'voice-segments').glob(f'{idx:02}-*-verified.json'):
   m=json.loads(f.read_text())
   if m['text']==q['text']:files.append((f,m))
  if len(files)!=1:raise ValueError(f'No unique take: {scene_id}: {q["text"]}')
  f,m=files[0];data,sr=sf.read(f.with_name(f.name.replace('-verified.json','.wav')),dtype='float32');assert sr==SR
  takes.append((q['text'],data,m,[Word(**w) for w in m['words']]))
 if not takes:raise ValueError('No takes '+scene_id)
 return takes

def caption_groups(text,words,speech_end,start):
 mapping=assess(text,words)['mapping'];groups=chunks(text);total=len(normalized(text));offset=0;bounds=[]
 for group in groups:
  n=len(normalized(group));left=offset;right=offset+n-1;offset+=n;indices=[mapping[k] for k in range(left,right+1) if k in mapping]
  st=min(words[j].start for j in indices) if indices else speech_end*left/max(1,total);en=max(words[j].end for j in indices) if indices else speech_end*(right+1)/max(1,total)
  bounds.append((max(0,st-.025),min(speech_end+.08,en+.08),group))
 for i,(st,en,g) in enumerate(bounds):
  if i+1<len(bounds):en=min(en,bounds[i+1][0])
  captions.append((start+st,start+max(en,st+.025),g))

for i,(s,old) in enumerate(zip(ep['scenes'],old_tl)):
 scene_start=pos;pos+=round(.03*SR);voice_start=pos/SR
 if s['id'] in replacements:
  d=replacements[s['id']];takes=load_takes(d,0,s['id']);s['narration']=' '.join(t[0] for t in takes)
 else:takes=load_takes(out,i,s['id'])
 for j,(text,data,m,words) in enumerate(takes):
  sr=SR;data,tail=strip_detached_tail(data,sr,m['lastWordEnd']);data,words,pauses=add_sentence_pauses(data,sr,text,words)
  if any(x.get('needsRetake') for x in pauses):raise ValueError(f"Retake required {s['id']}: {pauses}")
  result=assess(text,words);assert result['ok'];win=max(8,round(sr*.02));power=signal.convolve(data*data,np.ones(win,np.float32)/win,mode='same',method='fft');active=np.flatnonzero(power>max(float(power.max())*.00008,1e-9));assert len(active)
  speech_end=max(result['lastWordEnd'],(int(active[-1])+1)/sr);keep=min(len(data),math.ceil((speech_end+.14)*sr));data=data[:keep];start=pos/sr;clips.append((pos,data));word_end=start+speech_end;clip_end=pos+len(data)
  caption_groups(text,words,speech_end,start)
  qa.append(dict(sceneId=s['id'],sentence=j,text=text,voiceStart=start,voiceEnd=word_end,clipEnd=clip_end/sr,verified=True,coverage=result['coverage'],transcript=result['transcript'],rawTailEnergyRatio=m['rawTailEnergyRatio'],detachedTailRemoved=tail,sentencePauses=pauses))
  if tail or pauses:reports.append((s['id'],tail,pauses))
  pos=max(clip_end,math.ceil((word_end+.23)*sr)) if j+1<len(takes) else clip_end
 voice_end=word_end;hold=scene_pause(s['narration'],i==len(ep['scenes'])-1)
 pos=max(pos,math.ceil((voice_end+hold)*SR),scene_start+round(old['frames']*SR/fps))
 frame_end=math.ceil(pos*fps/SR);pos=round(frame_end*SR/fps);frames=frame_end-round(scene_start*fps/SR)
 timeline.append(dict(sceneId=s['id'],start=scene_start/SR,end=frame_end/fps,frames=frames,voiceStart=voice_start,voiceEnd=voice_end,postVoiceHold=frame_end/fps-voice_end))
 print('Scene',s['id'],'frames',old['frames'],'->',frames,flush=True)
length=timeline[-1]['end'];voice=np.zeros(pos,dtype=np.float32)
for st,x in clips:voice[st:st+len(x)]+=x
sf.write(out/'voice-paced.wav',voice,SR);sf.write(out/'sfx-paced.wav',effects(ep,timeline,length),SR);ass(captions,out/'captions-paced.ass')
(out/'timeline-paced.json').write_text(json.dumps(timeline,indent=2));(out/'speech-quality-paced.json').write_text(json.dumps(qa,ensure_ascii=False,indent=2));(out/'pacing-report.json').write_text(json.dumps(reports,ensure_ascii=False,indent=2))
track=a.assets.resolve()/'music'/f"{ep['music']}.mp3" if ep['music']!='none' else None
if track:
 fl=f"[0:a]aformat=channel_layouts=stereo,asplit[v][key];[1:a]aformat=channel_layouts=stereo,volume=0.30,afade=t=in:d=0.1,afade=t=out:st={max(0,length-.65):.3f}:d=0.65[m];[m][key]sidechaincompress=threshold=0.026:ratio=4:attack=22:release=350[duck];[v][duck][2:a]amix=inputs=3:duration=first:normalize=0,loudnorm=I=-16:TP=-1.5[a]"
 ff(['-i',out/'voice-paced.wav','-stream_loop','-1','-i',track,'-i',out/'sfx-paced.wav','-filter_complex',fl,'-map','[a]','-ar',SR,'-ac',2,'-t',f'{length:.6f}',out/'mix-paced.wav'])
else:ff(['-i',out/'voice-paced.wav','-i',out/'sfx-paced.wav','-filter_complex','[0:a]aformat=channel_layouts=stereo[v];[v][1:a]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-16:TP=-1.5[a]','-map','[a]','-ar',SR,'-ac',2,'-t',f'{length:.6f}',out/'mix-paced.wav'])
# Reuse every original 3D frame; extend a scene only by holding its last frame when a longer pause needs room.
old_n=sum(x['frames'] for x in old_tl);dirs=[d for d in (out/'frames').iterdir() if d.is_dir() and len(list(d.glob('*.jpg')))==old_n]
if len(dirs)!=1:raise ValueError(f'Expected one complete original frame sequence, found {len(dirs)}')
source=dirs[0];target=out/'frames-paced';target.mkdir(exist_ok=True);old_idx=0;new_idx=0
for old,new in zip(old_tl,timeline):
 for j in range(new['frames']):
  src=source/f"{old_idx+min(j,old['frames']-1):06}.jpg";dst=target/f'{new_idx:06}.jpg'
  if dst.is_symlink() or dst.exists():dst.unlink()
  dst.symlink_to(src.resolve());new_idx+=1
 old_idx+=old['frames']
for stale in target.glob('*.jpg'):
 if int(stale.stem)>=new_idx:stale.unlink()
rate=max(850,min(3600,math.floor((17.4*1024*1024*8/length)/1000-200)));master=out/(ep['slug']+'-paced-master.mp4');final=out/(ep['slug']+'-paced-final.mp4')
subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-framerate',str(fps),'-i',str(target/'%06d.jpg'),'-i',str(out/'mix-paced.wav'),'-vf','scale=1080:1920:flags=lanczos:in_range=full:out_range=tv,subtitles=captions-paced.ass,format=yuv420p','-c:v','libx264','-preset','veryfast','-b:v',f'{rate}k','-maxrate',f'{math.ceil(rate*1.14)}k','-bufsize',f'{rate*2}k','-threads','4','-color_range','tv','-c:a','aac','-b:a','160k','-ar','48000','-ac','2','-t',str(length),'-movflags','+faststart',str(master)],cwd=out,check=True)
subprocess.run(['node',str(Path(__file__).resolve().with_name('export-delivery.mjs')),str(master),'--audio',str(out/'mix-paced.wav'),'--out',str(final)],check=True)
print('Paced final',final,flush=True)
