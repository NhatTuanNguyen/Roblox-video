"""Audit head/tail transcript alignment in an authorized rendered mix before using it again.

Use the local reference music from the original project; never download a soundtrack.
The center residual is a diagnostic approximation, not stem separation or a listening claim.
"""
import argparse,hashlib,json,os,subprocess
from pathlib import Path
import numpy as np
from scipy import signal,ndimage
from speech_qa import SpeechRecognizer,assess,normalized
SR=48000

def decode(path,seconds=None,loop=False):
 args=['ffmpeg','-hide_banner','-loglevel','error']+(['-stream_loop','-1'] if loop else [])+['-i',str(path),'-vn','-ar',str(SR),'-ac','2']
 if seconds is not None:args+=['-t',f'{seconds:.9f}']
 args+=['-f','f32le','pipe:1'];r=subprocess.run(args,check=True,capture_output=True)
 return np.frombuffer(r.stdout,dtype='<f4').reshape(-1,2)

def diagnostic_residual(mix,music):
 if music is None:return mix.mean(axis=1).astype(np.float32),None
 if len(music)<len(mix):raise ValueError('Reference music shorter than the mix')
 music=music[:len(mix)];side=mix[:,0]-mix[:,1];ref=music[:,0]-music[:,1]
 # The narration is centered; estimate the ducked reference gain on stereo difference.
 if np.sqrt(np.mean(ref**2))<1e-5:raise ValueError('Reference music has insufficient stereo separation for a reliable audit')
 corr=float(np.corrcoef(side,ref)[0,1]);
 if not np.isfinite(corr) or corr<.55:raise ValueError(f'Reference music does not align with the mix (stereo correlation {corr:.2f}); verify the original music')
 w=1920;hop=480;num=signal.fftconvolve(side*ref,np.ones(w)/w,'same');den=signal.fftconvolve(ref*ref,np.ones(w)/w,'same');g=ndimage.median_filter(np.clip(num/np.maximum(den,1e-10),0,3)[::hop],size=5);g=np.interp(np.arange(len(mix)),np.arange(len(g))*hop,g)
 return (mix-music*g[:,None]).mean(axis=1).astype(np.float32),corr

def run():
 p=argparse.ArgumentParser();p.add_argument('source',type=Path);p.add_argument('episode',type=Path);p.add_argument('timeline',type=Path);p.add_argument('--assets',type=Path,required=True);p.add_argument('--out',type=Path,required=True);a=p.parse_args()
 ep=json.loads(a.episode.read_text());tl=json.loads(a.timeline.read_text());duration=tl[-1]['end'];source=decode(a.source,duration)
 if len(source)<round((duration-.05)*SR):raise ValueError('Source audio is shorter than the supplied timeline')
 track=None if ep['music']=='none' else a.assets/'music'/f"{ep['music']}.mp3"
 if track is not None and not track.is_file():raise ValueError('Import the original local music before auditing the reused mix')
 music=None if track is None else decode(track,len(source)/SR,loop=True)
 voice,corr=diagnostic_residual(source,music);asr=SpeechRecognizer(max(1,min(6,int(os.getenv('STORYFORGE_ASR_THREADS','2')))))
 results=[]
 if len(ep['scenes'])!=len(tl):raise ValueError('Scene count differs from timeline')
 for s,t in zip(ep['scenes'],tl):
  if s['id']!=t['sceneId']:raise ValueError('Timeline scene mismatch')
  part=voice[round(t['start']*SR):round(t['end']*SR)];words=asr.recognize(part,SR);r=assess(s['narration'],words)
  # This check concerns the scene boundaries. The approximate residual can
  # misrecognize an interior syllable; report that separately, never delete it.
  expected=normalized(s['narration']);last=len(expected)-1;mapping=r['mapping'];end_ok=last in mapping and (last<2 or any(i in mapping for i in (last-1,last-2))) and not r['extraTail']
  boundary_ok=bool(r['coverage']>=.78 and not r['failedStart'] and end_ok)
  row={k:r[k] for k in ('coverage','failedStart','extraHead','failedEndings','extraTail','transcript')};row.update(sceneId=s['id'],ok=boundary_ok,fullTranscriptMatched=r['ok']);results.append(row)
  print('Mix audit',s['id'],'PASS' if boundary_ok else 'REVIEW',r['extraHead'],r['extraTail'],'(interior ASR discrepancy)' if boundary_ok and not r['ok'] else '',flush=True)
 report={'sourceSha256':hashlib.sha256(a.source.read_bytes()).hexdigest(),'duration':duration,'stereoCorrelation':corr,'ok':all(r['ok'] for r in results),'scenes':results}
 a.out.parent.mkdir(parents=True,exist_ok=True);a.out.write_text(json.dumps(report,ensure_ascii=False,indent=2))
 if not report['ok']:raise SystemExit('Mixed-audio transcript boundary audit requires review. Inspect the report before rendering or reuse; never delete an intended word automatically.')
if __name__=='__main__':run()
