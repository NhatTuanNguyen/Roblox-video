"""Repair already-rendered speech tails without changing the picture, captions or timing."""
import argparse,json,math
from pathlib import Path
import numpy as np,soundfile as sf
from speech_qa import strip_detached_tail
from voice import ff

p=argparse.ArgumentParser();p.add_argument('output',type=Path);p.add_argument('--assets',type=Path,default=Path('assets/private'));a=p.parse_args();out=a.output.resolve()
ep=json.loads((out/'episode.normalized.json').read_text());tl=json.loads((out/'timeline.json').read_text());qa=json.loads((out/'speech-quality.json').read_text());voice,sr=sf.read(out/'voice.wav',dtype='float32');assert sr==48000 and voice.ndim==1
scene_idx={s['sceneId']:i for i,s in enumerate(tl)};repairs=[]
for q in qa:
 i=scene_idx[q['sceneId']];segments=out/'voice-segments';options=[]
 for f in segments.glob(f'{i:02}-*-verified.json'):
  m=json.loads(f.read_text())
  if m['text']==q['text']:options.append((f,m))
 if len(options)!=1:raise ValueError('Could not locate unique verified take '+q['sceneId']+': '+q['text'])
 f,m=options[0];data,ss=sf.read(f.with_name(f.name.replace('-verified.json','.wav')),dtype='float32');assert ss==sr
 cleaned,repair=strip_detached_tail(data,sr,m['lastWordEnd'])
 if repair:
  start=round(q['voiceStart']*sr);cut=start+len(cleaned);end=min(len(voice),round(q['clipEnd']*sr));assert cut<=end
  # The cutoff is inside the proven silent valley, before the next isolated pulse.
  voice[cut:end]=0
  repairs.append({'sceneId':q['sceneId'],'sentence':q['sentence'],'text':q['text'],'absoluteCutoff':cut/sr,**repair})
  q['detachedTailRemoved']=repair
  q['clipEnd']=cut/sr
  print('Removed detached fragment:',q['sceneId'],repair,flush=True)
sf.write(out/'voice-clean.wav',voice,sr)
track=a.assets.resolve()/'music'/f"{ep['music']}.mp3" if ep['music']!='none' else None
length=tl[-1]['end'];sfx=out/'sfx.wav'
if track:
 fade=max(0,length-.65);fl=f"[0:a]aformat=channel_layouts=stereo,asplit[v][key];[1:a]aformat=channel_layouts=stereo,volume=0.30,afade=t=in:d=0.1,afade=t=out:st={fade:.3f}:d=0.65[m];[m][key]sidechaincompress=threshold=0.026:ratio=4:attack=22:release=350[duck];[v][duck][2:a]amix=inputs=3:duration=first:normalize=0,loudnorm=I=-16:TP=-1.5[a]"
 ff(['-i',out/'voice-clean.wav','-stream_loop','-1','-i',track,'-i',sfx,'-filter_complex',fl,'-map','[a]','-ar',sr,'-ac',2,'-t',f'{length:.6f}',out/'mix-clean.wav'])
else:ff(['-i',out/'voice-clean.wav','-i',sfx,'-filter_complex','[0:a]aformat=channel_layouts=stereo[v];[v][1:a]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-16:TP=-1.5[a]','-map','[a]','-ar',sr,'-ac',2,'-t',f'{length:.6f}',out/'mix-clean.wav'])
(out/'tail-repair.json').write_text(json.dumps({'duration':length,'repairs':repairs},ensure_ascii=False,indent=2));(out/'speech-quality-clean.json').write_text(json.dumps(qa,ensure_ascii=False,indent=2));print('Verified repair count',len(repairs),flush=True)
