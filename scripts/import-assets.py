"""Import the provided Boxy audio bundle, without executing any scripts in the ZIP."""
from pathlib import Path
import argparse,zipfile,shutil,json,re,os
parser=argparse.ArgumentParser()
parser.add_argument('source',type=Path,help='giong-va-nhac.zip or extracted giong-va-nhac directory')
parser.add_argument('--dest',type=Path,default=Path('assets/private'))
args=parser.parse_args()
src=args.source.resolve();dest=args.dest.resolve()
mapping={
 'giong-doc/boxy/meta.json':'boxy/meta.json',
 'giong-doc/boxy/voice.npz':'boxy/voice.npz',
 'giong-doc/nghe-thu.mp3':'boxy/sample.mp3',
 **{f'nhac-nen/{k}.mp3':f'music/{k}.mp3' for k in ['vui','dien-anh','ky-bi']},
 **{f'nhac-nen/ban-khac/{k}-2.mp3':f'music/{k}-2.mp3' for k in ['vui','dien-anh','ky-bi']}
}
if src.is_file():
 with zipfile.ZipFile(src) as z:
  names={i.filename:i for i in z.infolist()}
  prefix='giong-va-nhac/' if 'giong-va-nhac/giong-doc/boxy/meta.json' in names else ''
  for old,new in mapping.items():
   info=names.get(prefix+old)
   if not info:
    if old=='giong-doc/nghe-thu.mp3' or 'ban-khac/' in old:continue
    raise SystemExit('Missing asset: '+old)
   if info.file_size>20_000_000 or ((info.external_attr >> 16)&0o170000)==0o120000:raise SystemExit('Unsafe asset '+old)
   out=dest/new;out.parent.mkdir(parents=True,exist_ok=True);out.write_bytes(z.read(info))
else:
 for old,new in mapping.items():
  f=src/old
  if not f.is_file():
   if old=='giong-doc/nghe-thu.mp3' or 'ban-khac/' in old:continue
   raise SystemExit('Missing asset: '+old)
  out=dest/new;out.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(f,out)
meta=json.loads((dest/'boxy/meta.json').read_text(encoding='utf-8'))
if meta.get('language')!='vi':raise SystemExit('Boxy preset must be Vietnamese')
print('Imported voice preset and local music into',dest)
print('Files remain local; do not commit or publish the original bundle.')
