"""Encode a new verified narration using an existing complete 3D frame sequence.
Only reuse when scene visuals are unchanged; source frames are never edited.
"""
import argparse,json,math,subprocess
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('old',type=Path);p.add_argument('new',type=Path);a=p.parse_args();old=a.old.resolve();out=a.new.resolve()
ep=json.loads((out/'episode.normalized.json').read_text());previous=json.loads((old/'episode.normalized.json').read_text());tl=json.loads((out/'timeline.json').read_text());oldtl=json.loads((old/'timeline.json').read_text());qa=json.loads((out/'speech-quality.json').read_text());fps=ep['fps']
assert all(x.get('verified') and x['coverage']>=.78 and x['rawTailEnergyRatio']<=.018 and (x.get('guard',{}).get('ok') or x.get('guard',{}).get('userApproved')) for x in qa),'New guarded audio QA failed'
assert ep['characters']==previous['characters'] and len(ep['scenes'])==len(previous['scenes']) and fps==previous['fps'],'Visual cast changed'
for s,t in zip(ep['scenes'],previous['scenes']):
 assert {k:v for k,v in s.items() if k not in ('narration','captions','voiceSeedOffsets')}=={k:v for k,v in t.items() if k not in ('narration','captions','voiceSeedOffsets')},'Visual scene changed'
oldn=sum(x['frames'] for x in oldtl);dirs=[d for d in (old/'frames').iterdir() if d.is_dir() and len(list(d.glob('*.jpg')))==oldn]
if len(dirs)!=1:raise ValueError('One complete frame sequence required')
source=dirs[0];target=out/'frames-reused';target.mkdir(exist_ok=True);oi=ni=0
for a,b in zip(oldtl,tl):
 assert a['sceneId']==b['sceneId'];
 for j in range(b['frames']):
  # Match the original deterministic animation's normalized progress to the new spoken scene length.
  src=source/f"{oi+round(j*(a['frames']-1)/max(1,b['frames']-1)):06}.jpg";dst=target/f'{ni:06}.jpg'
  if dst.exists() or dst.is_symlink():dst.unlink()
  dst.symlink_to(src.resolve());ni+=1
 oi+=a['frames']
for f in target.glob('*.jpg'):
 if int(f.stem)>=ni:f.unlink()
length=tl[-1]['end'];rate=max(850,min(3600,math.floor((17.4*1024*1024*8/length)/1000-200)));master=out/(ep['slug']+'.mp4');final=out/(ep['slug']+'-final.mp4')
subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-framerate',str(fps),'-i',str(target/'%06d.jpg'),'-i',str(out/'mix.wav'),'-vf','scale=1080:1920:flags=lanczos:in_range=full:out_range=tv,subtitles=captions.ass,format=yuv420p','-c:v','libx264','-preset','veryfast','-b:v',f'{rate}k','-maxrate',f'{math.ceil(rate*1.14)}k','-bufsize',f'{rate*2}k','-threads','4','-color_range','tv','-c:a','aac','-b:a','160k','-ar','48000','-ac','2','-t',str(length),'-movflags','+faststart',str(master)],cwd=out,check=True)
report=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration,size:stream=codec_name,width,height,r_frame_rate,nb_frames,channels,duration','-of','json',str(master)]));v=next(s for s in report['streams'] if s['codec_name']=='h264');assert int(v['nb_frames'])==ni and v['width']==1080 and v['height']==1920;subprocess.run(['ffmpeg','-v','error','-i',str(master),'-f','null','-'],check=True);(out/'verified.json').write_text(json.dumps(report,indent=2));subprocess.run(['node',str(Path(__file__).resolve().with_name('export-delivery.mjs')),str(master),'--audio',str(out/'mix.wav'),'--out',str(final)],check=True);print('Final',final,flush=True)
