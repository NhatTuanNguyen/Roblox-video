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
 return re.sub(r'\b\d{1,6}\b',lambda m:vietnamese_number(int(m.group())),text)
def normalized(text:str)->list[str]:
 text=spoken_form(text).lower().replace('đ','d');text=''.join(c for c in unicodedata.normalize('NFD',text) if unicodedata.category(c)!='Mn')
 return re.findall(r'[a-z0-9]+',text)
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
 last=mapping.get(len(expected)-1,-1);extra=heard[last+1:] if last>=0 else heard
 # Final token must be matched exactly if short; a near match on long accented syllables is allowed.
 final_ok=last>=0 and similar(expected[-1],heard[last]) and not extra
 longest_missing=0;run=0
 for i in range(len(expected)):
  run=0 if i in mapping else run+1;longest_missing=max(longest_missing,run)
 return {'ok':bool(coverage>=.78 and final_ok and not failed and longest_missing<4),'coverage':coverage,'failedEndings':failed,'extraTail':extra,'longestMissing':longest_missing,'mapping':mapping,'lastWordEnd':words[last].end if last>=0 else 0.0,'transcript':' '.join(heard)}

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
    ts=normalized(w.word)
    for i,t in enumerate(ts):
     words.append(Word(t,float(w.start)+(float(w.end)-float(w.start))*i/len(ts),float(w.start)+(float(w.end)-float(w.start))*(i+1)/len(ts)))
  return words
