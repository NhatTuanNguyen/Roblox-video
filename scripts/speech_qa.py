"""Local transcript-based speech QA. ASR is an imperfect signal, not a listening claim."""
from difflib import SequenceMatcher
import os
import re,unicodedata
from dataclasses import dataclass

DIGITS=['không','một','hai','ba','bốn','năm','sáu','bảy','tám','chín']
def vietnamese_number(n:int)->str:
 if n<10:return DIGITS[n]
 if n<100:
  t,u=divmod(n,10);return ('mười' if t==1 else DIGITS[t]+' mươi')+(' '+('mốt' if t>1 and u==1 else 'lăm' if u==5 else DIGITS[u]) if u else '')
 if n<1000:
  h,r=divmod(n,100);return DIGITS[h]+' trăm'+((' lẻ ' if r<10 else ' ')+vietnamese_number(r) if r else '')
 return ' '.join(DIGITS[int(x)] for x in str(n))
def spoken_form(text:str)->str:
 text=re.sub(r'\bATM\b','a tê em',text,flags=re.I)
 text=re.sub(r'\bthứ\s+4\b','thứ tư',text,flags=re.I)
 return re.sub(r'\b\d{1,6}\b',lambda m:vietnamese_number(int(m.group())),text)
def normalized(text:str)->list[str]:
 text=spoken_form(text).lower().replace('đ','d');text=''.join(c for c in unicodedata.normalize('NFD',text) if unicodedata.category(c)!='Mn')
 return re.findall(r'[a-z0-9]+',text)
def normalized_whisper_word(raw:str,previous:str|None=None)->list[str]:
 # Whisper often emits the numeral in an ordinal as a separate timed word.
 # Vietnamese "thứ 4" is spoken as "thứ tư", not "thứ bốn".
 if previous=='thu' and raw.strip().strip(".,!?…“”’'\"")=='4':
  return ['tu']
 return normalized(raw)
def sentence_groups(text:str)->list[str]:
 return [p.strip() for p in re.split(r'(?<=[.!?…])[”\"’\']*\s+',text) if p.strip()]
def similar(a,b):
 if a==b:return True
 return min(len(a),len(b))>=4 and SequenceMatcher(None,a,b).ratio()>=.75
@dataclass
class Word:
 token:str; start:float; end:float

def align(expected,heard):
 """Monotonic token edit alignment. Only exact/near matches are credited."""
 n,m=len(expected),len(heard);cost=[[0.]*(m+1) for _ in range(n+1)];prev=[[None]*(m+1) for _ in range(n+1)]
 for i in range(1,n+1):cost[i][0]=i;prev[i][0]=(i-1,0,False)
 for j in range(1,m+1):cost[0][j]=j;prev[0][j]=(0,j-1,False)
 for i in range(1,n+1):
  for j in range(1,m+1):
   a,b=expected[i-1],heard[j-1];match=similar(a,b);sub=0 if a==b else .4 if match else 1.25
   choices=[(cost[i-1][j-1]+sub,(i-1,j-1,match)),(cost[i-1][j]+1,(i-1,j,False)),(cost[i][j-1]+1,(i,j-1,False))]
   cost[i][j],prev[i][j]=min(choices,key=lambda q:q[0])
 i,j=n,m;mapping={}
 while i or j:
  a,b,match=prev[i][j]
  if match:mapping[i-1]=j-1
  i,j=a,b
 return mapping

def assess(text:str,words:list[Word]):
 expected=normalized(text);heard=[q.token for q in words];mapping=align(expected,heard)
 coverage=len(mapping)/max(1,len(expected));boundaries=[];count=0
 for sentence in sentence_groups(text):
  count+=len(normalized(sentence))
  if count:boundaries.append(count-1)
 # Every spoken sentence must finish; the scene's last word may not be followed by hallucinated speech.
 # A missing sentence-ending word is never excused merely because neighboring words align.
 failed=[]
 for i in boundaries:
  if i not in mapping:failed.append(expected[i])
  elif i>1 and not any(j in mapping for j in (i-1,i-2)):failed.append(expected[i])
 first=mapping.get(0,-1);extra_head=heard[:first] if first>=0 else heard;start_ok=first>=0 and not extra_head
 last=mapping.get(len(expected)-1,-1);extra=heard[last+1:] if last>=0 else heard
 # Final token must be matched exactly if short; a near match on long accented syllables is allowed.
 final_ok=last>=0 and similar(expected[-1],heard[last]) and not extra
 longest_missing=0;run=0
 for i in range(len(expected)):
  run=0 if i in mapping else run+1;longest_missing=max(longest_missing,run)
 return {'ok':bool(coverage>=.78 and start_ok and final_ok and not failed and longest_missing<4),'coverage':coverage,'failedEndings':failed,'extraHead':extra_head,'firstWordStart':words[first].start if first>=0 else None,'failedStart':not start_ok,'extraTail':extra,'longestMissing':longest_missing,'mapping':mapping,'lastWordEnd':words[last].end if last>=0 else 0.0,'transcript':' '.join(heard)}

class SpeechRecognizer:
 def __init__(self,threads=2):
  from faster_whisper import WhisperModel
  self.model=WhisperModel('small',device='cpu',compute_type='int8',cpu_threads=threads,download_root=os.environ.get('STORYFORGE_ASR_CACHE'))
 def recognize(self,data,sr):
  from scipy.signal import resample_poly
  import math,numpy as np
  g=math.gcd(sr,16000);pcm=resample_poly(np.asarray(data,dtype=np.float32),16000//g,sr//g).astype(np.float32)
  # Pass PCM directly, avoiding a dependency-specific audio file decoding path.
  segs,_=self.model.transcribe(pcm,language='vi',beam_size=3,word_timestamps=True,vad_filter=False,condition_on_previous_text=False)
  words=[]
  for s in segs:
   for w in s.words or []:
    ts=normalized_whisper_word(w.word,words[-1].token if words else None)
    for i,t in enumerate(ts):
     words.append(Word(t,float(w.start)+(float(w.end)-float(w.start))*i/len(ts),float(w.start)+(float(w.end)-float(w.start))*(i+1)/len(ts)))
  return words

def detached_onset(data,sr,first_word_start):
 """Flag an audible isolated fragment before the first aligned word; never cut it blindly."""
 import numpy as np,math
 if first_word_start is None or first_word_start<.12:return None
 a=np.asarray(data,dtype=np.float32);w=max(1,round(sr*.01));n=len(a)//w
 if n<2:return None
 rms=np.sqrt(np.mean(a[:n*w].reshape(n,w)**2,axis=1));peak=float(rms.max())
 if peak<1e-6:return None
 quiet=max(peak*.012,1e-6);audible=max(peak*.035,3e-6)
 hi=min(n,max(0,math.floor((first_word_start-.025)*sr/w)));i=0
 while i<hi:
  if rms[i]<=quiet:i+=1;continue
  begin=i
  while i<hi and rms[i]>quiet:i+=1
  end=i
  j=i
  while j<hi and rms[j]<=quiet:j+=1
  if end-begin>=3 and j-end>=8 and float(rms[begin:end].max())>=audible:
   return {'fragmentStart':begin*w/sr,'fragmentEnd':end*w/sr,'quietGapMs':(j-end)*w/sr*1000,'firstWordStart':first_word_start}
  i=max(j,i+1)
 return None

def strip_detached_tail(data,sr,last_word_end):
 """Remove only a detached post-sentence fragment after verified speech.

 ZeroTTS can emit a new active burst after a near-digital-silence gap when
 decoder tail frames continue. A normal continuous final phoneme is never cut.
 """
 import numpy as np, math
 a=np.asarray(data,dtype=np.float32);w=max(1,round(sr*.01));n=len(a)//w
 if n<2:return a,None
 blocks=a[:n*w].reshape(n,w);rms=np.sqrt(np.mean(blocks*blocks,axis=1));peak=float(rms.max())
 if peak<1e-6:return a,None
 # Real observed defect: 80–200+ ms at ~digital silence before the spurious syllable.
 quiet=max(peak*.001,1e-6);audible=max(peak*.006,2e-6)
 i=max(0,math.floor((last_word_end-.015)*sr/w));min_run=math.ceil(.075*sr/w)
 while i<n:
  if rms[i]>quiet:i+=1;continue
  begin=i
  while i<n and rms[i]<=quiet:i+=1
  if i-begin<min_run or i>=n:continue
  later=rms[i:]
  # Only cut when a significant detached pulse exists after the genuine near-silence.
  significant=int(np.count_nonzero(later>audible))>=2 and float(later.max())>audible*1.8
  gap_start=begin*w/sr
  if significant and gap_start>=last_word_end-.025:
   cutoff=min(len(a),max(round(last_word_end*sr),begin*w+min(i-begin,8)*w))
   return a[:cutoff].copy(),{'gapStart':gap_start,'gapMs':round((i-begin)*w/sr*1000,1),'fragmentStart':i*w/sr,'removedSeconds':(len(a)-cutoff)/sr,'cutoff':cutoff/sr}
 return a,None

def add_sentence_pauses(data,sr,text,words,min_pause=.22):
 """Add natural full-stop pauses only at a quiet acoustic valley between verified words.

 The complete take remains continuous; no syllable is synthesized or cut separately.
 Returned word timestamps include the inserted silence, for caption alignment.
 """
 import numpy as np,math
 a=np.asarray(data,dtype=np.float32);word_list=[Word(x.token,x.start,x.end) for x in words]
 assessment=assess(text,word_list);mapping=assessment['mapping'];parts=sentence_groups(text);boundaries=[];count=0;unmapped=[]
 for p in parts[:-1]:
  count+=len(normalized(p));left=mapping.get(count-1);right=mapping.get(count)
  # ASR may misrecognize the first syllable of the next sentence while its neighbors align.
  if right is None and left is not None and mapping.get(count+1)==left+2:right=left+1
  if left is not None and right is not None and right>left:boundaries.append((left,right,.24 if p.rstrip('”\"').endswith(('!','?')) else min_pause))
  else:unmapped.append({'afterWord':normalized(p)[-1] if normalized(p) else '', 'inserted':0.,'needsRetake':True,'reason':'sentence boundary not aligned'})
 # Work from the end so earlier positions remain stable. Later words are shifted as needed.
 report=list(unmapped)
 for left,right,target in reversed(boundaries):
  l,r=word_list[left],word_list[right];mid=(l.end+r.start)/2
  if l.end-l.start<min_syllable_duration(l.token)-1e-5:
   report.append({'afterWord':l.token,'beforeWord':r.token,'inserted':0.,'needsRetake':True,'reason':'sentence-ending syllable too short','duration':l.end-l.start});continue
  if r.start-l.end>=target-.02:continue
  w=max(1,round(sr*.01));n=len(a)//w;rms=np.sqrt(np.mean(a[:n*w].reshape(n,w)**2,axis=1));peak=float(rms.max())
  quiet=max(peak*.025,1e-6);lo=max(0,math.floor((min(l.end,r.start)-.12)*sr/w));hi=min(n,math.ceil((max(l.end,r.start)+.16)*sr/w))
  runs=[];i=lo
  while i<hi:
   if rms[i]>quiet:i+=1;continue
   start=i
   while i<n and rms[i]<=quiet:i+=1
   if i-start>=1:runs.append((start,i))
  if not runs:
   report.append({'afterWord':l.token,'beforeWord':r.token,'inserted':0.,'needsRetake':True,'reason':'no safe quiet boundary'});continue
  # Favor a genuine quiet gap near the recognized boundary rather than silence inside another word.
  start,end=max(runs,key=lambda q:((q[1]-q[0])*.01-abs(((q[0]+q[1])*w/(2*sr))-mid)*.35))
  gap=(end-start)*w/sr;need=max(0.,target-gap)
  if need<.035:continue
  cut=(start+end)*w//2;added=round(need*sr)
  # A short click-prevention fade only in the low-energy trough.
  fade=min(round(sr*.003),cut,len(a)-cut);before=a[:cut].copy();after=a[cut:].copy()
  if fade:before[-fade:]*=np.linspace(1,0,fade,dtype=np.float32);after[:fade]*=np.linspace(0,1,fade,dtype=np.float32)
  a=np.concatenate([before,np.zeros(added,dtype=np.float32),after]);delta=added/sr;cut_t=cut/sr
  for j,q in enumerate(word_list):
   if j>=right:q.start+=delta;q.end+=delta
  report.append({'afterWord':l.token,'beforeWord':r.token,'at':cut_t,'originalGap':gap,'inserted':delta,'needsRetake':False})
 return a,word_list,sorted(report,key=lambda p:p.get('at',0.))

def min_syllable_duration(token):
 # Vietnamese closed syllables with a final consonant naturally release faster than open vowels.
 # User-reported open endings (ra, ba, lau) retain the stricter 180 ms heuristic.
 return .18 if token and token[-1] in "aeiouy" else .12

def cut_guarded_utterance(data,sr,text,guard,words,min_final=None):
 """Keep an intended utterance before a temporary spoken continuation.

 Speaking a short guard phrase moves the real last word away from model EOA.
 The guard is never delivered: cut only in a verified quiet valley after the
 full intended word and before the guard's first word. Retake if uncertain.
 """
 import numpy as np,math
 ref=normalized(text);expected=normalized(text+' '+guard);heard=[w.token for w in words];mapping=align(expected,heard);left=mapping.get(len(ref)-1);right=mapping.get(len(ref))
 if left is None:return None,None,{'ok':False,'reason':'intended last word missing'}
 if right is None and mapping.get(len(ref)+1)==left+2:right=left+1
 if right is None or right<=left:return None,None,{'ok':False,'reason':'guard boundary missing'}
 ref_words=words[:left+1];r=assess(text,ref_words)
 if not r['ok']:return None,None,{'ok':False,'reason':'reference transcript failed','coverage':r['coverage'],'head':r['extraHead'],'failedStart':r['failedStart'],'endings':r['failedEndings']}
 L,R=words[left],words[right];dur=L.end-L.start;minimum=min_syllable_duration(ref[-1]) if min_final is None else min_final
 if dur<minimum-1e-5:return None,None,{'ok':False,'reason':'last syllable too short','lastWordDuration':dur}
 a=np.asarray(data,dtype=np.float32);w=max(1,round(sr*.01));n=len(a)//w;rms=np.sqrt(np.mean(a[:n*w].reshape(n,w)**2,axis=1));quiet=max(float(rms.max())*.025,1e-6)
 lo=max(0,math.floor((L.end-.10)*sr/w));hi=min(n,math.ceil((R.start+.12)*sr/w));runs=[];i=lo
 while i<hi:
  if rms[i]>quiet:i+=1;continue
  start=i
  while i<n and rms[i]<=quiet:i+=1
  if i-start>=4 and (start*w/sr)>=L.end-.055:runs.append((start,i))
 if not runs:return None,None,{'ok':False,'reason':'no quiet guard cut boundary','lastWordDuration':dur}
 mid=(L.end+R.start)/2.;start,end=max(runs,key=lambda q:(q[1]-q[0])*.01-abs((q[0]+q[1])*w/(2*sr)-mid)*.35)
 cut=min(len(a),(start+end)*w//2);x=a[:cut].copy();fade=min(round(sr*.005),len(x));x[-fade:]*=np.linspace(1,0,fade,dtype=np.float32)
 # No guard audio can be present after the quiet midpoint; word timings stay unaltered.
 return x,ref_words,{'ok':True,'lastWordDuration':dur,'guardCut':cut/sr,'quietGapMs':(end-start)*w/sr*1000,'coverage':r['coverage']}
