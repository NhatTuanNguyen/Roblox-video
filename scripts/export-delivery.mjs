/** Browser-friendly vertical MP4. Encode the approved mix separately, then copy AAC into the video. */
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {parseArgs} from 'node:util';
const args=parseArgs({allowPositionals:true,options:{audio:{type:'string'},out:{type:'string'}}});
const input=path.resolve(args.positionals[0]??'');
if(!args.positionals[0]||!fs.existsSync(input))throw Error('Usage: npm run export:delivery -- master.mp4 [--audio mix.wav] [--out delivery.mp4]');
const mix=path.resolve(args.values.audio??path.join(path.dirname(input),'mix.wav'));
if(!fs.existsSync(mix))throw Error('Verified source mix.wav is required');
const out=path.resolve(args.values.out??input.replace(/\.mp4$/i,'-smooth.mp4'));
if(out===input)throw Error('Do not overwrite the master');
const pending=out.replace(/\.mp4$/i,'.pending.mp4'),audio=out.replace(/\.mp4$/i,'.m4a');
function run(cmd,argv){const r=spawnSync(cmd,argv,{stdio:'inherit'});if(r.status!==0||r.error)throw Error(`${cmd} failed: ${r.error?.message??r.status}`);}
function probe(f){const r=spawnSync('ffprobe',['-v','error','-show_entries','format=duration,size:stream=codec_name,profile,width,height,r_frame_rate,nb_frames,channels,sample_rate,duration','-of','json',f],{encoding:'utf8'});if(r.status!==0)throw Error('ffprobe failed');return JSON.parse(r.stdout)}
const duration=Number(probe(input).format.duration);
run('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',mix,'-t',String(duration),'-c:a','aac','-profile:a','aac_low','-b:a','192k','-ar','48000','-ac','2',audio]);
run('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',input,'-i',audio,'-t',String(duration),'-map','0:v:0','-map','1:a:0','-vf','scale=720:1280:flags=lanczos,format=yuv420p','-r','24','-c:v','libx264','-preset','veryfast','-profile:v','baseline','-level','3.1','-g','24','-keyint_min','24','-sc_threshold','0','-b:v','1000k','-maxrate','1300k','-bufsize','2000k','-threads','4','-c:a','copy','-movflags','+faststart',pending]);
const report=probe(pending),v=report.streams.find(s=>s.codec_name==='h264'),a=report.streams.find(s=>s.codec_name==='aac');
if(!v||!a||v.width!==720||v.height!==1280||v.r_frame_rate!=='24/1'||!String(v.profile).includes('Baseline')||a.profile!=='LC'||Math.abs(Number(report.format.duration)-duration)>.09)throw Error('Compatible MP4 validation failed: '+JSON.stringify(report));
run('ffmpeg',['-v','error','-i',pending,'-f','null','-']);
// Confirm every AAC packet's payload is preserved by the mux, not re-encoded or clipped.
function hashes(f){const r=spawnSync('ffprobe',['-v','error','-select_streams','a:0','-show_packets','-show_data_hash','sha256','-show_entries','packet=data_hash','-of','json',f],{encoding:'utf8',maxBuffer:16*1024*1024});if(r.status!==0)throw Error('AAC hash verification failed');return JSON.parse(r.stdout).packets.map(p=>p.data_hash);}
const src=hashes(audio),dst=hashes(pending);if(src.length!==dst.length||src.some((x,i)=>x!==dst[i]))throw Error('AAC packets changed during mux');
fs.renameSync(pending,out);fs.writeFileSync(out.replace(/\.mp4$/i,'.verified.json'),JSON.stringify({...report,aacPacketsCopied:dst.length},null,2));
console.log('Smooth delivery MP4 verified:',out,JSON.stringify({...report,aacPacketsCopied:dst.length}));
