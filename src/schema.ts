import { z } from "zod";
export const Vec3=z.tuple([z.number().finite(),z.number().finite(),z.number().finite()]);
export const Color=z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const CharacterSchema=z.object({
  name:z.string().min(1).max(50),
  skin:Color.default("#e5b88d"), shirt:Color.default("#f2b549"),
  pants:Color.default("#344d77"), hair:Color.default("#2c2432"),
  style:z.enum(["hoodie","shirt","uniform","coat"]).default("shirt"),
  costume:z.enum(["shield-hero","thunder-hero","gauntlet-villain","raider","panther-hero","vision-hero","witch-hero"]).optional(),
  accessory:z.enum(["none","cap","scarf","glasses"]).default("none"),
  scale:z.number().min(.5).max(1.6).default(1)
}).strict();
const Transform=z.object({
  position:Vec3, yaw:z.number().finite().default(0), scale:z.number().min(.1).max(3).default(1)
}).strict();
export const Pose=z.enum(["idle","walk","run","point","gasp","wave","reach","hug","sneak","crouch","sit","charge","strike","block","leap","summon","snap","fall","stagger","land","kneel","guard","phone-ear","phone-read","backstep"]);
export const Expression=z.enum(["neutral","happy","worried","shocked","angry","sad","smirk"]);
const MotionBeat=z.object({
 at:z.number().min(0).max(1),position:Vec3,yaw:z.number().finite(),pose:Pose,
 expression:Expression.optional(),ease:z.enum(["linear","smooth","out"]).default("smooth"),target:z.string().optional()
}).strict();
const ActorSchema=z.object({
  id:z.string().regex(/^[a-zA-Z0-9_-]+$/), character:z.string(),
  from:Transform, to:Transform.optional(),
  pose:Pose.default("idle"), expression:Expression.default("neutral"),
  poseAfter:Pose.optional(), expressionAfter:Expression.optional(), changeAt:z.number().min(0).max(1).default(.5),
  visibleFrom:z.number().min(0).max(1).default(0), visibleUntil:z.number().min(0).max(1).default(1),
  motionFrom:z.number().min(0).max(1).default(0), motionUntil:z.number().min(0).max(1).default(1),
  dissolveFrom:z.number().min(0).max(1).optional(),
  beats:z.array(MotionBeat).min(2).max(30).optional(),
  stones:z.number().int().min(0).max(6).default(6),
  held:z.enum(["none","phone","note","flashlight","shield","axe","gauntlet"]).default("none")
}).strict();
const CameraKey=z.object({position:Vec3,lookAt:Vec3,fov:z.number().min(25).max(80).default(46)}).strict();
export const PropSchema=z.object({
  id:z.string().regex(/^[a-zA-Z0-9_-]+$/),
  kind:z.enum(["sign","counter","door","elevator","bed","closet","window","bench","desk","lamp","mirror","phone","cage","lever","crate","note","floor-display"]),
  position:Vec3, yaw:z.number().finite().default(0), scale:z.number().min(.1).max(4).default(1),
  color:Color.optional(),text:z.string().max(90).optional(),textAfter:z.string().max(90).optional(),
  action:z.enum(["none","open","opened","close","appear","pulse","switch"]).default("none"),
  changeAt:z.number().min(0).max(1).default(.5)
}).strict();
export const SceneSchema=z.object({
  id:z.string().regex(/^[a-zA-Z0-9_-]+$/),
  set:z.enum(["town","house","bedroom","hallway","classroom","factory","forest","studio","station","train","battlefield","citadel","elevator-lobby"]),
  lighting:z.enum(["day","sunset","night","suspense"]).default("day"),
  narration:z.string().min(1).max(400),
  voiceSeedOffsets:z.array(z.number().int().min(0).max(10000)).max(30).optional(),
  captions:z.array(z.string().min(1).max(80)).min(1).max(20).optional(),
  camera:z.object({from:CameraKey,to:CameraKey.optional(),motionFrom:z.number().min(0).max(1).default(0),motionUntil:z.number().min(0).max(1).default(1)}).strict().refine(c=>c.motionFrom<c.motionUntil,"Invalid camera motion interval"),
  actors:z.array(ActorSchema).max(16),
  props:z.array(PropSchema).max(40).default([]),
  look:z.enum(["classic","cinematic","horror"]).default("classic"),
  screen:z.object({kind:z.enum(["phone","cctv"]),label:z.string().min(1).max(40),text:z.string().max(100).default(""),at:z.number().min(0).max(1).default(0),until:z.number().min(0).max(1).default(1),labelAfter:z.string().min(1).max(40).optional(),changeAt:z.number().min(0).max(1).default(.5),glitchAt:z.number().min(0).max(1).optional()}).strict().optional(),
  rig:z.enum(["classic","articulated"]).default("classic"),
  fx:z.array(z.object({
    kind:z.enum(["lightning","shockwave","sparks","portal","dust","energy"]),
    position:Vec3, at:z.number().min(0).max(1), duration:z.number().gt(0).max(1).default(.3),
    color:Color.default("#6cdcff"), scale:z.number().gt(0).max(16).default(1)
  }).strict()).max(16).default([]),
  effect:z.enum(["none","blackout","flash"]).default("none"),
  effectAt:z.number().min(0).max(1).default(.5),
  sfx:z.array(z.object({kind:z.enum(["knock","beep","door","impact","whoosh","footstep","chime"]),at:z.number().min(0).max(1)}).strict()).max(12).default([])
}).strict();
export const EpisodeSchema=z.object({
  title:z.string().min(1).max(100),
  slug:z.string().regex(/^[a-z0-9][a-z0-9-]{0,60}$/),
  language:z.literal("vi").default("vi"),
  music:z.enum(["vui","dien-anh","ky-bi","vui-2","dien-anh-2","ky-bi-2","none"]).default("ky-bi"),
  targetSeconds:z.number().min(10).max(180).default(45),
  fps:z.union([z.literal(24),z.literal(30)]).default(30),
  characters:z.record(z.string().regex(/^[a-zA-Z0-9_-]+$/),CharacterSchema),
  scenes:z.array(SceneSchema).min(2).max(50)
}).strict().superRefine((ep,ctx)=>{
  const sceneIds=new Set<string>();
  for(const [i,s] of ep.scenes.entries()){
    if(sceneIds.has(s.id))ctx.addIssue({code:"custom",path:["scenes",i,"id"],message:"Duplicate scene id"});
    sceneIds.add(s.id);
    if(s.screen&&s.screen.at>=s.screen.until)ctx.addIssue({code:"custom",path:["scenes",i,"screen"],message:"Invalid screen interval"});
    const ids=new Set<string>();
    for(const [j,a] of s.actors.entries()){
      if(ids.has(a.id))ctx.addIssue({code:"custom",path:["scenes",i,"actors",j,"id"],message:"Duplicate actor id"});
      ids.add(a.id);
      if(!Object.hasOwn(ep.characters,a.character))ctx.addIssue({code:"custom",path:["scenes",i,"actors",j,"character"],message:"Unknown character"});
      if(a.beats){
        const b=a.beats;
        if(s.rig!=="articulated"||b[0].at!==0||b.at(-1)!.at!==1||b.some((k,j)=>j>0&&k.at<=b[j-1].at))ctx.addIssue({code:"custom",path:["scenes",i,"actors",j,"beats"],message:"Articulated beats must increase strictly from 0 to 1"});
        for(const k of b)if(k.target&&(k.target===a.id||!s.actors.some(x=>x.id===k.target)))ctx.addIssue({code:"custom",path:["scenes",i,"actors",j,"beats"],message:"Unknown or self contact target"});
      }
      if(a.visibleFrom>a.visibleUntil||a.motionFrom>=a.motionUntil||(a.dissolveFrom!==undefined&&(a.dissolveFrom<a.visibleFrom||a.dissolveFrom>=a.visibleUntil)))ctx.addIssue({code:"custom",path:["scenes",i,"actors",j],message:"Invalid timing interval"});
    }
    for(const [j,p] of s.props.entries()){
      if(ids.has(p.id))ctx.addIssue({code:"custom",path:["scenes",i,"props",j,"id"],message:"Duplicate scene entity id"});
      ids.add(p.id);
      if(["sign","counter","note","floor-display"].includes(p.kind)&&!p.text)ctx.addIssue({code:"custom",path:["scenes",i,"props",j,"text"],message:"Text required"});
    }
  }
});
export type Episode=z.infer<typeof EpisodeSchema>;
export type SceneSpec=z.infer<typeof SceneSchema>;
export type ActorSpec=z.infer<typeof ActorSchema>;
export type PropSpec=z.infer<typeof PropSchema>;
export type CharacterSpec=z.infer<typeof CharacterSchema>;
export type PoseName=z.infer<typeof Pose>;
export type Expr=z.infer<typeof Expression>;
export type Vec=z.infer<typeof Vec3>;
export type TimelineScene={sceneId:string,start:number,end:number,frames:number,voiceStart:number,voiceEnd:number};
export function parseEpisode(data:unknown):Episode {return EpisodeSchema.parse(data);}
export function splitCaption(text:string):string[]{
 const words=text.trim().split(/\s+/);const chunks:string[]=[];
 let line:string[]=[];
 for(const w of words){
  line.push(w);if(line.length>=5||(/[.!?,;…]$/.test(w)&&line.length>=3)){chunks.push(line.join(" "));line=[];}
 }
 if(line.length){if(line.length<2&&chunks.length&&chunks.at(-1)!.split(" ").length<6)chunks[chunks.length-1]+=" "+line.join(" ");else chunks.push(line.join(" "));}
 return chunks;
}
