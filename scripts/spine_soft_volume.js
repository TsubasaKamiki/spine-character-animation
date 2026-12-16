#!/usr/bin/env node
// 作者：miko.wu
'use strict';
// Add cyclic soft-volume curves to an existing rig. This does not create weights.
const fs=require('fs'),path=require('path'),V=require('./spine_compat'),C=require('./spine_core');
const read=file=>JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
function positive(value,name,integer=false){if(!Number.isFinite(value)||value<=0||integer&&!Number.isInteger(value))throw Error(name+' must be a positive '+(integer?'integer':'number'));return value;}
function finite(value,name){if(!Number.isFinite(value))throw Error(name+' must be finite');return value;}
function controller(raw,cycle){
 if(!raw||typeof raw.bone!=='string'||!raw.bone)throw Error('each controller needs a bone name');
 const o={bone:raw.bone,peak:raw.peak??0,translateX:raw.translateX??0,translateY:raw.translateY??0,rotate:raw.rotate??0,squeeze:raw.squeeze??.025,shapeLag:raw.shapeLag??cycle/16,rebound:raw.rebound??.15};
 for(const[k,v]of Object.entries(o))if(k!=='bone')finite(v,raw.bone+'.'+k);
 if(o.squeeze<0||o.squeeze*(1+Math.abs(o.rebound))>=1)throw Error(raw.bone+': squeeze/rebound would produce nonpositive scale');return o;
}
function sample(o,f,cycle){
 const omega=2*Math.PI/cycle,t=omega*(f-o.peak),s=omega*(f-o.peak-o.shapeLag),x=1+o.squeeze*(Math.cos(s)+o.rebound*Math.cos(2*s)),dx=-o.squeeze*omega*(Math.sin(s)+2*o.rebound*Math.sin(2*s));
 return{translate:{v:[o.translateX*.5*Math.sin(t),o.translateY*.5*Math.cos(t)],d:[o.translateX*.5*omega*Math.cos(t),-o.translateY*.5*omega*Math.sin(t)]},rotate:{v:[o.rotate*.5*Math.sin(s)],d:[o.rotate*.5*omega*Math.cos(s)]},scale:{v:[x,1/x],d:[dx,-dx/(x*x)]}};
}
function timeline(o,type,fields,frames,fps,cycle,step,profile){
 const rows=[];for(let i=0;i<=Math.ceil(frames/step);i++){const f=Math.min(frames,i*step);if(rows.length&&f===rows[rows.length-1].f)continue;rows.push({f,...sample(o,f===frames?0:f,cycle)[type]});}
 return rows.map((r,i)=>{const key={};if(r.f||profile.key==='3.7')key.time=r.f/fps;fields.forEach((field,c)=>key[field]=r.v[c]);const next=rows[i+1];
  if(next&&profile.is4){const df=next.f-r.f;key.curve=[];fields.forEach((_,c)=>key.curve.push((r.f+df/3)/fps,r.v[c]+r.d[c]*df/3,(next.f-df/3)/fps,next.v[c]-next.d[c]*df/3));}return key;
 });
}
function generate(input,recipe,options={}){
 if(!recipe||typeof recipe!=='object'||Array.isArray(recipe))throw Error('recipe must be an object');
 const inputProfile=V.profileOf(input),j=V.convertVersion(input,options.spineVersion??inputProfile.raw),profile=V.profileOf(j),animName=recipe.animation??'idle';
 if(typeof animName!=='string'||!animName)throw Error('animation must be a nonempty name');
 const fps=positive(recipe.fps??j.skeleton.fps??30,'fps'),existing=j.animations?.[animName],existingDuration=C.animDuration(existing||{}),frames=positive(recipe.frames??(existingDuration>0?Math.round(existingDuration*fps):160),'frames',true),cycle=positive(recipe.cycle??80,'cycle');
 if(Math.abs(frames/cycle-Math.round(frames/cycle))>1e-8)throw Error('cycle must divide frames for a closed loop');
 if(existingDuration>frames/fps+1e-4)throw Error('existing animation exceeds requested duration; choose its full frame range');
 if(!Array.isArray(recipe.controllers)||!recipe.controllers.length)throw Error('controllers must be a nonempty array');
 const controls=recipe.controllers.map(o=>controller(o,cycle)),names=new Set(),bones=new Map((j.bones||[]).map(b=>[b.name,b]));
 for(const o of controls){if(names.has(o.bone))throw Error('duplicate controller '+o.bone);names.add(o.bone);const b=bones.get(o.bone);if(!b)throw Error('bone not found: '+o.bone);if(!b.parent)throw Error('root bones must not be animated: '+o.bone);}
 const requestedStep=positive(recipe.keyStep??Math.min(5,cycle/16),'keyStep');if(requestedStep>cycle/8)throw Error('keyStep must be at most cycle/8 to resolve the soft waveform');
 // 3.x has one normalized curve per joint XY timeline. Independently curved
 // sine/cosine and reciprocal scale channels cannot be represented exactly.
 // Explicit dense sampling preserves the intended trajectory with small error.
 const step=profile.is4?requestedStep:Math.min(requestedStep,.5,cycle/160),warnings=[];
 if(!profile.is4)warnings.push(`Spine ${profile.key}: ${step}-frame linear samples approximate independent XY/reciprocal-scale curves; this is not exact Bezier conversion.`);
 const anim=(j.animations=j.animations||{})[animName]||((j.animations)[animName]={});anim.bones=anim.bones||{};
 for(const o of controls){const tls=anim.bones[o.bone]||(anim.bones[o.bone]={});for(const t of ['translatex','translatey','scalex','scaley'])delete tls[t];tls.translate=timeline(o,'translate',['x','y'],frames,fps,cycle,step,profile);tls.rotate=timeline(o,'rotate',[profile.is4?'value':'angle'],frames,fps,cycle,step,profile);tls.scale=timeline(o,'scale',['x','y'],frames,fps,cycle,step,profile);}
 j.skeleton.fps=fps;
 const validated=V.convertVersion(j,profile.raw),format=V.validateVersion(validated);if(format.errors.length)throw Error(format.errors.join('\n'));
 warnings.push('Curves are local to the existing controller axes and preserve its setup pivot. Check complete painted silhouette weights and actual world-space phase separately.');
 return{json:validated,report:{spineVersion:profile.raw,animation:animName,fps,frames,cycle,keyStep:step,interpolation:profile.is4?'absolute cubic Hermite Bezier':'dense linear approximation',controllers:controls,weightsGenerated:false,officialRuntimeValidated:false,warnings}};
}
function main(args){
 if(args.length<3||args.includes('--help')){console.log('Usage: node spine_soft_volume.js IN.json RECIPE.json OUT.json [--spine-version 3.7|3.8|4.0|4.1|4.2|4.3|latest]\nRecipe: {"animation":"idle","fps":30,"frames":160,"cycle":80,"controllers":[{"bone":"gel_left","peak":0,"translateY":4,"squeeze":0.02,"shapeLag":5,"rebound":0.15}]}\nTranslate/rotate values are peak-to-peak local units; squeeze is scale amplitude. This adds curves to an existing weighted rig; it does not bind meshes or certify editor/runtime import.');if(!args.includes('--help'))process.exitCode=2;return;}
 const[inputFile,recipeFile,outputFile]=args,options={};for(let i=3;i<args.length;i++){if(args[i]==='--spine-version'){options.spineVersion=args[++i];if(!options.spineVersion)throw Error('--spine-version needs a version');}else throw Error('unknown option '+args[i]);}
 const result=generate(read(inputFile),read(recipeFile),options),out=path.resolve(outputFile);fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(result.json,null,1),'utf8');console.log(JSON.stringify({output:out,...result.report},null,2));
}
if(require.main===module)try{main(process.argv.slice(2));}catch(e){console.error(e.message);process.exitCode=1;}
module.exports={generate,sample,timeline};
