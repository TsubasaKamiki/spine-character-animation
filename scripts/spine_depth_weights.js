#!/usr/bin/env node
// 作者：miko.wu
'use strict';
// Whole-character depth -> baseline-preserving pseudo-3D carrier weights.
// Does not infer depth, generate animation, convert topology, or rebind deform.
const fs=require('fs'),path=require('path');
const C=require('./spine_core'),V=require('./spine_compat'),R=require('./spine_render');
const clone=x=>JSON.parse(JSON.stringify(x));
function fail(message){throw new Error('Depth rig: '+message);}
function object(x,label){if(!x||typeof x!=='object'||Array.isArray(x))fail(label+' must be an object');}
function number(x,label,min=0,max=1){if(typeof x!=='number'||!Number.isFinite(x)||x<min||x>max)fail(label+' must be finite in ['+min+','+max+']');return x;}
function name(x,label){if(typeof x!=='string'||!x.trim())fail(label+' must be a nonempty string');return x;}
function validateDepth(depth){
 object(depth,'depth');const {width:w,height:h,values}=depth;
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>16777216)fail('invalid depth dimensions');
 if(!values||values.length!==w*h)fail('depth values length must match dimensions');
 for(const x of values)number(x,'depth value');
 if(depth.alpha){if(depth.alpha.length!==w*h)fail('depth alpha length mismatch');for(const a of depth.alpha)number(a,'depth alpha');}
 return depth;
}
function loadDepthPNG(file){
 const image=R.decodePNG(fs.readFileSync(file)),values=[],alpha=[];
 for(let i=0;i<image.data.length;i+=4){
  const [r,g,b,a]=image.data.slice(i,i+4);
  if(a&&Math.max(r,g,b)-Math.min(r,g,b)>1)fail('depth PNG must be grayscale, not artwork luminance');
  values.push(r/255);alpha.push(a/255);
 }
 return validateDepth({width:image.w,height:image.h,values,alpha});
}
function sampleDepth(depth,x,y,radius=2){
 const w=depth.width,h=depth.height,alpha=depth.alpha;
 if(!Number.isFinite(x)||!Number.isFinite(y))fail('nonfinite mapped point');
 const x0=Math.floor(x),y0=Math.floor(y),fx=x-x0,fy=y-y0;
 let sum=0,value=0;
 for(const [dx,dy,weight] of [[0,0,(1-fx)*(1-fy)],[1,0,fx*(1-fy)],[0,1,(1-fx)*fy],[1,1,fx*fy]]){
  const px=x0+dx,py=y0+dy;if(px<0||py<0||px>=w||py>=h||weight<=0)continue;
  const i=py*w+px,a=alpha?alpha[i]:1;sum+=weight*a;value+=depth.values[i]*weight*a;
 }
 if(sum>0)return value/sum;
 let best=Infinity,total=0,count=0;
 for(let py=Math.max(0,Math.ceil(y-radius));py<=Math.min(h-1,Math.floor(y+radius));py++)for(let px=Math.max(0,Math.ceil(x-radius));px<=Math.min(w-1,Math.floor(x+radius));px++){
  const i=py*w+px;if(alpha&&alpha[i]<=0)continue;const distance=Math.hypot(px-x,py-y);
  if(distance>radius)continue;
  if(distance<best-1e-9){best=distance;total=depth.values[i];count=1;}else if(Math.abs(distance-best)<1e-9){total+=depth.values[i];count++;}
 }
 if(count)return total/count;
 fail('no depth support at mapped point '+x.toFixed(3)+','+y.toFixed(3));
}
function entriesOf(att,slotBone,bones){
 const vertices=att.vertices,uvs=att.uvs;
 if(!Array.isArray(vertices)||!Array.isArray(uvs)||uvs.length%2||!uvs.length)fail('invalid mesh vertices/UVs');
 if(vertices.some(x=>!Number.isFinite(x)))fail('nonfinite mesh vertex');
 if(vertices.length===uvs.length){const result=[];for(let i=0;i<vertices.length;i+=2)result.push([{index:slotBone,x:vertices[i],y:vertices[i+1],weight:1}]);return result;}
 const result=[];let i=0;
 while(i<vertices.length){const count=vertices[i++];if(!Number.isInteger(count)||count<1||i+4*count>vertices.length)fail('invalid weighted vertex encoding');
  const row=[];let total=0;const seen=new Set();
  for(let k=0;k<count;k++){const index=vertices[i++],x=vertices[i++],y=vertices[i++],weight=vertices[i++];
   if(!Number.isInteger(index)||index<0||index>=bones.length||seen.has(index))fail('invalid or duplicate source bone index');
   seen.add(index);number(weight,'original weight');total+=weight;row.push({index,x,y,weight});
  }
  if(Math.abs(total-1)>1e-5)fail('original weights must sum to one');
  for(const e of row)e.weight/=total;result.push(row);
 }
 if(result.length*2!==uvs.length)fail('weighted vertex count differs from UVs');
 return result;
}
function generate(input,recipe,opt={}){
 object(input,'input');object(recipe,'recipe');object(opt,'options');
 const format=V.validateVersion(input);if(format.errors.length)fail(format.errors.join('; '));
 const depth=validateDepth(opt.depth),j=clone(input),version=j.skeleton.spine;
 const compatibleMap=(map,label)=>{validateDepth(map);if(map.width!==depth.width||map.height!==depth.height)fail(label+' must share the whole-character depth canvas');return map;};
 const motionMask=opt.motionMask?compatibleMap(opt.motionMask,'motionMask'):null,depthMaps={};
 if(opt.depthMaps){object(opt.depthMaps,'depthMaps');for(const [key,map]of Object.entries(opt.depthMaps))depthMaps[key]=compatibleMap(map,'depthMaps.'+key);}
 const near=number(recipe.ctrlWeight===undefined?.10:recipe.ctrlWeight,'ctrlWeight',0,.5);
 const far=number(recipe.followWeight===undefined?.03:recipe.followWeight,'followWeight',0,.5);
 if(near===0||far===0)fail('both depth channels must have positive weight');
 object(recipe.map,'map');const m=recipe.map.worldToDepth;
 if(!Array.isArray(m)||m.length!==6||m.some(x=>typeof x!=='number'||!Number.isFinite(x))||Math.abs(m[0]*m[3]-m[1]*m[2])<1e-12)fail('worldToDepth must be an invertible Canvas affine [a,b,c,d,e,f]');
 const radius=recipe.map.alphaSearchRadius===undefined?2:recipe.map.alphaSearchRadius;
 if(!Number.isInteger(radius)||radius<0||radius>32)fail('alphaSearchRadius must be an integer 0..32');
 if(!Array.isArray(recipe.groups)||!recipe.groups.length)fail('groups must not be empty');
 const skeleton=R.buildSkeleton(j);
 if(skeleton.warnings.length)fail('setup solver cannot accurately evaluate: '+skeleton.warnings.join('; '));
 R.pose(skeleton,null,0,true);
 const byName=new Map(j.bones.map((b,i)=>[b.name,i])),skins=C.skinsOf(j),slots=new Map((j.slots||[]).map(s=>[s.name,s]));
 const allAttachments=skins.flatMap(s=>Object.entries(s.attachments).flatMap(([slot,atts])=>Object.entries(atts).map(([attachment,att])=>({skin:s.name,slot,attachment,att}))));
 if(allAttachments.some(x=>x.att.type==='linkedmesh'))fail('linkedmesh dependencies require explicit rebind; not supported by this helper');
 const oldConstraints=['ik','transform','path','physics','slider'].flatMap(t=>C.constraintsOf(j,t));
 if(!Array.isArray(j.constraints)){
  const orders=oldConstraints.map(c=>c.order===undefined?0:c.order).sort((a,b)=>a-b);
  if(orders.some((value,index)=>!Number.isInteger(value)||value!==index))fail('original constraint order must be unique and contiguous 0..N-1; repair the base rig first');
 }
 const constraintNames=new Set(oldConstraints.map(c=>c.name)),newConstraints=[],selected=new Set(),groupNames=new Set(),signals=new Set(),reports=[];
 let order=oldConstraints.length;
 const addBone=(bone)=>{if(byName.has(bone.name))fail('new bone name collision '+bone.name);byName.set(bone.name,j.bones.length);j.bones.push(bone);return j.bones.length-1;};
 const ensureSignal=(signal,parent,isAnchor)=>{
  if(!byName.has(signal))return addBone({name:signal,parent});
  const b=j.bones[byName.get(signal)];if(b.parent!==parent||['x','y','rotation','shearX','shearY'].some(k=>(b[k]||0)!==0)||['scaleX','scaleY'].some(k=>(b[k]===undefined?1:b[k])!==1)||!['normal',undefined].includes(b.inherit||b.transform))fail('signal must have zero setup transform and the specified parent: '+signal);
  if(oldConstraints.some(c=>(c.bones||[]).includes(signal)||c.target===signal||c.source===signal))fail('signal is used by an existing constraint: '+signal);
  for(const a of Object.values(j.animations||{})){const tls=(a.bones||{})[signal];if(tls&&(isAnchor||Object.keys(tls).some(k=>!['translate','translatex','translatey'].includes(k))))fail('anchor must be static and ctrl may only translate: '+signal);}
  return byName.get(signal);
 };
 for(const group of recipe.groups){
  object(group,'group');name(group.name,'group.name');if(groupNames.has(group.name))fail('duplicate group name');groupNames.add(group.name);
  name(group.parent,'group.parent');if(!byName.has(group.parent)||byName.get(group.parent)>=input.bones.length)fail('group parent must be an original bone');
  const ctrl=name(group.ctrl||group.name+'_depth_ctrl','ctrl'),anchor=name(group.anchor||group.name+'_depth_anchor','anchor');if(ctrl===anchor||signals.has(ctrl)||signals.has(anchor))fail('ctrl and anchor must be distinct across groups');signals.add(ctrl);signals.add(anchor);
  ensureSignal(ctrl,group.parent,false);ensureSignal(anchor,group.parent,true);
  if(!Array.isArray(group.attachments)||!group.attachments.length)fail('group attachments must not be empty');
  const carriers=new Map(),attachmentReports=[];
  const getCarrier=(index)=>{
   if(carriers.has(index))return carriers.get(index);
   const source=input.bones[index].name;if(input.bones[index].skin)fail('skin-required source carriers require explicit skin rebind');
   if(source===ctrl||source===anchor)fail('selected mesh contains old pseudo-3D signal weights; restore its base rig first');
   const carrier={source,ctrl:group.name+'_depth_c_'+index,follow:group.name+'_depth_f_'+index};
   carrier.ctrlIndex=addBone({name:carrier.ctrl,parent:source});carrier.followIndex=addBone({name:carrier.follow,parent:source});carriers.set(index,carrier);return carrier;
  };
  for(const target of group.attachments){
   object(target,'attachment selector');for(const k of ['skin','slot','attachment'])name(target[k],'selector.'+k);
   const key=JSON.stringify([target.skin,target.slot,target.attachment]);if(selected.has(key))fail('attachment selected more than once');selected.add(key);
   const entry=allAttachments.find(e=>e.skin===target.skin&&e.slot===target.slot&&e.attachment===target.attachment);
   if(!entry||!slots.has(target.slot))fail('selected attachment does not exist: '+key);
   const att=entry.att;if(att.type!=='mesh'||att.sequence)fail('only ordinary mesh attachments are supported: '+key);
   for(const a of Object.values(j.animations||{}))if((a.deform||{})[target.skin]?.[target.slot]?.[target.attachment]!==undefined||(a.attachments||{})[target.skin]?.[target.slot]?.[target.attachment]?.deform!==undefined)fail('selected attachment has deform; explicit deform rebind required: '+key);
   const slotIndex=byName.get(slots.get(target.slot).bone);if(slotIndex===undefined||slotIndex>=input.bones.length)fail('selected slot has no original bone');
   if(target.rigid!==undefined&&typeof target.rigid!=='boolean')fail('rigid must be boolean');
   const rows=entriesOf(att,slotIndex,input.bones),attachmentDepth=target.depthKey===undefined?depth:depthMaps[name(target.depthKey,'depthKey')];
   if(!attachmentDepth)fail('unknown auxiliary depthKey');
   const points=rows.map(row=>{
    let wx=0,wy=0;for(const e of row){const b=skeleton.bones[e.index];wx+=(b.a*e.x+b.b*e.y+b.worldX)*e.weight;wy+=(b.c*e.x+b.d*e.y+b.worldY)*e.weight;}
    return [m[0]*wx+m[2]*wy+m[4],m[1]*wx+m[3]*wy+m[5]];
   });
   const depths=points.map(([x,y])=>sampleDepth(attachmentDepth,x,y,radius)),motion=points.map(([x,y])=>motionMask?sampleDepth(motionMask,x,y,radius):1);
   if(target.rigid){const sources=new Set(rows.flatMap(row=>row.map(e=>e.index)));if(sources.size!==1||rows.some(row=>row.length!==1))fail('rigid mesh must have one common source bone');const d=target.rigidDepth===undefined?depths.reduce((s,x)=>s+x,0)/depths.length:number(target.rigidDepth,'rigidDepth');depths.fill(d);motion.fill(Math.min(...motion));}
   else if(target.rigidDepth!==undefined)fail('rigidDepth requires rigid=true');
   const vertices=[];let afterMaxInfluences=0,maxWeightSumError=0;
   for(let p=0;p<rows.length;p++){
    const c=near*depths[p]*motion[p],f=far*(1-depths[p])*motion[p],base=1-c-f,output=[];
    for(const e of rows[p]){const carrier=getCarrier(e.index);for(const [index,fraction] of [[e.index,base],[carrier.ctrlIndex,c],[carrier.followIndex,f]])if(e.weight*fraction>0)output.push({index,x:e.x,y:e.y,weight:e.weight*fraction});}
    afterMaxInfluences=Math.max(afterMaxInfluences,output.length);maxWeightSumError=Math.max(maxWeightSumError,Math.abs(output.reduce((s,e)=>s+e.weight,0)-1));
    output.sort((a,b)=>a.index-b.index);vertices.push(output.length);for(const e of output)vertices.push(e.index,e.x,e.y,e.weight);
   }
   att.vertices=vertices;attachmentReports.push({skin:target.skin,slot:target.slot,attachment:target.attachment,vertices:rows.length,beforeMaxInfluences:Math.max(...rows.map(row=>row.length)),afterMaxInfluences,maxWeightSumError,rigid:!!target.rigid,depthKey:target.depthKey||null,depthMin:Math.min(...depths),depthMax:Math.max(...depths),motionMin:Math.min(...motion),motionMax:Math.max(...motion)});
  }
  if(attachmentReports.every(a=>a.motionMax===0))fail('group has no movable depth contribution');
  const ctrlBones=[...carriers.values()].map(c=>c.ctrl),followBones=[...carriers.values()].map(c=>c.follow);
  for(const [suffix,bones,target,mix] of [['c_ctrl',ctrlBones,ctrl,1],['c_anchor',ctrlBones,anchor,-1],['f_ctrl',followBones,ctrl,-1],['f_anchor',followBones,anchor,1]]){
   const constraintName=group.name+'_depth_'+suffix;if(constraintNames.has(constraintName))fail('constraint name collision '+constraintName);constraintNames.add(constraintName);
   newConstraints.push({name:constraintName,order:order++,bones,target,local:false,relative:true,rotateMix:0,translateMix:mix,scaleMix:0,shearMix:0,x:0,y:0});
  }
  reports.push({name:group.name,parent:group.parent,ctrl,anchor,carrierCount:carriers.size*2,carriers:[...carriers.values()].map(({source,ctrl,follow})=>({source,ctrl,follow})),attachments:attachmentReports});
 }
 const shim={skeleton:{spine:'3.8.99'},bones:j.bones.map(b=>({name:b.name,...(b.parent?{parent:b.parent}:{})})),slots:[],skins:[{name:'default',attachments:{}}],transform:newConstraints,animations:{}};
 const converted=V.convertVersion(shim,version);
 if(C.versionOf(j).minor===3&&C.versionOf(j).major===4)j.constraints=[...(j.constraints||[]),...converted.constraints];else j.transform=[...(j.transform||[]),...converted.transform];
 const output=opt.spineVersion?V.convertVersion(j,opt.spineVersion):j;
 const valid=V.validateVersion(output);if(valid.errors.length)fail(valid.errors.join('; '));
 return {json:output,report:{spineVersion:output.skeleton.spine,depthWidth:depth.width,depthHeight:depth.height,ctrlWeight:near,followWeight:far,depthConvention:'white-near black-far',mapping:'Canvas affine',baselinePreservingCarriers:true,depthInferred:false,animationGenerated:false,officialRuntimeValidated:false,groups:reports}};
}
const help='Usage: node spine_depth_weights.js IN.json RECIPE.json OUT.json [--spine-version V]\nRECIPE.map.png: whole-character grayscale depth PNG; paths relative to recipe.\nWeights: ctrl=0.10*D, follow=0.03*(1-D), remaining source weights scaled proportionally.\nNo depth inference, animation generation, linkedmesh or deform rebind.\n';
function main(){
 const args=process.argv.slice(2);if(args[0]==='--help'){process.stdout.write(help);return;}
 if(args.length<3)fail(help);const [input,recipeFile,output]=args;let spineVersion;
 for(let i=3;i<args.length;i++){if(args[i]!=='--spine-version'||!args[i+1]||args[i+1].startsWith('--'))fail('invalid command option');spineVersion=args[++i];}
 if([input,recipeFile].some(file=>path.resolve(file)===path.resolve(output)))fail('output must differ from input and recipe');
 const recipe=JSON.parse(fs.readFileSync(recipeFile,'utf8').replace(/^\uFEFF/,''));name(recipe.map?.png,'map.png');
 const readMap=file=>{name(file,'depth map path');const full=path.resolve(path.dirname(recipeFile),file);if(path.resolve(output)===full)fail('output must differ from depth/mask input');return loadDepthPNG(full);};
 const depth=readMap(recipe.map.png),motionMask=recipe.map.motionMaskPNG?readMap(recipe.map.motionMaskPNG):undefined,depthMaps={};
 for(const [key,file]of Object.entries(recipe.map.depthPNGs||{}))depthMaps[key]=readMap(file);
 const result=generate(JSON.parse(fs.readFileSync(input,'utf8').replace(/^\uFEFF/,'')),recipe,{depth,motionMask,depthMaps,spineVersion});
 fs.mkdirSync(path.dirname(path.resolve(output)),{recursive:true});fs.writeFileSync(output,JSON.stringify(result.json,null,2));process.stdout.write(JSON.stringify(result.report,null,2)+'\n');
}
if(require.main===module)try{main();}catch(e){process.stderr.write(e.message+'\n');process.exitCode=2;}
module.exports={generate,loadDepthPNG,sampleDepth};
