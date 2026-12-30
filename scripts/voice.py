"""Generate Vietnamese speech using the authorized local Boxy preset, then mix supplied music."""
from pathlib import Path
import argparse,json,math,sys,subprocess,re,hashlib,os
import numpy as np
import soundfile as sf
from scipy import signal
from zerotts import ZeroTTS
from zerotts.voices import load_voice_dir

SR=48000
def ff(args):subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y',*map(str,args)],check=True)
def trim(a,sr):
 a=np.asarray(a,dtype=np.float32).squeeze()
 if not len(a) or not np.all(np.isfinite(a)) or np.max(np.abs(a))<1e-5:raise ValueError('Voice produced silence')
 energy=signal.convolve(a*a,np.ones(max(8,int(sr*.012)),np.float32)/max(8,int(sr*.012)),mode='same',method='fft')
 # Quiet final consonants/vowels must survive trimming. Keep a conservative release.
 idx=np.flatnonzero(energy>max(np.max(energy)*.000025,1e-9))
 if not len(idx):raise ValueError('No speech in audio')
 return a[max(0,idx[0]-int(sr*.060)):min(len(a),idx[-1]+int(sr*.220))]
def speech_tail_ratio(a,sr):
 a=np.asarray(a,dtype=np.float32).squeeze()
 # Avoid judging total silence as a complete utterance. Compare end energy to peak short-window RMS.
 win=max(8,int(sr*.035));power=signal.convolve(a*a,np.ones(win,np.float32)/win,mode='same',method='fft')
 return float(np.mean(a[-win:]**2)/max(float(power.max()),1e-9))
def scene_pause(narration,last=False):
 # The cut must never occur immediately at the final audible phoneme.
 return .85 if last else (.58 if narration.rstrip("”\"' ").endswith(("!","?","…")) else .46)

def chunks(text):
 words=text.strip().split();out=[];p=[]
 for w in words:
  p.append(w)
  if len(p)>=5 or (len(p)>=3 and re.search(r'[,.;!?…]$',w)):out.append(' '.join(p));p=[]
 if p:
  if len(p)==1 and out and len(out[-1].split())<6:out[-1]+=' '+p[0]
  else:out.append(' '.join(p))
 return out
def times(t):
 x=round(t*100);h,x=divmod(x,360000);m,x=divmod(x,6000);s,x=divmod(x,100);return f'{h}:{m:02d}:{s:02d}.{x:02d}'
def ass(captions,out):
 head="""[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0
ScaledBorderAndShadow: yes
[V4+ Styles]
Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding
Style: Main,Noto Sans,69,&H00FFFFFF,&H00FFFFFF,&H00161521,&H90000000,-1,0,0,0,100,100,0,0,1,7,3,2,85,85,328,1
[Events]
Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text
"""
 # Highlight a small number of key words; no user input becomes executable ASS syntax.
 boldwords=['số ba','số một','mất tích','biến mất','không có ai','giống hệt tôi','con trai cô','số hai','số bốn','người thứ tư']
 lines=[]
 for start,end,text in captions:
  t=text.replace('{','').replace('}','').replace('\\','')
  for k in boldwords:
   if k in t.lower():
    i=t.lower().index(k);t=t[:i]+r'{\c&H4CDFFF&}'+t[i:i+len(k)]+r'{\c&HFFFFFF&}'+t[i+len(k):];break
  lines.append(f'Dialogue: 0,{times(start)},{times(end)},Main,,0,0,0,,{{\\fad(35,35)}}{t}')
 out.write_text(head+'\n'.join(lines)+'\n',encoding='utf-8')
def effects(ep,timeline,length):
 n=round(length*SR);arr=np.zeros((n,2),dtype=np.float32);rng=np.random.default_rng(131)
 def ev(t,a,pan=0):
  start=round(t*SR);a=a[:max(0,n-start)]
  if len(a):arr[start:start+len(a),0]+=a*np.sqrt(1-pan);arr[start:start+len(a),1]+=a*np.sqrt(1+pan)
 for s,tl in zip(ep['scenes'],timeline):
  for effect in s.get('sfx',[]):
   t=tl['start']+(tl['end']-tl['start'])*effect['at'];kind=effect['kind']
   u=np.arange(int(.40*SR))/SR
   if kind in ('beep','chime'):
    f=630 if kind=='beep' else 875
    a=(np.sin(u*2*np.pi*f)+.20*np.sin(u*2*np.pi*f*2))*np.exp(-8*u)*.10
   elif kind=='whoosh':
    a=rng.normal(size=len(u))*.03*np.sin(np.pi*u/.4)**2
   else:
    f={'knock':105,'door':82,'impact':62,'footstep':125}.get(kind,105)
    a=(np.sin(2*np.pi*(f*u-8*u*u))*np.exp(-19*u)+.16*rng.normal(size=len(u))*np.exp(-65*u))*(.17 if kind=='impact' else .08)
   a[:200]*=np.linspace(0,1,200);ev(t,a,.13 if kind=='footstep' else 0)
 return arr
def audio_signature(ep):
 return {'fps':ep['fps'],'language':ep['language'],'music':ep['music'],'scenes':[{'id':s['id'],'narration':s['narration'],'voiceSeedOffsets':s.get('voiceSeedOffsets',[]),'sfx':s.get('sfx',[])} for s in ep['scenes']]}
def audio_key(ep,assets,seed):
 h=hashlib.sha256(json.dumps(audio_signature(ep),sort_keys=True,ensure_ascii=False).encode())
 track=None if ep['music']=='none' else assets/'music'/f"{ep['music']}.mp3"
 for f in [assets/'boxy/meta.json',assets/'boxy/voice.npz',*([track] if track else [])]:h.update(f.read_bytes())
 h.update(Path(__file__).read_bytes());h.update(str(seed).encode())
 return h.hexdigest()
def main():
 p=argparse.ArgumentParser();p.add_argument('episode',type=Path);p.add_argument('--assets',required=True,type=Path);p.add_argument('--out',required=True,type=Path);p.add_argument('--seed',type=int,default=9);a=p.parse_args()
 ep=json.loads(a.episode.read_text(encoding='utf-8'));out=a.out.resolve();out.mkdir(parents=True,exist_ok=True);assets=a.assets.resolve()
 voice_dir=assets/'boxy';meta=json.loads((voice_dir/'meta.json').read_text(encoding='utf-8'))
 tempo=float(meta.get('tempo',1.15));cfg=float(meta.get('cfg_scale',1.5));eq=meta.get('eq','')
 if not .75<=tempo<=1.5 or not .5<=cfg<=3:raise SystemExit('Invalid voice preset settings')
 if eq and not re.fullmatch(r'entry\(-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?\)(?:;entry\(-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?\))*',eq):raise SystemExit('Invalid EQ preset')
 track=None if ep['music']=='none' else assets/'music'/f"{ep['music']}.mp3"
 if track and not track.is_file():raise SystemExit('Music is missing: '+str(track))
 # Verified local asset fingerprints guard against stale audio when the script changes.
 key=audio_key(ep,assets,a.seed)
 if all((out/f).is_file() for f in ['mix.wav','voice.wav','timeline.json','captions.ass','audio-key.txt','speech-quality.json']) and (out/'audio-key.txt').read_text()==key:
  print('Reusing matched narration and mix',flush=True);return
 tts=ZeroTTS.from_pretrained('zeroweight-ai/ZeroTTS',intra_op_num_threads=max(1,min(8,int(os.getenv('STORYFORGE_TTS_THREADS','4'))))); v=load_voice_dir(str(voice_dir));native=int(tts.sample_rate)
 fps=ep['fps'];timeline=[];clips=[];cap=[];pos=0
 inter=.23
 segments=out/'voice-segments';segments.mkdir(exist_ok=True)
 qa=[]
 # Synthesize complete spoken sentences with the supplied preset; derive caption and cut timing from audio.
 for i,s in enumerate(ep['scenes']):
  scene_start=pos;pos+=round(.045*SR);voice_start=pos/SR
  sentences=[x.strip() for x in re.split(r'(?<=[.!?…])\s+',s['narration']) if x.strip()]
  for j,txt in enumerate(sentences):
   offsets=s.get('voiceSeedOffsets',[])
   seed_offset=offsets[j] if j<len(offsets) else 0
   for attempt in range(6):
    try:
     np.random.seed(a.seed+i*100+j*13+seed_offset+attempt*5)
     # ZeroTTS defaults to only one codec frame after EOA (80 ms). Retain a full release.
     extra=math.ceil(float(tts.frame_rate)*(.48+(attempt%3)*.16))
     generated=tts.synthesize(txt,voice=v,cfg_scale=cfg,eoa_extra_frames=extra)
     tail_ratio=speech_tail_ratio(generated,native)
     if tail_ratio>.018:raise ValueError(f'Synthesis still energetic at endpoint ({tail_ratio:.4f}); regenerate utterance')
     wav=trim(generated,native)
     if len(wav)<native*.15:raise ValueError('Speech too short')
     break
    except Exception:
     if attempt==5:raise
   raw=segments/f'{i:02}-{j:02}-raw.wav';processed=segments/f'{i:02}-{j:02}.wav'
   sf.write(raw,wav/max(abs(wav).max(),.001)*.62,native)
   filters=f'highpass=f=80,atempo={tempo}'
   if eq:filters+=f",firequalizer=gain_entry='{eq}'"
   filters+=',loudnorm=I=-16:TP=-1.5'
   ff(['-i',raw,'-af',filters,'-ar',SR,'-ac',1,processed])
   data,sr=sf.read(processed,dtype='float32')
   if sr!=SR or len(data)==0:raise ValueError('Bad processed speech')
   # Apply only a tiny click-prevention fade, after preserving the model's natural release.
   fade=min(len(data)//2,round(SR*.012));data[:fade]*=np.linspace(0,1,fade,dtype=np.float32);data[-fade:]*=np.linspace(1,0,fade,dtype=np.float32)
   start=pos/SR;clips.append((pos,data));pos+=len(data);end=pos/SR
   qa.append(dict(sceneId=s['id'],sentence=j,text=txt,voiceStart=start,voiceEnd=end,eoaExtraFrames=extra,seedOffset=seed_offset,rawTailEnergyRatio=tail_ratio))
   groups=chunks(txt);weights=[sum(1+min(len(x),6)*.13 for x in g.split()) for g in groups];total=sum(weights);cum=0
   for g,w in zip(groups,weights):
    st=start+(end-start)*cum/total;cum+=w;en=start+(end-start)*cum/total;cap.append((st,en,g))
   if j+1<len(sentences):pos+=round(inter*SR)
  voice_end=pos/SR;hold=scene_pause(s['narration'],i==len(ep['scenes'])-1);pos+=round(hold*SR)
  frame_end=math.ceil(pos*fps/SR);pos=round(frame_end*SR/fps)
  timeline.append(dict(sceneId=s['id'],start=scene_start/SR,end=frame_end/fps,frames=frame_end-round(scene_start*fps/SR),voiceStart=voice_start,voiceEnd=voice_end,postVoiceHold=frame_end/fps-voice_end))
  if timeline[-1]['postVoiceHold']+1e-5<hold:raise ValueError('Scene ends too close to speech')
  print(f"Voice {i+1}/{len(ep['scenes'])}: {s['id']} ({timeline[-1]['end']-timeline[-1]['start']:.2f}s)",flush=True)
 length=timeline[-1]['end'];voice=np.zeros(pos,dtype=np.float32)
 for st,x in clips:voice[st:st+len(x)]+=x
 sf.write(out/'voice.wav',voice,SR);sf.write(out/'sfx.wav',effects(ep,timeline,length),SR)
 ass(cap,out/'captions.ass');(out/'timeline.json').write_text(json.dumps(timeline,indent=2),encoding='utf-8')
 if track:
  # User-supplied music only. Loop the original recording if necessary; duck it beneath dialogue.
  fade=max(0,length-.65)
  fl=f"[0:a]aformat=channel_layouts=stereo,asplit[v][key];[1:a]aformat=channel_layouts=stereo,volume=0.30,afade=t=in:d=0.1,afade=t=out:st={fade:.3f}:d=0.65[m];[m][key]sidechaincompress=threshold=0.026:ratio=4:attack=22:release=350[duck];[v][duck][2:a]amix=inputs=3:duration=first:normalize=0,loudnorm=I=-16:TP=-1.5[a]"
  ff(['-i',out/'voice.wav','-stream_loop','-1','-i',track,'-i',out/'sfx.wav','-filter_complex',fl,'-map','[a]','-ar',SR,'-ac',2,'-t',f'{length:.6f}',out/'mix.wav'])
 else:
  ff(['-i',out/'voice.wav','-i',out/'sfx.wav','-filter_complex','[0:a]aformat=channel_layouts=stereo[v];[v][1:a]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-16:TP=-1.5[a]','-map','[a]','-ar',SR,'-ac',2,'-t',f'{length:.6f}',out/'mix.wav'])
 (out/'speech-quality.json').write_text(json.dumps(qa,ensure_ascii=False,indent=2),encoding='utf-8')
 (out/'audio-key.txt').write_text(key)
 print(f'Audio and timeline ready: {length:.2f}s; requested target {ep["targetSeconds"]}s',flush=True)
if __name__=='__main__':main()
