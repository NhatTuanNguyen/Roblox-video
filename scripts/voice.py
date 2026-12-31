"""Generate Vietnamese speech using the authorized local Boxy preset, then mix supplied music."""
from pathlib import Path
import argparse,json,math,sys,subprocess,re,hashlib,os
import numpy as np
import soundfile as sf
from scipy import signal
from zerotts import ZeroTTS
from zerotts.voices import load_voice_dir
from speech_qa import SpeechRecognizer,assess,spoken_form,normalized,sentence_groups,strip_detached_tail,detached_onset,add_sentence_pauses,cut_guarded_utterance,Word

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
 return .65 if last else (.43 if narration.rstrip("”\"' ").endswith(("!","?","…")) else .38)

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
 h.update(Path(__file__).read_bytes());h.update(Path(__file__).with_name('speech_qa.py').read_bytes());h.update(str(seed).encode())
 return h.hexdigest()
def main():
 p=argparse.ArgumentParser();p.add_argument('episode',type=Path);p.add_argument('--assets',required=True,type=Path);p.add_argument('--out',required=True,type=Path);p.add_argument('--seed',type=int,default=9);p.add_argument('--approved-take',action='append',default=[],help='scene-id=directory with user-approved voice take');a=p.parse_args()
 ep=json.loads(a.episode.read_text(encoding='utf-8'));out=a.out.resolve();out.mkdir(parents=True,exist_ok=True);assets=a.assets.resolve();approved={k:Path(v).resolve() for k,v in (x.split('=',1) for x in a.approved_take)}
 voice_dir=assets/'boxy';meta=json.loads((voice_dir/'meta.json').read_text(encoding='utf-8'))
 tempo=min(float(meta.get('tempo',1.15)),1.0); cfg=float(meta.get('cfg_scale',1.5));eq=meta.get('eq','')
 if not .75<=tempo<=1.5 or not .5<=cfg<=3:raise SystemExit('Invalid voice preset settings')
 if eq and not re.fullmatch(r'entry\(-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?\)(?:;entry\(-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?\))*',eq):raise SystemExit('Invalid EQ preset')
 track=None if ep['music']=='none' else assets/'music'/f"{ep['music']}.mp3"
 if track and not track.is_file():raise SystemExit('Music is missing: '+str(track))
 # Verified local asset fingerprints guard against stale audio when the script changes.
 key=audio_key(ep,assets,a.seed)
 if approved:
  h=hashlib.sha256(key.encode())
  for name,directory in sorted(approved.items()):
   h.update(name.encode());h.update((directory/'voice-segments/00-00.wav').read_bytes());h.update((directory/'voice-segments/00-00-verified.json').read_bytes())
  key=h.hexdigest()
 if all((out/f).is_file() for f in ['mix.wav','voice.wav','timeline.json','captions.ass','audio-key.txt','speech-quality.json']) and (out/'audio-key.txt').read_text()==key:
  print('Reusing matched narration and mix',flush=True);return
 tts=ZeroTTS.from_pretrained('zeroweight-ai/ZeroTTS',intra_op_num_threads=max(1,min(8,int(os.getenv('STORYFORGE_TTS_THREADS','4')))));v=load_voice_dir(str(voice_dir));native=int(tts.sample_rate)
 asr=SpeechRecognizer(max(1,min(6,int(os.getenv('STORYFORGE_ASR_THREADS','2')))))
 fps=ep['fps'];timeline=[];clips=[];cap=[];pos=0
 segments=out/'voice-segments';segments.mkdir(exist_ok=True);qa=[]
 # A revision to one scene must not invalidate already verified takes in unrelated scenes.
 speech_hash=hashlib.sha256()
 for f in [Path(__file__),Path(__file__).with_name('speech_qa.py'),voice_dir/'meta.json',voice_dir/'voice.npz']:speech_hash.update(f.read_bytes())
 speech_hash.update(str(a.seed).encode());speech_base=speech_hash.hexdigest()
 def sample_key(text,seed_offset,i,j):
  h=hashlib.sha256(speech_base.encode());h.update(text.encode());h.update(f'{i}:{j}:{seed_offset}'.encode());return h.hexdigest()
 def generate(text,i,j,seed_offset):
  stem=f'{i:02}-{j:02}';cached=segments/(stem+'-verified.json');processed=segments/(stem+'.wav');sk=sample_key(text,seed_offset,i,j)
  if cached.is_file() and processed.is_file():
   saved=json.loads(cached.read_text());data,sr=sf.read(processed,dtype='float32')
   if saved.get('key')==sk and sr==SR and saved.get('verified') and len(data)==saved.get('samples'):
    return data,saved,[Word(w['token'],w['start'],w['end']) for w in saved['words']]
  raw=segments/(stem+'-raw.wav');last_error=''
  for attempt in range(4 if j==0 and len(sentence_groups(text))>1 else 7):
   np.random.seed(a.seed+i*100+j*13+seed_offset+attempt*5)
   extra=[2,2,3,1,3,2,4][attempt]
   # The temporary phrase moves the intended ending away from ZeroTTS EOA. It is cut, never delivered.
   guard='Đó là điều quan trọng.'
   spoken=spoken_form(text);guarded=spoken.rstrip(' .!?…’”\"')+('…' if attempt%2 else '.')+' '+guard
   generated=tts.synthesize(guarded,voice=v,cfg_scale=cfg,eoa_extra_frames=extra)
   wav=trim(generated,native)
   if len(wav)<native*.15: last_error='speech too short';continue
   sf.write(raw,wav/max(abs(wav).max(),.001)*.62,native)
   filters=f'highpass=f=80,atempo={tempo}'
   if eq:filters+=f",firequalizer=gain_entry='{eq}'"
   # No per-sentence loudness normalization: preserve consistent tone, mix once at the end.
   ff(['-i',raw,'-af',filters,'-ar',SR,'-ac',1,processed]);data,sr=sf.read(processed,dtype='float32')
   w=asr.recognize(data,SR);data,w,guard_report=cut_guarded_utterance(data,SR,text,guard,w)
   if data is None:last_error=str(guard_report);print(f'Retake guard {stem} #{attempt+1}: {last_error}',flush=True);continue
   ratio=speech_tail_ratio(data,SR)
   if ratio>.018:last_error=f'active endpoint {ratio:.4f}';continue
   r=assess(text,w)
   if not r['ok']:
    last_error=f"coverage={r['coverage']:.2f}, head={r['extraHead'][:5]}, endings={r['failedEndings']}, tail={r['extraTail'][:5]}";print(f'Retake {stem} #{attempt+1}: {last_error}',flush=True);continue
   onset=detached_onset(data,SR,r['firstWordStart'])
   if onset:last_error=f'detached leading vocal fragment: {onset}';print(f'Retake {stem} #{attempt+1}: {last_error}',flush=True);continue
   # The ASR word endpoint is only an estimate. Preserve an actual quiet release, never chop audible speech.
   final_word=float(r['lastWordEnd']);data,detached=strip_detached_tail(data,SR,final_word)
   if detached:print(f'Removed isolated post-word fragment {stem}: {detached}',flush=True)
   data,w,pauses=add_sentence_pauses(data,SR,text,w)
   if any(q.get('needsRetake') for q in pauses):last_error='no quiet boundary for a verified sentence pause';print(f'Retake {stem} #{attempt+1}: {last_error}',flush=True);continue
   r=assess(text,w);final_word=float(r['lastWordEnd'])
   if pauses:print(f'Punctuation pauses {stem}: {pauses}',flush=True)
   win=max(8,round(SR*.020));power=signal.convolve(data*data,np.ones(win,np.float32)/win,mode='same',method='fft');active=np.flatnonzero(power>max(float(power.max())*.00008,1e-9))
   if not len(active):last_error='silence';continue
   final_word=float(r['lastWordEnd']);active_end=(int(active[-1])+1)/SR
   if active_end>final_word+.23: last_error='unrecognized speech or noise after the intended ending';print(f'Retake {stem} #{attempt+1}: {last_error}',flush=True);continue
   actual_end=max(final_word,active_end)
   keep=min(len(data),math.ceil((actual_end+.14)*SR))
   if keep<=0 or actual_end>len(data)/SR+.04:last_error='ASR endpoint outside audio';continue
   data=data[:keep].copy();fade=min(len(data)//2,round(SR*.010));data[:fade]*=np.linspace(0,1,fade,dtype=np.float32);data[-fade:]*=np.linspace(1,0,fade,dtype=np.float32)
   sf.write(processed,data,SR)
   report={'key':sk,'verified':True,'headVerified':True,'text':text,'rawTailEnergyRatio':ratio,'eoaExtraFrames':extra,'seedOffset':seed_offset+attempt*5,'coverage':r['coverage'],'transcript':r['transcript'],'lastWordEnd':final_word,'speechEnd':actual_end,'detachedTailRemoved':detached,'sentencePauses':pauses,'guard':guard_report,'samples':len(data),'words':[dict(token=x.token,start=x.start,end=x.end) for x in w]}
   cached.write_text(json.dumps(report,ensure_ascii=False,indent=2));return data,report,w
  raise ValueError(f"Could not verify utterance {stem}: {last_error}; text={text}")
 def actual_captions(text,start,report,words):
  mapping=assess(text,words)['mapping'];groups=chunks(text);total=len(normalized(text));offset=0;boundaries=[]
  # Use recognized word endpoints wherever they align; interpolate unmatched short fragments.
  for group in groups:
   n=len(normalized(group));left=offset;right=offset+n-1;offset+=n
   indices=[mapping[k] for k in range(left,right+1) if k in mapping]
   st=min(words[j].start for j in indices) if indices else report['speechEnd']*left/max(1,total)
   en=max(words[j].end for j in indices) if indices else report['speechEnd']*(right+1)/max(1,total)
   boundaries.append([max(0,st-.025),min(report['speechEnd']+.08,en+.08),group])
  for idx,(st,en,group) in enumerate(boundaries):
   if idx+1<len(boundaries):en=min(en,boundaries[idx+1][0])
   if en<=st:en=st+.025
   cap.append((start+st,start+en,group))
 for i,s in enumerate(ep['scenes']):
  scene_start=pos;pos+=round(.03*SR);voice_start=pos/SR
  text=s['narration'];offsets=s.get('voiceSeedOffsets',[])
  # Read the entire natural scene in one take. If the model cannot verify a long take, split only at real sentence ends.
  if s['id'] in approved:
   d=approved[s['id']]/'voice-segments';m=json.loads((d/'00-00-verified.json').read_text());data,sr=sf.read(d/'00-00.wav',dtype='float32');w=[Word(**x) for x in m['words']]
   if sr!=SR or not m.get('userApproved') or m['text']!=text or not assess(text,w)['ok']:raise ValueError('Approved take does not match the requested scene')
   # Keep the exact user-approved waveform. Verification and caption alignment still apply.
   win=max(8,round(SR*.02));power=signal.convolve(data*data,np.ones(win,np.float32)/win,mode='same',method='fft');active=np.flatnonzero(power>max(float(power.max())*.00008,1e-9));speech_end=max(m['lastWordEnd'],(int(active[-1])+1)/SR)
   if detached_onset(data,SR,assess(text,w)['firstWordStart']):raise ValueError('Approved take has an isolated leading fragment; obtain a clean take')
   report={**m,'headVerified':True,'speechEnd':speech_end,'detachedTailRemoved':None,'sentencePauses':[],'guard':{'userApproved':True},'eoaExtraFrames':0,'seedOffset':0}
   sf.write(segments/f'{i:02}-00.wav',data,SR);(segments/f'{i:02}-00-verified.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
   candidates=[(text,data,report,w)]
  else:
   try:candidates=[(text,*generate(text,i,0,0))]
   except ValueError as first_error:
    parts=sentence_groups(text)
    if len(parts)<2:raise
    print(f'Whole-scene retakes failed; retry natural sentences for {s["id"]}',flush=True)
    candidates=[]
    for j,part in enumerate(parts):candidates.append((part,*generate(part,i,j+1,offsets[j] if j<len(offsets) else 0)))
  for j,(utterance,data,report,words) in enumerate(candidates):
   start=pos/SR;clips.append((pos,data));word_end=start+report['speechEnd'];clip_end=pos+len(data)
   actual_captions(utterance,start,report,words)
   qa.append(dict(sceneId=s['id'],sentence=j,text=utterance,voiceStart=start,voiceEnd=word_end,clipEnd=clip_end/SR,**{k:report[k] for k in ('verified','headVerified','coverage','transcript','rawTailEnergyRatio','eoaExtraFrames','seedOffset','detachedTailRemoved','sentencePauses','guard')}))
   # Short controlled pause from the last audible sound, not additive tail + gap.
   pos=max(clip_end,math.ceil((word_end+.23)*SR)) if j+1<len(candidates) else clip_end
  voice_end=word_end;hold=scene_pause(text,i==len(ep['scenes'])-1);pos=max(pos,math.ceil((voice_end+hold)*SR))
  frame_end=math.ceil(pos*fps/SR);pos=round(frame_end*SR/fps)
  timeline.append(dict(sceneId=s['id'],start=scene_start/SR,end=frame_end/fps,frames=frame_end-round(scene_start*fps/SR),voiceStart=voice_start,voiceEnd=voice_end,postVoiceHold=frame_end/fps-voice_end))
  if timeline[-1]['postVoiceHold']+1e-5<hold:raise ValueError('Scene ends too close to verified speech')
  print(f"Voice {i+1}/{len(ep['scenes'])}: {s['id']} ({timeline[-1]['end']-timeline[-1]['start']:.2f}s; {len(candidates)} verified take(s))",flush=True)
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
