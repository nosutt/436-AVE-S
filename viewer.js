import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {LineSegments2} from 'three/addons/lines/LineSegments2.js';
import {LineSegmentsGeometry} from 'three/addons/lines/LineSegmentsGeometry.js';
import {Reflector} from 'three/addons/objects/Reflector.js';
import {LineMaterial} from 'three/addons/lines/LineMaterial.js';

const $=i=>document.getElementById(i), B=(x,y,z)=>new THREE.Vector3(x,z,-y);   // Blender (x east, y north, z up) to three.js
const small=Math.min(innerWidth,innerHeight)<700||matchMedia('(pointer:coarse)').matches;
const st={scope:0,night:0,clay:0,labels:true,crease:false,spin:true,motion:true,scan:0,cut:0,view:'overview',notes:false,walk:false,eve:false,k:3000,fur:true,rim:0,vault:0,face:0};
const CFG=window.__cfg||{}, PENDANT=CFG.pendant!==false; // the client page has no hanging light over the bed

/* ---------- ticker: every animation on the page runs from this one requestAnimationFrame loop ---------- */
const tweens=new Map(); let dirty=4;
const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
function tween(key,ms,fn,done){ if(!st.motion){tweens.delete(key);fn(1);done?.();dirty=4;return} tweens.set(key,{t:0,ms,fn,done}); }

/* ---------- renderer ---------- */
const stage=$('stage');
const R=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
R.setPixelRatio(Math.min(devicePixelRatio||1,2)); R.toneMapping=THREE.AgXToneMapping; R.localClippingEnabled=true;
R.shadowMap.enabled=true; R.shadowMap.type=THREE.PCFShadowMap; R.shadowMap.autoUpdate=false;
stage.prepend(R.domElement); R.domElement.setAttribute('aria-label','3D model of the second floor. Drag to orbit.'); R.domElement.tabIndex=0;
const S=new THREE.Scene(), C=new THREE.PerspectiveCamera(42,1,.05,120); S.background=new THREE.Color();
const O=new OrbitControls(C,R.domElement); O.enableDamping=true; O.dampingFactor=.09; O.minDistance=.25; O.maxDistance=60; O.zoomToCursor=true; O.maxPolarAngle=Math.PI;
O.touches={ONE:THREE.TOUCH.ROTATE,TWO:THREE.TOUCH.DOLLY_PAN};
const cut=new THREE.Plane(new THREE.Vector3(0,1,0),100), top=new THREE.Plane(new THREE.Vector3(0,-1,0),2.93), CL=[cut], CLF=[cut,top]; // the stair hall reaches the third floor: from outside it is cut level with the other rooms
const pm=new THREE.PMREMGenerator(R), ENV=pm.fromScene(new RoomEnvironment(),.04).texture;

/* sun: 30 degrees north of due east, 38 degrees up. One shadow map, drawn once per model load. */
const SUN_E=14, el=38*Math.PI/180, az=30*Math.PI/180, sun=new THREE.DirectionalLight(new THREE.Color().setRGB(1,.87,.68),SUN_E);
sun.target.position.copy(B(-.3,-7.3,1.5)); sun.position.copy(sun.target.position).add(B(Math.cos(az)*Math.cos(el),Math.sin(az)*Math.cos(el),Math.sin(el)).multiplyScalar(26));
sun.castShadow=true; sun.shadow.mapSize.set(small?3072:4096,small?2048:3072); Object.assign(sun.shadow.camera,{left:-12.5,right:12.5,bottom:-8.5,top:8.5,near:8,far:46}); sun.shadow.bias=.00015; sun.shadow.normalBias=0; /* casters are the faces turned away from the sun, so light cannot creep in at corners */
S.add(sun,sun.target);

/* ---------- materials ---------- */
const U={plA:{value:1},walk:{value:0},mix:{value:0},clay:{value:0},backs:{value:0},shell:{value:0},open:{value:1},fur:{value:1},ev:{value:0},cans:{value:new THREE.Vector3()},lamps:{value:new THREE.Vector3()},cove:{value:new THREE.Vector3()},strips:{value:new THREE.Vector3()}};
const lin=(r,g,b)=>new THREE.Color().setRGB(r,g,b);
const M={'Stone - Danube Marble (primary bath)':[1,1,1,.48,0,'danube'],'Stone - Tuscano Grigio Marble (shared bath)':[1,1,1,.09,0,'tuscano'],'Stone - Aurora White Marble (ensuite bath)':[1,1,1,.09,0,'aurora'],'Stone - Joint':[.33,.32,.30,.8],'Metal - Polished Nickel':[.78,.76,.72,.14,1],'Glass - Frosted (toilet room)':[.82,.87,.86,.55], // base colours and roughness as set in the Blender file
 'Countertop - White Quartz':[.86,.85,.82,.15],'Device Plate - White':[.77,.77,.76,.35],'Drywall - Ceilings':[.87,.865,.85,.95],'Drywall - Walls':[.87,.865,.85,.95],
 'Fixture - Reflector (black)':[.11,.085,.06,.7],'Hardware - Unlacquered Brass':[.75,.55,.28,.3,1],'Millwork - Closet Painted (warm white)':[.87,.865,.85,.95],'Millwork - Rift White Oak (vanity)':[.42,.3,.19,.45],
 'Glass - Opal White (globes, lit 2700K)':[.86,.84,.80,.6],'Device - Rubber Bumper':[.72,.71,.68,.7],'Device - Socket Slots':[.05,.05,.05,.7],'Device - Thermostat Glass':[.03,.03,.035,.15],'Furniture - Matte Black Metal':[.018,.018,.018,.55],'Fixture - Can Bevel White':[.86,.86,.85,.6],'Fixture - Can Rim':[.40,.395,.38,.35],'Furniture - Brass':[.75,.55,.28,.3,1],'Mirror':[.62,.64,.64,.5],'Paint - Doors (semi-gloss white)':[.87,.865,.85,.95],'Paint - Trim (semi-gloss white)':[.885,.88,.865,.46],'Plaster - Groin Vault (skim-coat, rough)':[.87,.865,.85,.95],
 'Porcelain / Acrylic - Gloss White':[.92,.92,.905,.3],'Saddle - Marble':[.8,.79,.76,.2],'Tile - Bath Floor Quartzite 12x12':[1,1,1,.35,0,'stone'],'Tile - Zellige (showers)':[1,1,1,.16,0,'zellige'],
 'Window Frame - Black Matte Metal':[.017,.017,.019,.55],'Wood - Floors and Thresholds':[1,1,1,.42,0,'wood'],'Wood - Thresholds':[.85,.8,.76,.4,0,'wood'],'Marble - Bath Thresholds':[1.05,1.05,1.05,.3,0,'stone'],
 'Bed - upholstery':[1,1,1,.9,0,'linen'],'Bed - houndstooth throw':[1,1,1,.95,0,'throw'],'Bed - sheet':[.74,.71,.67,.9],'Bed - white linen':[.82,.81,.78,.9],'Bed - quilted muslin':[.56,.5,.42,.9],'Bed - grey':[.2,.18,.17,.9],'Wood - Nightstands (walnut, satin)':[.2,.12,.07,.45],'Wood - Stair Treads and Rails':[1,1,1,.42,0,'wood']};
const GLOW={'Fixture - Opal Sconce (lit)':[[.66,.65,.62],[4,3.2,2.2]], // [day colour, night colour]: only these surfaces glow
 'Fixture - Can Face 3000K (lit)':[[.34,.345,.35],[8,6.7,4.9]],'LED Strip - Opal 3000K (lit)':[[.62,.62,.6],[7,5.9,4.4]],'LED Tape - 2700K (emissive)':[[.62,.62,.6],[8,6.7,4.9]],
 'Lamp - Chandelier globe (emission 2700K)':[[.6,.58,.55],[8,6,3.6]],'Acrylic - Opal Diffuser (glowing)':[[.62,.61,.58],[2.9,2.3,1.55]],'Fixture - Linen Shade (lit)':[[.52,.47,.39],[2.2,1.7,1.08]],'Fabric - Drum Shade (ivory linen)':[[.52,.49,.43],[1.25,.8,.48]]};
const glow=[],RIMS=[],FURN=[],PEND=[],VLT=[]; let TEX={},needShadow=true;
const CLAY='vec3(.62,.6,.57)';
function surface(name,kind,set,seal){
 const pl=/^(Drywall|Plaster)/.test(name), m=M[name.replace(/ [ABC]$/,' (skim-coat, rough)')]||[.8,.8,.8,.6], metal=!!m[4], wall=name.startsWith('Drywall - Walls'), shell=/Groin Vault|Soffit/.test(name)||(set==='room'&&name==='Drywall - Ceilings');
 const edge=set==='room'&&/^Window/.test(name), skin=edge||(set==='room'&&/^(Drywall|Paint - Trim|Device)/.test(name)); const x=new THREE.MeshStandardMaterial({dithering:true,color:lin(m[0],m[1],m[2]),roughness:m[3],metalness:metal?1:0,map:m[5]?TEX[m[5]]:null,clippingPlanes:set==='floor'?CLF:CL,side:wall||shell?THREE.DoubleSide:THREE.FrontSide,shadowSide:THREE.BackSide});
 if(name==='Furniture - Brass')x.side=THREE.DoubleSide;
 // (surfaces are spaced in the model itself; no depth offset on walls)
 if(name.startsWith('Glass - Frosted')){x.transparent=true;x.opacity=.86;x.side=THREE.DoubleSide}
 if(m[3]<.5){x.envMap=ENV; x.envMapIntensity=metal?1:/Porcelain/.test(name)?.22:/Paint - Trim/.test(name)?.24:/^Stone - Danube/.test(name)?.38:/^Stone/.test(name)?1.:/^Window/.test(name)?.5:/Wood - (Floor|Thres|Stair)/.test(name)?.1:.45}
 if(kind==='lm') x.lightMap=TEX[set+'_day'];
 x.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{uPL:{value:pl?TEX.plaster:null},uPA:U.plA,uWalk:U.walk,uMix:U.mix,uEv:U.ev,uClay:U.clay,uBack:shell?U.shell:U.backs,uOpen:U.open,uFur:U.fur,uTC:U.cans,uTL:set==='floor'?U.strips:U.lamps,uTV:U.cove,uFM:{value:kind==='lm'&&set==='room'?TEX.room_fur:null},uLN:{value:kind==='lm'?TEX[set+'_night']:null},uSM:{value:kind==='lm'?TEX[set+'_sun']:null}});
  const v=kind==='vx', fm=kind==='lm'&&set==='room';
  s.vertexShader=(v?'attribute vec3 _ld;attribute vec3 _ln;varying vec3 vLD;varying vec3 vLN;\n':'attribute vec3 _sh;varying float vSH;\n')+s.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\n'+(v?'vLD=_ld;vLN=_ln;':'vSH=_sh.x;')).replace('#include <begin_vertex>','#include <begin_vertex>\n'+(skin||pl?'vWP=(modelMatrix*vec4(position,1.)).xyz;vWN=normalize(mat3(modelMatrix)*normal);':''));
  if(seal)s.vertexShader=s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n{vec4 q=projectionMatrix*vec4(mvPosition.xy,mvPosition.z-.012,1.);gl_Position.z=q.z/q.w*gl_Position.w;}'); // 12 mm behind the surface: shows only through a gap
  if(skin||pl)s.vertexShader='varying vec3 vWP,vWN;\n'+s.vertexShader;
  s.fragmentShader='uniform float uWalk,uMix,uClay,uBack,uOpen,uEv;\n'+(pl?'uniform sampler2D uPL;uniform float uPA;vec3 plD=vec3(0.);float plS=1.;\n':'')+(skin||pl?'varying vec3 vWP,vWN;\n':'')+(v?'varying vec3 vLD;varying vec3 vLN;\n':'uniform sampler2D uLN,uSM;varying float vSH;\n')+'vec3 dec(vec3 t){t=pow(clamp(t,vec3(0.),vec3(.992)),vec3(2.2));return t/(1.-t);}\nuniform vec3 uTC,uTL,uTV;vec3 nt(vec3 d){return uTC*d.r+uTL*d.g+uTV*d.b;}\n'+(fm?'uniform sampler2D uFM;uniform float uFur;\n':'')+s.fragmentShader
   
   .replace('#include <lights_fragment_end>','#include <lights_fragment_end>\n'+(/Can Bevel|Vault [ABC]$/.test(name)?'reflectedLight.directDiffuse=vec3(0.);reflectedLight.directSpecular=vec3(0.);':/Glass - Opal/.test(name)?'float nv=saturate(dot(normal,normalize(vViewPosition)));reflectedLight.directSpecular*=.3;reflectedLight.indirectDiffuse*=mix(vec3(.55+.45*nv),vec3(1.,.77,.52)*(.62+.72*nv*nv),uMix*step(.02,uTL.r));':''))
   .replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\n'+(seal?'if(dot(normalize(vNormal),normalize(vViewPosition))<.02)discard;':'')+(wall||shell?'if(!gl_FrontFacing&&uBack<.5)discard;':'')+(/Trim|Device/.test(name)&&set==='room'?'if(uOpen>.5&&((vWP.x>2.77&&cameraPosition.x>2.95)||(vWP.x<-2.33&&cameraPosition.x<-2.5)||(vWP.z<-2.65&&cameraPosition.z<-2.8)||(vWP.z>2.33&&cameraPosition.z>2.5)))discard;':'')+(skin&&!edge?'if(uOpen>.5&&((vWN.x>.9&&vWP.x>2.75)||(vWN.x<-.9&&vWP.x<-2.3)||(vWN.z<-.9&&vWP.z<-2.6)||(vWN.z>.9&&vWP.z>2.3)))discard;':''))
   .replace('#include <map_fragment>','#include <map_fragment>\n '+(wall||shell||/Stair|Millwork|Paint - |Trim|Window/.test(name)?'':v?'if(max(max(vLD.r,vLD.g),max(vLN.r,max(vLN.g,vLN.b)))<.05)discard;':/Stone|Drywall - Ceil/.test(name)?'':'if(max(texture2D(lightMap,vLightMapUv).g,dot(texture2D(uLN,vLightMapUv).rgb,vec3(1.)))<'+'.05'+')discard;')+' diffuseColor.rgb=mix(diffuseColor.rgb,'+CLAY+',uClay);')
   .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+(pl?`{vec3 a=abs(vWN);vec2 q=a.y>.6?vWP.xz:a.x>a.z?vec2(vWP.z,vWP.y):vWP.xy;vec2 n=(texture2D(uPL,q/.17).xy*2.-1.)*uPA*(1.-uClay);
     plD=a.y>.6?vec3(n.x,0.,n.y):a.x>a.z?vec3(0.,n.y,n.x):vec3(n.xy,0.);normal=normalize(normal+(viewMatrix*vec4(plD,0.)).xyz*.8);plS=clamp(1.+dot(n,vec2(.62,.78))*1.5,.55,1.5);}`:''))
   .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n metalnessFactor*=1.-uClay; roughnessFactor=mix(roughnessFactor,.85,uClay);')
   .replace('#include <lights_fragment_maps>',(v?'vec3 L=mix(dec(vLD),nt(dec(vLN)),uMix);':(fm?'vec2 fu=vec2(vLightMapUv.x,clamp(vLightMapUv.y,.001,.999)*.5);vec3 fa=mix(vec3(1.),texture2D(uFM,fu).rgb*1.25,uFur);float fb=mix(1.,texture2D(uFM,fu+vec2(0.,.5)).r*1.25,uFur);vec3 L=mix(dec(texture2D(lightMap,vLightMapUv).rgb)*fa.r,nt(dec(texture2D(uLN,vLightMapUv).rgb)*vec3(fa.g,fa.b,fb)),uMix);':'vec3 L=mix(dec(texture2D(lightMap,vLightMapUv).rgb),nt(dec(texture2D(uLN,vLightMapUv).rgb)),uMix);'))+(set==='floor'?'L+=mix(vec3(.12,.122,.122),vec3(.10,.076,.047)*(1.-.62*uEv),uMix);':'')+`
     irradiance+=L*PI${v?'':'*vSH'}${pl?'*plS':''};
     #if defined(USE_ENVMAP)&&defined(ENVMAP_TYPE_CUBE_UV)
       radiance+=getIBLRadiance(geometryViewDir,geometryNormal,material.roughness)*min(L,vec3(2.5))*(1.-uClay);${/^Stone/.test(name)?'radiance=min(radiance,vec3(1.5))*mix(vec3(1.),vec3(1.,.9,.76)*(1.-.45*uEv),uMix);':''}
     #endif`)
   .replace('#include <aomap_fragment>',seal?'reflectedLight.directDiffuse*=0.;reflectedLight.directSpecular*=0.;':kind==='lm'?'{float sm=smoothstep(.3,.7,texture2D(uSM,vLightMapUv).g);reflectedLight.directDiffuse*=sm;reflectedLight.directSpecular*=sm;}':'#include <aomap_fragment>')
   .replace('#include <opaque_fragment>',(wall||shell?`if(!gl_FrontFacing){vec3 b=mix(vec3(.5,.47,.43),mix(vec3(.085,.075,.08),vec3(.62,.59,.54),uWalk),uMix);outgoingLight=b*mix(.45+.55*abs(dot(normalize(vNormal),normalize(vViewPosition))),1.,uWalk);}`:'')+'\nif(!(dot(outgoingLight,vec3(1.))<1e4))outgoingLight=vec3(.8);outgoingLight=clamp(outgoingLight,vec3(0.),vec3(40.));\n#include <opaque_fragment>');
 };
 x.userData.n=name; x.customProgramCacheKey=()=>(/Stone|Drywall - Ceil/.test(name)?'stone':/Can Bevel/.test(name)?'bevel':/Glass - Opal/.test(name)?'opal':'')+kind+set+(seal?'L':'')+(/Window|Trim/.test(name)?'w':'')+(edge?'g':'')+(skin?'s':'')+(wall||shell?'b':'')+(x.envMap?'e':'')+(m[5]?'t':'')+(pl?'p':'')+(/Stair|Millwork|Paint - |Trim|Window/.test(name)?'r':'')+(/Vault [ABC]$/.test(name)?'v':''); return x;
}
const glassOf=C_=>new THREE.ShaderMaterial({transparent:true,side:THREE.DoubleSide,clipping:true,clippingPlanes:C_,uniforms:{uMix:U.mix,uEv:U.ev},
 vertexShader:`attribute vec3 _out;varying vec3 vO,vW;\n#include <clipping_planes_pars_vertex>\nvoid main(){vO=vec3(_out.x,_out.z,-_out.y);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vec4 mvPosition=viewMatrix*w;gl_Position=projectionMatrix*mvPosition;\n#include <clipping_planes_vertex>\n}`,
 fragmentShader:`uniform float uMix,uEv;varying vec3 vO,vW;\n#include <common>\n#include <clipping_planes_pars_fragment>\nvoid main(){\n#include <clipping_planes_fragment>
  vec3 v=normalize(vW-cameraPosition);float h=clamp(v.y*1.4+.25,0.,1.);
  vec3 sky=mix(mix(vec3(1.5,1.62,1.7),vec3(.75,1.1,1.65),h),mix(vec3(.008,.016,.046),vec3(.003,.007,.024),h),uMix);
  if(length(vO)<.4){gl_FragColor=vec4(mix(vec3(.75,.85,.84),vec3(.3,.25,.18),uMix),.13);}
  else if(dot(v,normalize(vO))>0.)gl_FragColor=vec4(sky,1.);
  else gl_FragColor=vec4(mix(vec3(.75,.88,1.),vec3(.05,.09,.2),uMix),.2);
  gl_FragColor.rgb*=1.-.6*uEv;\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`});
const glass=glassOf(CL),glassF=glassOf(CLF);
/* bath glass: clear tempered, as on ID-602. Reflection follows Fresnel with a raised index (1.9) so the panels read */
const IOR=1.9, F0=((IOR-1)/(IOR+1))**2;
function bathGlass(edge){ const x=new THREE.MeshStandardMaterial({color:edge?0x9fc9bc:0xdff0ea,roughness:edge?.12:.02,metalness:0,envMap:ENV,envMapIntensity:1,transparent:true,depthWrite:false,side:THREE.FrontSide,clippingPlanes:CLF});
 x.onBeforeCompile=s=>{s.uniforms.uMix=U.mix;s.uniforms.uEv=U.ev;s.fragmentShader='uniform float uMix,uEv;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`float ct=saturate(abs(dot(normal,normalize(vViewPosition))));float F=${F0.toFixed(4)}+${(1-F0).toFixed(4)}*pow(1.-ct,5.);float lit=mix(1.,.62-.3*uEv,uMix);
  vec3 rf=getIBLRadiance(normalize(vViewPosition),normal,${edge?'.12':'.03'})*lit*mix(vec3(1.),mix(vec3(1.,.93,.84),vec3(.8,.62,.43),uEv),uMix);
  ${edge?'diffuseColor.a=.78;outgoingLight=vec3(.40,.60,.53)*lit*1.05+rf*F*1.2;':'float A=.075;float k=clamp(F*1.55,0.,.92);diffuseColor.a=A+k*(1.-A);outgoingLight=(vec3(.70,.86,.81)*mix(vec3(1.),vec3(1.,.78,.6),uEv)*lit*A+min(rf,vec3(3.))*k)/diffuseColor.a;'}
  #include <opaque_fragment>`)}; x.customProgramCacheKey=()=>'bg'+edge; return x }
const bathG=bathGlass(0),bathE=bathGlass(1);
const capN=new THREE.Color('#d6d0c8');
const capMat=new THREE.MeshBasicMaterial({polygonOffset:true,polygonOffsetFactor:1.5,polygonOffsetUnits:16,color:0x1d1510,side:THREE.DoubleSide,clippingPlanes:CL,toneMapped:false});

/* ---------- loading ---------- */
const vurl=n=>{const u=new URL(n,base);u.search=new URL(import.meta.url).search;return u};
const base=new URL('data/',document.baseURI), done={}; let want=1;
async function get(n,size,track){
 const r=await fetch(vurl(n)); if(!r.ok) throw Error(n+' '+r.status);
 if(!r.body?.getReader){const b=await r.blob();track?.(n,size);return b}
 const rd=r.body.getReader(),P=[];let got=0; for(;;){const {done:d,value}=await rd.read(); if(d)break; P.push(value);got+=value.length;track?.(n,Math.min(got,size))} track?.(n,size); return new Blob(P);
}
async function texture(blob,{srgb=false,mip=false,repeat=false,max=8192}={}){
 const im=new Image(),u=URL.createObjectURL(blob); im.src=u; await im.decode().catch(()=>new Promise((a,b)=>{im.onload=a;im.onerror=b})); let src=im;
 if(im.naturalWidth>max){const c=document.createElement('canvas');c.width=max;c.height=max*im.naturalHeight/im.naturalWidth;c.getContext('2d').drawImage(im,0,0,c.width,c.height);src=c}
 const t=new THREE.Texture(src); t.flipY=false; t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace; t.generateMipmaps=mip; t.minFilter=mip?THREE.LinearMipmapLinearFilter:THREE.LinearFilter;
 if(repeat){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;t.flipY=false} t.needsUpdate=true; R.initTexture(t); URL.revokeObjectURL(u); return t;
}
const gl=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
async function model(blob){ const [d]=JSON.parse(await blob.text()), s=atob(d.glb), a=new Uint8Array(s.length); for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i); return (await gl.parseAsync(a.buffer,'')).scene }
const SIZE=await (await fetch(vurl('sizes.json'))).json().then(a=>a[0]);
const G={room:new THREE.Group(),floor:new THREE.Group(),scan:new THREE.Group()}; S.add(G.room,G.floor,G.scan); G.floor.visible=false;
// edges used by one triangle only: where one surface ends and the next one starts
function rim(g){ const p=g.attributes.position,ix=g.index.array,id=new Map(),K=new Int32Array(p.count),E=new Map(); for(let i=0;i<p.count;i++){const k=p.getX(i).toFixed(5)+','+p.getY(i).toFixed(5)+','+p.getZ(i).toFixed(5);let n=id.get(k);if(n===undefined)id.set(k,n=id.size);K[i]=n}
 for(let i=0;i<ix.length;i+=3)for(let j=0;j<3;j++){const a=ix[i+j],b=ix[i+(j+1)%3],k=Math.min(K[a],K[b])*1e7+Math.max(K[a],K[b]);const e=E.get(k);if(e)e[2]++;else E.set(k,[a,b,1])}
 const o=[];for(const e of E.values())if(e[2]===1)o.push(e[0],e[1]); const r=new THREE.BufferGeometry();for(const k in g.attributes)r.setAttribute(k,g.attributes[k]);r.setIndex(o);return r }
// fixture parts buried above a ceiling are only drawn from below
function below(g){ const p=g.attributes.position,n=g.attributes.normal,ix=g.index.array,a=[]; for(let i=0;i<ix.length;i+=3){const k=ix[i];const y=p.getY(k)*g.userData.s+g.userData.o;if((n.getY(k)>.5&&y>2.42)||(n.getY(k)>-.5&&y>2.78&&y<2.93))continue;a.push(ix[i],ix[i+1],ix[i+2])} g.setIndex(a) }
function dress(root,set){ root.updateMatrixWorld(true); const seals=[];
 root.traverse(o=>{ if(!o.isMesh)return; const n=o.material.name, g=o.geometry; o.castShadow=o.receiveShadow=true;
  if(!/Can lens|Can Bevel|Glass - Opal|Vault [ABC]$/.test(n)&&((g.attributes._ld&&!/Brass|Nickel|Trim|Stone|Drywall|Nightstand|Porcelain|Threshold|Bed - |Furniture|Window|Stair|Millwork/.test(n))||/LED Strip/.test(n))){g.userData.s=o.matrixWorld.elements[5];g.userData.o=o.matrixWorld.elements[13];below(g)}
  if(n==='Glass - Clear (thin)'){o.material=set==='floor'?glassF:glass;o.castShadow=o.receiveShadow=false;o.renderOrder=5}
  else if(n==='Glass - Clear Shower'||n==='Glass - Clear Edge'){o.material=n.endsWith('Edge')?bathE:bathG;o.castShadow=o.receiveShadow=false;o.renderOrder=n.endsWith('Edge')?7:6}
  else if(n==='CAP'){o.material=capMat;o.castShadow=o.receiveShadow=false}
  else if(GLOW[n]){const cove=n.startsWith('LED ');const m=new THREE.MeshBasicMaterial({clippingPlanes:set==='floor'?CLF:CL,side:/Shade|Opal Diffuser/.test(n)?THREE.DoubleSide:THREE.FrontSide});glow.push([m,...GLOW[n].map(c=>lin(...c)),n.startsWith('Fixture - Can Face')?1:cove?2:n.startsWith('Fixture - Opal S')?3:0]);o.material=m;o.receiveShadow=false}
  else{ const vx=!!g.attributes._ld; o.material=surface(n,vx?'vx':'lm',set); if(!vx)seals.push([o,n]) }
  if(n==='Fixture - Can Rim')RIMS.push(o); if(/^Plaster/.test(n))VLT.push([o,/ [ABC]$/.test(n)?n.at(-1):'0']); if(!PENDANT&&/^(Glass - Opal|Furniture - Matte Black)/.test(n)){PEND.push(o);o.visible=false} else if(/^(Bed - |Wood - Nightstands|Furniture|Glass - Opal)/.test(n)||(set==='room'&&n.startsWith('Fixture - Linen Shade')))FURN.push(o);
  o.matrixAutoUpdate=false; o.updateMatrix(); });
 for(const[o,n]of seals){const l=new THREE.LineSegments(rim(o.geometry),surface(n,'lm',set,true));l.matrixAutoUpdate=false;l.matrix.copy(o.matrix);l.receiveShadow=true;l.userData.seal=1;o.parent.add(l);if(/^Plaster/.test(n))VLT.push([l,'0'])}
 G[set].add(root); parts(); lightTo(U.mix.value); needShadow=true; dirty=6;
}
function progress(list){const g={},tot=list.reduce((s,n)=>s+SIZE[n],0);return(n,b)=>{g[n]=b;const s=Object.values(g).reduce((a,b)=>a+b,0);$('bar').firstChild.style.width=(100*s/tot).toFixed(1)+'%';$('msg').textContent=s<tot?`Loading the bedroom: ${(s/1e6).toFixed(1)} of ${(tot/1e6).toFixed(1)} MB`:'Placing the light…'}}
let toastT; const toast=(t,ms=0)=>{const e=$('toast');e.textContent=t;e.hidden=!t;clearTimeout(toastT);if(ms)toastT=setTimeout(()=>e.hidden=true,ms)};
async function loadRoom(){
 const L=['room.json','room_day.webp','room_night.webp','wood.jpg','stone.jpg','bed_linen.jpg','bed_throw.jpg','room_sun.jpg','room_fur.webp','plaster.webp'],p=progress(L),[m,d,n,w,s,bl,bt,rs,rf,pt]=await Promise.all(L.map(x=>get(x,SIZE[x],p)));
 const tx={srgb:true,mip:true,repeat:true}; [TEX.room_day,TEX.room_night,TEX.wood,TEX.stone,TEX.linen,TEX.throw,TEX.room_sun,TEX.room_fur,TEX.plaster]=await Promise.all([texture(d),texture(n),texture(w,tx),texture(s,tx),texture(bl,tx),texture(bt,tx),texture(rs),texture(rf),texture(pt,{mip:true,repeat:true})]); for(const t of[TEX.room_day,TEX.room_night,TEX.room_sun])t.channel=1; dress(await model(m),'room');
 const all=await (await fetch(vurl('creases.json'))).json(), c=B(-.055,.2,3.6);
 for(const k in all){const a=[];for(const s of all[k])for(const i of[0,3]){const q=B(s[i],s[i+1],s[i+2]);q.addScaledVector(c.clone().sub(q).normalize(),.006);a.push(q.x,q.y,q.z)}
  const g=new LineSegmentsGeometry();g.setPositions(a);creases[k]=new LineSegments2(g,new LineMaterial({color:0xc2410c,linewidth:small?2.4:2.8,clippingPlanes:CL,toneMapped:false}));creases[k].visible=false;G.room.add(creases[k])} setVault();
}
const creases={};let floorP,scanP; const MIR=[],MSH={name:'M',uniforms:{color:{value:null},tDiffuse:{value:null},textureMatrix:{value:null}},vertexShader:'uniform mat4 textureMatrix;varying vec4 vU;void main(){vU=textureMatrix*vec4(position,1.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform sampler2D tDiffuse;varying vec4 vU;void main(){gl_FragColor=vec4(texture2DProj(tDiffuse,vU).rgb*vec3(.93,.94,.935),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'};
const loadFloor=()=>floorP??=(async()=>{
 const L=['floor.json','floor_day.webp','floor_night.webp',...['danube','tuscano','aurora'].map(n=>n+(small?'_m':'')+'.jpg'),'floor_sun.jpg'],[m,d,n,s1,s2,s3,fs]=await Promise.all(L.map(x=>get(x,SIZE[x]))), max=small?2048:4096;
 TEX.floor_sun=await texture(fs);TEX.floor_day=await texture(d,{max});TEX.floor_night=await texture(n,{max});for(const[k,b,w,h]of[['danube',s1,4.58,2.135],['tuscano',s2,3.62,1.59],['aurora',s3,3.5,1.32]]){const t=TEX[k]=await texture(b,{srgb:true,mip:true,repeat:true,max:Math.min(8192,R.capabilities.maxTextureSize)});t.anisotropy=small?8:16;t.repeat.set(2.4/w,2.4/h)} // real slab photos, metres wide and high
 TEX.floor_day.channel=TEX.floor_night.channel=1; dress(await model(m),'floor');
 // shadow-only roof plates: no sun can slip in above the ceilings
 for(const[x0,x1,y0,y1]of[[-5.1,4.48,-17.35,-6.4],[-5.1,2.93,-6.4,-2.44],[-5.1,-2.44,-2.44,2.2]]){const m=new THREE.Mesh(new THREE.BoxGeometry(x1-x0,.3,y1-y0),new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false}));m.position.copy(B((x0+x1)/2,(y0+y1)/2,3.075));m.castShadow=true;G.floor.add(m)}
 if(0){const m=new THREE.Mesh(new THREE.BoxGeometry(1.5,.44,10.7),new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false}));m.position.copy(B(-1.56,-7.76,2.69));m.castShadow=true;G.floor.add(m)} // space above the lower hall ceiling
 // real reflections in the four bath mirrors, drawn only while walking
 for(const[nx,ny,rd,Q]of[[0.0,-1.0,0,[[0.8652,-2.5565,1.93,0.0,-1.0,0.5976,1.514],[1.4748,-2.5565,1.93,0.0,-1.0,0.5976,1.514]]],[0.0,-1.0,0,[[1.838,-10.5425,1.793,0.0,-1.0,0.498,1.006],[2.905,-10.5425,1.793,0.0,-1.0,0.498,1.006]]],[0.0,-1.0,0,[[-4.644,-8.3495,1.7855,0.0,-1.0,0.498,0.991]]],[0.0,1.0,0,[[-4.644,-10.8495,1.7855,0.0,1.0,0.498,0.991]]],[1,0,1,[[-4.8165,-9.5995,1.676,1,0,0.748,0.748]]]]){ // [facing, round?, panels in one plane]
  const c=B(Q.reduce((a,q)=>a+q[0],0)/Q.length,Q.reduce((a,q)=>a+q[1],0)/Q.length,Q[0][2]),th=Math.atan2(nx,-ny),P=[],I=[]; let g;
  if(rd)g=new THREE.CircleGeometry(Q[0][5]/2,48);else{for(const q of Q){const v=B(q[0],q[1],q[2]).sub(c),u=v.x*Math.cos(th)-v.z*Math.sin(th),k=P.length/3,w=q[5]/2,h=q[6]/2;P.push(u-w,-h,0,u+w,-h,0,u+w,h,0,u-w,h,0);I.push(k,k+1,k+2,k,k+2,k+3)}g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setIndex(I);g.computeVertexNormals()}
  const m=new Reflector(g,{textureWidth:small?900:1400,textureHeight:small?900:1000,clipBias:.002,multisample:small?2:4,shader:MSH});m.position.copy(c);m.rotation.y=th;m.visible=st.walk;MIR.push(m);G.floor.add(m)}
 needShadow=true; // stands in for the storey above the stair, shadow only
 done.floor=true;
})().catch(e=>{floorP=null;throw e});
let scanMat; const loadScan=()=>scanP??=(async()=>{
 toast('Loading the room scan…'); const [m,t]=await Promise.all([get('scan.json',SIZE['scan.json']),get('scan.jpg',SIZE['scan.jpg'])]), map=await texture(t,{srgb:true,mip:true,max:small?2048:4096}), root=await model(m);
 scanMat=new THREE.MeshBasicMaterial({map,transparent:true,opacity:0,clippingPlanes:CL,toneMapped:false});
 const pre=new THREE.MeshBasicMaterial({colorWrite:false,transparent:true,clippingPlanes:CL}), add=[];
 root.traverse(o=>{if(o.isMesh)add.push(o)}); for(const o of add){const p=o.clone();p.material=pre;p.renderOrder=10;p.onBeforeRender=()=>{R.state.buffers.depth.setMask(true);R.clearDepth()}; // ghost the whole scan over the model, including framing behind the drywall
  o.material=scanMat;o.renderOrder=11;o.parent.add(p)} G.scan.add(root); toast('');
})().catch(e=>{scanP=null;toast('The scan did not load. Try again.',4000);throw e});

/* ---------- light ---------- */
const bgD=new THREE.Color('#d5dde3'), bgN=new THREE.Color('#0e1524'),wtD=new THREE.Color('#8f8c87'),wtN=new THREE.Color('#5e4c37'),sky=new THREE.Color(),wallTone=new THREE.Color();
const indoors=()=>{const p=C.position,x=p.x,y=-p.z;return p.y>0&&p.y<2.9&&((x>-2.36&&x<2.8&&y>-6.35&&y<2.68)||(x>-4.95&&x<2.8&&y>-6.35&&y<2.07)||(x>-4.95&&x<4.34&&y>-17.2&&y<-6.35))};
let padX=0,baseEV=1,adapt=1;
// like an eye adjusting: rooms without windows brighten a little as you walk into them
const DIM=[[-.77,.28,-6.35,-4.93,1.7],[-5,-2.45,-4.3,-2.45,3],[-2.4,-.7,-13.2,-2.45,1.6],[-5,-2.1,-8.2,-4.3,1.35],[-4.4,-2.9,-13.2,-10.9,1.9],[-3.1,-.9,-13.2,-10.9,1.45]];
function adaptTo(dt){let g=1;if(st.walk)for(const[a,b,c,d,m]of DIM)if(W.x>a&&W.x<b&&W.y>c&&W.y<d){g=1+(m-1)*(1-.6*U.mix.value);break}if(st.walk&&W.y<-2.45)g*=1+.75*U.mix.value;
 if(Math.abs(g-adapt)>.004){adapt+=(g-adapt)*(st.motion?1-Math.exp(-dt/650):1);R.toneMappingExposure=baseEV*adapt;dirty=Math.max(dirty,2)}}
// colors of the lamps as an eye used to lamp light sees them (brightness of every tint is the same)
const KT=[[1.64,.88,.10],[1.33,.94,.45],[1.118,.986,.8],[1.04,.994,.947],[.983,.999,1.063],[.93,1.0,1.2],[.88,1.002,1.33],[.835,1.002,1.45],[.795,1.0,1.57]]; // 2000K to 6000K, every 500K
const LAMP=[1.15,.978,.745], EV={e:0,k:3000}, EVE=1.75, tint=k=>{const x=Math.min(7.999,Math.max(0,(k-2000)/500)),i=x|0;return KT[i].map((a,j)=>a+(KT[i+1][j]-a)*(x-i))};
const eveTint=k=>{const q=k>3000?(6000-k)/3000:1-(3000-k)/1000*.6,t=tint(k).map((a,j)=>a*[1.27,.948,.5625][j]**q),l=.2126*t[0]+.7152*t[1]+.0722*t[2];return t.map(a=>a/l)}; // eyes used to a dim room see the same strips warmer
const cCan=lin(1,1,1),cEve=lin(1,1,1),offC=lin(1,1,1);
function lightTo(k){ U.mix.value=k; const e=EV.e; U.ev.value=e; sun.intensity=SUN_E*(1-k); sky.lerpColors(bgD,bgN,k); wallTone.lerpColors(wtD,wtN,k).multiplyScalar(1-.55*e); baseEV=(2.35+(1.1-2.35)*k)*(1+(EVE-1)*e*k); R.toneMappingExposure=baseEV*adapt;
 const t=tint(EV.k),w=eveTint(EV.k),m3=t.map((a,i)=>a+(w[i]-a)*e); U.cans.value.set(...t).multiplyScalar(1-e); U.lamps.value.set(...LAMP).multiplyScalar((1-e)*U.fur.value*(PENDANT?1:0)); U.cove.value.set(...m3); U.strips.value.set(...m3);
 for(const[m,a,b,g]of glow){ if(g===1)cCan.setRGB(...t.map(x=>x*6.85));else if(g===2)cCan.setRGB(...t.map(x=>x*6));else if(g===3)cCan.setRGB(...t.map(x=>x*2.9));else cCan.copy(b); if(g===2)offC.setRGB(...w.map(x=>x*3.4));else offC.copy(a).multiplyScalar(.2).multiply(cEve.setRGB(1.3,.82,.4)); m.color.lerpColors(a,cCan.lerp(offC,e),k) } dirty=4 }
const segLight=()=>seg('sLight',st.eve?2:st.night);
function fadeLight(ms=900){ const a=U.mix.value,e0=EV.e,n=st.eve?1:st.night,e1=st.eve?1:0; document.documentElement.classList.toggle('night',!!n); tween('light',ms,t=>{const q=ease(t);EV.e=e0+(e1-e0)*q;lightTo(a+(n-a)*q)}) }
function setLight(n){ if(n===2)return setEve(true); st.night=n; if(st.eve){st.eve=false;$('oEve').setAttribute('aria-checked',false)} segLight(); fadeLight(); setGal(n) }
function setEve(on){ if(on===st.eve)return; st.eve=on; $('oEve').setAttribute('aria-checked',on); segLight(); fadeLight() } // only the LED strips: the bedroom soffit, and the baths and closets on the full floor
const vkey=()=>st.vault?(st.face?'C':'B'):st.face?'A':'0';
function setVault(){ const k=vkey(); for(const[o,q]of VLT)o.visible=q===k; for(const q in creases)creases[q].visible=st.crease&&q===k; TG[1].p.copy(B(-.06,st.face?2.26:1.93,3.92)); needShadow=true; dirty=6 }
function parts(){ setVault(); const f=st.fur||st.scope===1; let ch=false; for(const o of FURN)if(o.visible!==f){o.visible=f;ch=true} for(const o of RIMS)o.visible=!!st.rim; U.fur.value=f?1:0; if(ch){needShadow=true;lightTo(U.mix.value)} dirty=6 }

/* ---------- cameras ---------- */
const V={ // positions in file coordinates: [name, scope (null keeps current), camera, target, field of view, sway in degrees (0 = full turn)]
 overview:['Overview',0,[7.4,8.3,1.55],[.1,.25,2.45],40,0], front:['From the front',0,[.05,11.6,2.3],[.05,.2,2.35],34,24], vault:['Up at the vault',null,[.3,-1.25,.75],[-.055,.55,4.2],80,26],
 dormer:['Into the dormer',null,[-1.35,-.75,2.15],[.02,2.75,4.2],46,7], bed:['Bed wall',null,[-2.0,1.0,1.6],[2.75,.0,1.2],62,9], doors:['Doors',null,[1.5,2.1,1.55],[-1.35,-2.3,1.25],62,8], plan:['Whole floor from above',1,null,[-.3,-7.35,0],34,0]};
$('views').innerHTML=Object.entries(V).map(([k,v])=>`<button data-k="${k}" aria-pressed="false">${v[0]}</button>`).join('');
let padY=0,sway=0,swayT=0,hold=0;
function pose(k){ const v=V[k],W=stage.clientWidth,H=stage.clientHeight,as=(W-padX)/(H-padY)||1; let p,t=B(...v[3]),f=v[4];
 if(k==='plan'){ const wide=as>1.05, need=wide?Math.max(21.5/as,12.5):Math.max(11.5/as,22), d=need/2/Math.tan(f*Math.PI/360)*1.13*H/(H-padY); p=wide?B(-.3-d*.34,-7.35,d*.94):B(-.3,-7.35-d*.3,d*.95) }
 else p=B(...v[2]);
 if(k==='overview'||k==='front'){const s=Math.max(1,1.12/as)*1.08;p.sub(t).multiplyScalar(s).add(t)} else if(k!=='plan'&&as<1)f=Math.min(92,2*Math.atan(Math.tan(f*Math.PI/360)*Math.min(1.45,1/as))*180/Math.PI);
 return{p,t,f} }
async function go(k,snap){
 const v=V[k]; st.view=k; mark(); if(v[1]!==null&&v[1]!==st.scope) await setScope(v[1],true); if(st.view!==k)return;
 const a={p:C.position.clone(),t:O.target.clone(),f:C.fov},b=pose(k),s0=new THREE.Spherical().setFromVector3(a.p.clone().sub(a.t)),s1=new THREE.Spherical().setFromVector3(b.p.clone().sub(b.t));
 let dth=((s1.theta-s0.theta+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI; sway=v[5]*Math.PI/180; swayT=0; hold=0; O.enabled=false; const q=new THREE.Spherical(),w=new THREE.Vector3();
 const f=t=>{const e=ease(t);O.target.lerpVectors(a.t,b.t,e);q.set(s0.radius+(s1.radius-s0.radius)*e,s0.phi+(s1.phi-s0.phi)*e,s0.theta+dth*e);q.makeSafe();C.position.copy(O.target).add(w.setFromSpherical(q));C.fov=a.f+(b.f-a.f)*e;C.updateProjectionMatrix();C.lookAt(O.target)};
 const end=()=>{O.enabled=!st.walk;O.update();dirty=4}; if(snap){tweens.delete('cam');f(1);end()}else tween('cam',1500,f,end);
}
const mark=()=>{for(const b of $('views').children){const on=b.dataset.k===st.view;b.setAttribute('aria-pressed',on);if(on){const p=$('views');p.scrollLeft=b.offsetLeft-(p.clientWidth-b.offsetWidth)/2}}};
O.addEventListener('start',()=>{hold=Infinity;tweens.delete('cam');dirty=4}); O.addEventListener('end',()=>{hold=performance.now()+3500}); O.addEventListener('change',()=>dirty=Math.max(dirty,2));

/* ---------- controls ---------- */
const seg=(id,v)=>{for(const b of $(id).children)b.setAttribute('aria-pressed',+b.dataset.v===v)};
const onseg=(id,f)=>$(id).addEventListener('click',e=>{const b=e.target.closest('button');if(b)f(+b.dataset.v)});
function show(){ parts(); document.body.classList.toggle('floor',st.scope===1); const only=st.scan===2; G.room.visible=!only; G.floor.visible=!only&&st.scope===1; G.scan.visible=st.scan>0||tweens.has('scan'); U.backs.value=st.scope; U.open.value=st.scope?0:1; U.shell.value=st.cut>2.35&&!st.scope?1:0; dirty=4 }
async function setScope(n,quiet){
 if(!n&&st.walk)setWalk(false); st.scope=n; seg('sScope',n);
 if(n&&!done.floor){toast('Loading the rest of the floor…');try{await loadFloor();toast('')}catch{toast('The rest of the floor did not load. Try again.',4000);st.scope=0;seg('sScope',0);return}}
 show(); if(!quiet)go(st.scope?'plan':'overview');
}
async function setScan(n){ const from=scanMat?.opacity??0; st.scan=n; seg('sScan',n); if(n)try{await loadScan()}catch{st.scan=0;seg('sScan',0);return} if(st.scan!==n)return; if(!scanMat)return; const to=[0,.45,1][n]; show(); tween('scan',500,t=>{scanMat.opacity=from+(to-from)*t},()=>{show()}); G.scan.visible=true }
const sw=(id,k,f)=>$(id).addEventListener('click',()=>{st[k]=!st[k];$(id).setAttribute('aria-checked',st[k]);f?.();dirty=4});
sw('oLabels','labels',()=>$('tags').hidden=!st.labels); onseg('sVault',n=>{st.vault=n;seg('sVault',n);setVault()}); onseg('sFace',n=>{st.face=n;seg('sFace',n);setVault()}); onseg('sTrim',n=>{st.rim=n;seg('sTrim',n);parts()}); $('temp').addEventListener('input',e=>{st.k=EV.k=+e.target.value;$('tempv').textContent=st.k+'K';if(!st.night&&!st.eve)setLight(1);else lightTo(U.mix.value)}); sw('oFur','fur',parts); $('oEve').addEventListener('click',()=>setEve(!st.eve));
sw('oCrease','crease',()=>setVault()); sw('oSpin','spin',()=>hold=0);
sw('oMotion','motion',()=>{if(!st.motion)for(const[k,t]of[...tweens]){t.fn(1);tweens.delete(k);t.done?.()} O.enableDamping=st.motion});
onseg('sScope',n=>n!==st.scope&&setScope(n)); onseg('sLight',setLight); onseg('sScan',setScan); onseg('sTex',n=>{st.clay=n;seg('sTex',n);const a=U.clay.value;tween('clay',500,t=>{U.clay.value=a+(n-a)*t})});
$('views').addEventListener('click',e=>{const b=e.target.closest('button');if(b)go(b.dataset.k)});
const ft=m=>{const i=Math.round(m/.0254);return Math.floor(i/12)+"'-"+i%12+'"'};
const phone=()=>innerWidth<900||innerHeight<=520;
function setCut(v){ st.cut=v; cut.constant=v>.02?-(v+.005):100; $('cut').value=v; $('cutv').textContent=v>.02?ft(v):'Off'; $('bReset').hidden=!(v>.02)||st.walk; show() }
const whole=()=>{ const a=st.cut; if(a>.02)tween('cut',500,t=>setCut(t<1?a*(1-ease(t)):0)); else setCut(0) };
$('cut').addEventListener('input',e=>{ tweens.delete('cut'); hold=performance.now()+4000; setCut(+e.target.value) });
$('bReset').onclick=whole;
// arrows on bars that run past the edge of the screen
const bars=['vS','rS'].map(i=>{ const w=$(i),n=w.querySelector('.strip'),[l,r]=w.querySelectorAll('.arr'),f=()=>{const m=n.scrollWidth-n.clientWidth;l.hidden=!(m>6&&n.scrollLeft>6);r.hidden=!(m>6&&n.scrollLeft<m-6)};
 const go_=d=>{const a=n.scrollLeft,b=Math.max(0,Math.min(n.scrollWidth-n.clientWidth,a+d*n.clientWidth*.7));tween('bar'+i,320,t=>n.scrollLeft=a+(b-a)*ease(t),f)}; l.onclick=()=>go_(-1); r.onclick=()=>go_(1); n.addEventListener('scroll',f,{passive:true}); new ResizeObserver(f).observe(n); return f });
function notes(o){ st.notes=o; const n=$('notes'); $('bNote').setAttribute('aria-expanded',o); const w=innerWidth>=900;
 if(o){n.hidden=false;document.body.classList.add('open')} else document.body.classList.remove('open'); fit();
 tween('notes',420,t=>{const k=o?1-ease(t):ease(t);n.style.transform=w?`translateX(${k*100}%)`:`translateY(${k*100}%)`},()=>{if(!o)n.hidden=true;n.style.transform=''}) }
$('bNote').onclick=()=>notes(true); $('bX').onclick=()=>notes(false);

/* renders gallery */
const RN=[['Toward_front_doors_and_dormer','Front doors and dormer'],['Corner_up_at_vault','Corner, up at the vault'],['Looking_up_at_the_flat','Up at the round flat'],['Up_into_the_dormer_shaft','Up into the dormer'],['Toward_casement_windows','East casement windows'],['Bed_wall','Bed wall'],['Bath_and_entrance_doors','Bath and entrance doors']];
const GALLERY=false; if(!GALLERY){$('gal').hidden=true;$('gal').previousElementSibling.hidden=true}
const url=(i,n)=>`renders/${n?'night':'day'}_${RN[i][0]}.jpg`; let gn=0,gi=0;
$('gal').innerHTML=RN.map((r,i)=>`<button data-i="${i}"><img loading="lazy" alt="${r[1]}, render" width="1280" height="800">${r[1]}</button>`).join('');
$('rail').innerHTML=RN.map(r=>`<figure><img loading="lazy" alt="${r[1]}, render" width="1280" height="800"></figure>`).join('');
function setGal(n){ gn=n; if(!GALLERY)return; for(const s of document.querySelectorAll('.gl'))for(const b of s.children)b.setAttribute('aria-pressed',+b.dataset.v===n); for(const r of['gal','rail'])$(r).querySelectorAll('img').forEach((im,i)=>im.src=url(i,n)); cap() }
const cap=()=>$('cap').textContent=`${RN[gi][1]}, ${gn?'night':'day'}`;
for(const s of document.querySelectorAll('.gl'))s.addEventListener('click',e=>{const b=e.target.closest('button');if(b)setGal(+b.dataset.v)});
const slide=(i,snap)=>{gi=(i+RN.length)%RN.length;cap();const r=$('rail'),a=r.scrollLeft,b=gi*r.clientWidth;if(snap||!st.motion){r.scrollLeft=b;return} r.style.scrollSnapType='none';tween('rail',420,t=>r.scrollLeft=a+(b-a)*ease(t),()=>r.style.scrollSnapType='')};
$('gal').addEventListener('click',e=>{const b=e.target.closest('button');if(b){$('box').hidden=false;slide(+b.dataset.i,true);$('bxX').focus()}});
$('rail').addEventListener('scroll',()=>{if(tweens.has('rail'))return;const i=Math.round($('rail').scrollLeft/$('rail').clientWidth);if(i!==gi&&RN[i]){gi=i;cap()}});
const shut=()=>$('box').hidden=true; $('bxX').onclick=shut; $('bxP').onclick=()=>slide(gi-1); $('bxN').onclick=()=>slide(gi+1);
addEventListener('keydown',e=>{if($('box').hidden){if(e.key==='Escape'&&st.notes)notes(false);return} if(e.key==='Escape')shut();else if(e.key==='ArrowRight')slide(gi+1);else if(e.key==='ArrowLeft')slide(gi-1)});

/* ---------- labels ---------- */
const TG=[['Round flat',`16'-1¾"`,[.45,-.2,4.93]],['Dormer sill',`12'-9⅝"`,[-.06,1.93,3.92]],['Soffit',`10'-3"`,[1.85,.9,3.14]],['Doors','36"',[-1.575,-2.4,1.9]],['Cans','8 × 3" round',[-2.137,-1.57,2.8]]]
 .map(([a,b,p])=>{const e=document.createElement('div');e.className='tag';e.append(a);const s=document.createElement('b');s.textContent=b;e.append(s);$('tags').append(e);const sv=$('tags').querySelector('svg'),l=document.createElementNS(sv.namespaceURI,'line'),c=document.createElementNS(sv.namespaceURI,'circle');c.setAttribute('r',3.5);sv.append(l,c);return{e,l,c,p:B(...p),w:0,h:0}});
const q=new THREE.Vector3();
function tags(){ if(!st.labels||st.walk)return; const W=stage.clientWidth,H=stage.clientHeight,L=[];
 for(const t of TG){ if(!t.w){t.w=t.e.offsetWidth;t.h=t.e.offsetHeight} q.copy(t.p).applyMatrix4(C.matrixWorldInverse); const front=q.z<-.1; q.applyMatrix4(C.projectionMatrix); const x=(q.x+1)/2*W,y=(1-q.y)/2*H, ok=front&&x>(padX&&y<430?padX-20:0)&&x<W&&y>(padX?40:96)&&y<H-120&&!(st.scan===2)&&t.p.y>st.cut-.05;
  for(const k of[t.e,t.l,t.c])k.style.display=ok?'':'none'; if(ok)L.push({t,x,y,lx:Math.max(padX&&y<430?padX+12:8,Math.min(W-t.w-8,x-t.w/2)),ly:y-t.h-22}) }
 L.sort((a,b)=>b.y-a.y); L.forEach((a,i)=>{for(let n=0;n<8;n++){const h=L.slice(0,i).find(b=>a.lx<b.lx+b.t.w+6&&b.lx<a.lx+a.t.w+6&&a.ly<b.ly+b.t.h+5&&b.ly<a.ly+a.t.h+5);if(!h)break;a.ly=h.ly-a.t.h-6}
  a.t.e.style.transform=`translate(${a.lx.toFixed(1)}px,${a.ly.toFixed(1)}px)`;a.t.c.setAttribute('cx',a.x);a.t.c.setAttribute('cy',a.y);a.t.l.setAttribute('x1',a.x);a.t.l.setAttribute('y1',a.y);a.t.l.setAttribute('x2',a.x);a.t.l.setAttribute('y2',a.ly+a.t.h-2)}) }


/* ---------- walk mode: glide through the rooms ---------- */
const EYE=1.65, ROOMS=[['Primary Suite',-1.35,1.55,.9,-2.0],['Primary bath',.25,-3.55,2.4,-5.2],['Closet, suite',-3.7,-1.3,-4.2,1.5],['Walk-in closet',-3.35,-3.3,-4.9,-3.6],['Hall',-1.5,-5.6,-1.5,-12],['Bedroom 2',.5,-7.3,4.3,-9.2],['Shared bath',.4,-11.2,3.2,-11.6],['Bedroom 3',.7,-13.3,4.3,-16],['Bedroom 4',-1.9,-14.1,-4.6,-16.9],['Closet',-3.9,-12.3,-3.2,-11],['Ensuite bath',-4.0,-9.75,-2.4,-9.0]];
const W={x:-1.35,y:1.55,yaw:0,pitch:0,path:null,vx:0,vy:0}; let nav,dist;
const loadNav=async()=>{ if(nav)return; nav=(await (await fetch(vurl('nav.json'))).json())[0]; const {w,h,rows}=nav,n=w*h; nav.f=new Uint8Array(n); rows.forEach((r,j)=>{for(let i=0;i<w;i++)nav.f[j*w+i]=+r[i]});
 dist=new Uint8Array(n); let q=[]; for(let k=0;k<n;k++)if(!nav.f[k])q.push(k); for(let d=1;d<12;d++){const m=[];for(const k of q)for(const s of[1,-1,w,-w]){const c=k+s;if(c>=0&&c<n&&nav.f[c]&&!dist[c]){dist[c]=d;m.push(c)}}q=m} for(let k=0;k<n;k++)if(nav.f[k]&&!dist[k])dist[k]=12 };
const cell=(x,y)=>{const i=Math.floor((x-nav.x0)/nav.s),j=Math.floor((y-nav.y0)/nav.s);return i<0||j<0||i>=nav.w||j>=nav.h?-1:j*nav.w+i}, ctr=k=>[nav.x0+(k%nav.w+.5)*nav.s,nav.y0+(Math.floor(k/nav.w)+.5)*nav.s];
const open=(x,y)=>{const k=cell(x,y);return k>=0&&nav.f[k]};
function nearest(x,y,r=26){ if(open(x,y))return cell(x,y); let b=-1,bd=1e9; const i0=Math.floor((x-nav.x0)/nav.s),j0=Math.floor((y-nav.y0)/nav.s); for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){const a=i0+i,c=j0+j,d=i*i+j*j;if(d<bd&&a>=0&&c>=0&&a<nav.w&&c<nav.h&&nav.f[c*nav.w+a]){bd=d;b=c*nav.w+a}} return b }
function route(a,b){ // A* that prefers the middle of rooms and doorways
 const w=nav.w,n=w*nav.h,g=new Float32Array(n).fill(1e9),from=new Int32Array(n).fill(-1),H=[],bx=b%w,by=Math.floor(b/w),hh=k=>Math.hypot(k%w-bx,Math.floor(k/w)-by);
 const push=(f,k)=>{let i=H.push([f,k])-1;while(i){const p=i-1>>1;if(H[p][0]<=H[i][0])break;[H[p],H[i]]=[H[i],H[p]];i=p}}, pop=()=>{const t=H[0],l=H.pop();if(H.length){H[0]=l;let i=0;for(;;){let c=2*i+1;if(c>=H.length)break;if(c+1<H.length&&H[c+1][0]<H[c][0])c++;if(H[i][0]<=H[c][0])break;[H[c],H[i]]=[H[i],H[c]];i=c}}return t};
 g[a]=0;push(hh(a),a); while(H.length){const[f,k]=pop();if(k===b)break;if(f>g[k]+hh(k)+.01)continue;for(let dj=-1;dj<2;dj++)for(let di=-1;di<2;di++){if(!di&&!dj)continue;const c=k+dj*w+di;if(c<0||c>=n||!nav.f[c])continue;if(di&&dj&&(!nav.f[k+di]||!nav.f[k+dj*w]))continue;const e=g[k]+Math.hypot(di,dj)*(1+5/(dist[c]+1));if(e<g[c]-1e-4){g[c]=e;from[c]=k;push(e+hh(c),c)}}}
 if(from[b]<0&&a!==b)return null; const P=[];for(let k=b;k>=0;k=from[k]){P.push(ctr(k));if(k===a)break} P.reverse();
 let Q=P; for(let r=0;r<14;r++)Q=Q.map((p,i)=>i&&i<Q.length-1?[(Q[i-1][0]+p[0]*2+Q[i+1][0])/4,(Q[i-1][1]+p[1]*2+Q[i+1][1])/4]:p); return Q }
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
function glide(x,y,look){ const a=nearest(W.x,W.y),b=nearest(x,y); if(a<0||b<0)return; const P=route(a,b); if(!P)return; P[0]=[W.x,W.y];
 const L=[0];for(let i=1;i<P.length;i++)L.push(L[i-1]+Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1])); const len=L.at(-1),end=P.at(-1),fin=look?Math.atan2(look[1]-end[1],look[0]-end[0]):null;
 if(!st.motion){W.x=end[0];W.y=end[1];if(fin!==null)W.yaw=fin;W.pitch=0;W.path=null;dirty=4;return}
 W.path={P,L,len,s:0,v:0,fin,face:len>1.2} }
const at=(p,s)=>{s=Math.max(0,Math.min(p.len,s));let i=1;while(i<p.L.length-1&&p.L[i]<s)i++;const k=(s-p.L[i-1])/((p.L[i]-p.L[i-1])||1),a=p.P[i-1],b=p.P[i]||a;return[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k]};
function step(dt){ // called by the page ticker
 dt/=1000; const p=W.path,f=(keys.has('w')||keys.has('ArrowUp')?1:0)-(keys.has('s')||keys.has('ArrowDown')?1:0)+joy.y,r=(keys.has('d')?1:0)-(keys.has('a')?1:0)+joy.x,t=(keys.has('ArrowLeft')||keys.has('q')?1:0)-(keys.has('ArrowRight')||keys.has('e')?1:0)-look.x*1.5;
 if(f||r||t||look.y)W.path=null; if(t||look.y){W.yaw+=t*1.5*dt;W.pitch=Math.max(-1.2,Math.min(1.35,W.pitch+look.y*1.35*dt));dirty=2}
 const c=Math.cos(W.yaw),s=Math.sin(W.yaw),k=1-Math.exp(-dt*7),sp=1.7; W.vx+=((c*f+s*r)*sp-W.vx)*k; W.vy+=((s*f-c*r)*sp-W.vy)*k;
 if(Math.hypot(W.vx,W.vy)>.01){const nx=W.x+W.vx*dt,ny=W.y+W.vy*dt; if(open(nx,W.y)||!open(W.x,W.y))W.x=nx; if(open(W.x,ny)||!open(W.x,W.y))W.y=ny; dirty=2}
 if(W.path===p&&p){ const left=p.len-p.s,vm=Math.min(1.9,Math.sqrt(2*1.6*Math.max(0,left))+.05); p.v=Math.min(vm,p.v+1.7*dt); p.s+=p.v*dt; [W.x,W.y]=at(p,p.s);
  const near=p.fin!==null&&left<1.3; let g=null; if(near)g=p.fin; else if(p.face&&left>.35){const q=at(p,p.s+.9);g=Math.atan2(q[1]-W.y,q[0]-W.x)}
  if(g!==null){W.yaw+=wrap(g-W.yaw)*(1-Math.exp(-dt*(near?2.2:3)));W.pitch+=(0-W.pitch)*(1-Math.exp(-dt*1.6))}
  dirty=2; if(p.s>=p.len-.01&&(p.fin===null||Math.abs(wrap(p.fin-W.yaw))<.02||(p.t=(p.t||0)+dt)>2))W.path=null }
}
function eye(){ C.position.copy(B(W.x,W.y,EYE)); C.up.set(0,1,0); C.lookAt(C.position.x+Math.cos(W.yaw)*Math.cos(W.pitch),EYE+Math.sin(W.pitch),C.position.z-Math.sin(W.yaw)*Math.cos(W.pitch)) }
const keys=new Set(),joy={x:0,y:0};
addEventListener('keydown',e=>{if(!st.walk||!$('box').hidden||/INPUT/.test(e.target.tagName))return;const k=e.key.length===1?e.key.toLowerCase():e.key;if(/^(w|a|s|d|q|e|Arrow.*)$/.test(k)){keys.add(k);e.preventDefault()}});
addEventListener('keyup',e=>keys.delete(e.key.length===1?e.key.toLowerCase():e.key)); addEventListener('blur',()=>{keys.clear();dropAll()});
const ring=new THREE.Mesh(new THREE.RingGeometry(.13,.17,40),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0,depthWrite:false,toneMapped:false})); ring.rotation.x=-Math.PI/2; ring.visible=false; ring.renderOrder=6; S.add(ring);
const look={x:0,y:0}, cv=R.domElement;
/* two thumbs: the left half of the screen walks, the right half looks. A stick appears wherever the thumb lands and is gone when it lifts. */
const RAD=52, sticks={L:{el:$('stickL'),out:joy},R:{el:$('stickR'),out:look}}, touch=new Map();
const curve=q=>{const l=Math.hypot(q.x,q.y);if(l<.1)return[0,0];const k=Math.pow((l-.1)/.9,1.5)/l;return[q.x*k,q.y*k]};
cv.addEventListener('pointerdown',e=>{ if(!st.walk||(e.pointerType==='mouse'&&e.button))return; e.preventDefault(); if(e.isPrimary)dropAll(); try{cv.setPointerCapture(e.pointerId)}catch{} const r=cv.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top,side=x<r.width/2?'L':'R',s=sticks[side];
 const t={x,y,t0:performance.now(),far:0,s:s.id===undefined?s:null}; touch.set(e.pointerId,t); if(!t.s)return; s.id=e.pointerId; s.el.style.transform=`translate(${x}px,${y}px)`; s.el.firstElementChild.style.transform=''; s.el.style.opacity=1 });
cv.addEventListener('pointermove',e=>{ const t=touch.get(e.pointerId); if(!t)return; if(e.pointerType==='mouse'&&!(e.buttons&1)){touch.delete(e.pointerId);letGo(t);return} const r=cv.getBoundingClientRect(); let dx=e.clientX-r.left-t.x,dy=e.clientY-r.top-t.y; const l=Math.hypot(dx,dy); t.far=Math.max(t.far,l); if(!t.s)return;
 if(l>RAD){ if(l>RAD*1.7){const m=1-RAD*1.7/l;t.x+=dx*m;t.y+=dy*m;t.s.el.style.transform=`translate(${t.x}px,${t.y}px)`} dx*=RAD/l;dy*=RAD/l } t.s.el.firstElementChild.style.transform=`translate(${dx}px,${dy}px)`; [t.s.out.x,t.s.out.y]=curve({x:dx/RAD,y:-dy/RAD}); dirty=2 });
const letGo=t=>{ if(!t.s||t.gone)return; t.gone=true; const s=t.s; s.id=undefined; s.out.x=s.out.y=0; const el=s.el; tween('fade'+el.id,260,k=>{if(s.id===undefined)el.style.opacity=1-k}) };
const dropAll=()=>{for(const t of touch.values())letGo(t);touch.clear();joy.x=joy.y=look.x=look.y=0};
const push=d=>{const x=W.x+Math.cos(W.yaw)*d,y=W.y+Math.sin(W.yaw)*d;W.path=null;if(open(x,W.y))W.x=x;if(open(W.x,y))W.y=y;dirty=2};
const rc=new THREE.Raycaster();
const up=e=>{const t=touch.get(e.pointerId);if(!t)return;touch.delete(e.pointerId);letGo(t);if(!st.walk)return;if(e.type==='pointerup'&&t.far<9&&performance.now()-t.t0<350&&!touch.size){const r=cv.getBoundingClientRect();rc.setFromCamera(new THREE.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),C);
  const L=[];for(const g of[G.room,G.floor])g.traverse(o=>{if(o.isMesh&&o.visible&&!o.isLineSegments2&&o.material!==glass&&o.material!==glassF&&o.material!==capMat&&o.material.colorWrite)L.push(o)}); const h=rc.intersectObjects(L,false)[0]; if(!h)return; const k=nearest(h.point.x,-h.point.z,40); if(k<0)return; const[x,y]=ctr(k);
  ring.position.set(x,.03,-y);ring.visible=true;tween('ring',900,t=>{ring.material.opacity=(1-t)*.9;ring.scale.setScalar(.6+t)},()=>ring.visible=false); glide(x,y)}};
cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);cv.addEventListener('lostpointercapture',up); cv.addEventListener('wheel',e=>{if(st.walk){e.preventDefault();push(-Math.sign(e.deltaY)*Math.min(.35,Math.abs(e.deltaY)*.004))}},{passive:false});
/* overview: click any spot of the model and the walk starts right there */
const freeRun=(x,y,a)=>{let d=0;while(d<7&&open(x+Math.cos(a)*d,y+Math.sin(a)*d))d+=.1;return d};
const g_floor=o=>{for(;o;o=o.parent)if(o===G.floor)return true;return false};
function spotAt(cx,cy){ const r=cv.getBoundingClientRect(); C.updateMatrixWorld(); rc.setFromCamera(new THREE.Vector2((cx-r.left)/r.width*2-1,1-(cy-r.top)/r.height*2),C);
 const L=[]; for(const g of[G.room,G.floor])if(g.visible)g.traverse(o=>{if(o.isMesh&&o.visible&&!o.isLineSegments2&&o.material!==glass&&o.material!==glassF&&o.material!==capMat&&o.material.colorWrite)L.push(o)});
 const n=new THREE.Vector3(); for(const h of rc.intersectObjects(L,false)){ if(h.point.y>cut.constant||(g_floor(h.object)&&h.point.y>top.constant))continue; const q=h.point,e=C.position; if(!st.scope&&((q.x>2.75&&e.x>2.95)||(q.x<-2.3&&e.x<-2.5)||(q.z<-2.6&&e.z<-2.8)||(q.z>2.3&&e.z>2.5)))continue; /* the see-through near walls */ if(h.face){n.copy(h.face.normal).transformDirection(h.object.matrixWorld);if(n.dot(rc.ray.direction)>0)continue} return h.point } return null }
let going=false;
async function enterAt(p){ if(going||st.walk)return; going=true; try{ await loadNav(); const d=new THREE.Vector3().subVectors(p,C.position),hz=Math.hypot(d.x,d.z)||1,full=d.length();
  const k=nearest(p.x-d.x/hz*.15,-(p.z-d.z/hz*.15),Math.ceil(1.2/nav.s)); if(k<0)return; const[x,y]=ctr(k); let a=Math.atan2(-d.z,d.x); if(hz/full<.35||freeRun(x,y,a)<1.5){let best=-1;for(let i=0;i<24;i++){const q=i*Math.PI/12,f=freeRun(x,y,q);if(f>best+.05){best=f;a=q}}}
  hold=Infinity; ring.position.set(x,.03,-y);ring.visible=true;ring.material.depthTest=false;tween('ring',900,t=>{ring.material.opacity=(1-t)*.95;ring.scale.setScalar(1+t*2)},()=>{ring.visible=false;ring.material.depthTest=true});
  if(!done.floor){await setScope(1,true);if(!done.floor)return}
  if(st.motion){ O.enabled=false; const p0=C.position.clone(),q0=C.quaternion.clone(),f0=C.fov,p1=B(x,y,EYE),m=new THREE.PerspectiveCamera(); m.position.copy(p1); m.lookAt(p1.x+Math.cos(a),EYE,p1.z-Math.sin(a)); const f1=stage.clientWidth>stage.clientHeight?68:80;
   const v0=st.view; await Promise.race([new Promise(r=>setTimeout(r,4000)),new Promise(res=>tween('cam',1100,t=>{const e=ease(t);C.position.lerpVectors(p0,p1,e);C.quaternion.slerpQuaternions(q0,m.quaternion,Math.min(1,e*1.15));C.fov=f0+(f1-f0)*e;C.updateProjectionMatrix();dirty=2},res))]); if(st.view!==v0||st.walk)return }
  await setWalk(true,[x,y,a]) }catch{toast('That spot did not open. Try again.',3000)}finally{going=false} }
let press=null; cv.addEventListener('pointerdown',e=>{press=!st.walk&&e.isPrimary&&!e.button?{id:e.pointerId,x:e.clientX,y:e.clientY,t:performance.now()}:null});
cv.addEventListener('pointerup',e=>{const p=press;press=null;if(!p||st.walk||p.id!==e.pointerId||Math.hypot(e.clientX-p.x,e.clientY-p.y)>7||performance.now()-p.t>450||!window.__ready)return;const h=spotAt(e.clientX,e.clientY);if(h)enterAt(h)});
$('rooms').innerHTML=ROOMS.map((r,i)=>`<button data-i="${i}">${r[0]}</button>`).join('');
$('rooms').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const r=ROOMS[+b.dataset.i];for(const c of $('rooms').children)c.setAttribute('aria-pressed',c===b);glide(r[1],r[2],[r[3],r[4]])});
const WALK=innerWidth<520||innerHeight<=520?'Walk':'Walk through'; $('bWalk').textContent=WALK;
async function setWalk(on,at0){ if(on===st.walk)return; if(on){try{await loadNav();await setScope(1,true)}catch{toast('Walk mode did not load. Try again.',4000);return} if(!done.floor)return; tweens.delete('cut'); st.walk=true; setCut(0); if(st.scan)setScan(0); if(st.clay){st.clay=0;seg('sTex',0);U.clay.value=0;tweens.delete('clay')} }else st.walk=false;
 $('bWalk').setAttribute('aria-pressed',on);$('bWalk').textContent=on?'Exit':WALK;document.body.classList.toggle('walk',on);for(const f of bars)f();O.enabled=!on;tweens.delete('cam');keys.clear();dropAll();
 if(on){$('tags').style.display='none';W.x=ROOMS[0][1];W.y=ROOMS[0][2];W.yaw=Math.atan2(ROOMS[0][4]-W.y,ROOMS[0][3]-W.x);W.pitch=0;W.path=null;if(at0)[W.x,W.y,W.yaw]=at0;fit();eye();dirty=4;for(const c of $('rooms').children)c.setAttribute('aria-pressed',!at0&&c.dataset.i==='0');toast(matchMedia('(pointer:coarse)').matches?'Left thumb walks. Right thumb looks around.':'Drag the left side to walk and the right side to look. W A S D also works.',6000)}
 else{$('tags').style.display='';toast('');fit();const d=new THREE.Vector3();C.getWorldDirection(d);O.target.copy(C.position).addScaledVector(d,1);go('plan')} }
$('bWalk').onclick=()=>setWalk(!st.walk);

/* ---------- loop ---------- */
function fit(){for(const m of MIR)m.visible=st.walk;const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;R.setSize(w,h,false);C.aspect=w/h; C.clearViewOffset(); const ph=phone(); padX=!ph&&!st.walk?278:0; padY=st.walk||ph?0:110; if(st.walk){C.fov=w>h?68:80;C.updateProjectionMatrix()}else C.setViewOffset(w,h,-padX/2,ph?-14:padY/2,w,h);C.updateProjectionMatrix();Object.values(creases).forEach(c=>c.material.resolution.set(w,h));dirty=4}
new ResizeObserver(()=>{const p=C.aspect;fit();if(window.__ready&&Math.abs(p-C.aspect)>.25&&hold!==Infinity&&!tweens.has('cam')&&!st.walk)go(st.view)}).observe(stage);
const UP=new THREE.Vector3(0,1,0),off=new THREE.Vector3(); let last=performance.now();
function frame(now){
 requestAnimationFrame(frame); const dt=Math.min(100,Math.max(0,now-last)); last=now;
 adaptTo(dt);
 for(const[k,t]of[...tweens]){t.t+=dt;const p=Math.min(1,t.t/t.ms);t.fn(p);dirty=Math.max(dirty,2);if(p>=1&&tweens.get(k)===t){tweens.delete(k);t.done?.()}}
 if(st.walk){step(dt);if(dirty>0)eye()}
 else if(st.spin&&st.motion&&!tweens.has('cam')&&performance.now()>hold&&window.__ready&&$('box').hidden){
  let d; if(sway){const w=2*Math.PI/22000,a=sway*Math.sin(swayT*w);swayT+=dt;d=sway*Math.sin(swayT*w)-a} else d=dt*2*Math.PI/75000;
  off.copy(C.position).sub(O.target).applyAxisAngle(UP,d);C.position.copy(O.target).add(off);C.lookAt(O.target);dirty=Math.max(dirty,1) }
 if(O.enabled&&!st.walk)O.update();
 if(dirty>0&&$('box').hidden){dirty--;C.updateMatrixWorld(); S.background.copy(indoors()?wallTone:sky); U.walk.value=st.walk?1:0; top.constant=st.walk?100:2.93; if(st.walk)capMat.color.set('#dddbd8').lerp(capN,U.mix.value).multiplyScalar(1-.5*U.ev.value*U.mix.value);else capMat.color.setHex(0x1d1510); if(!st.scope&&indoors())S.background.lerp(sky,.45);
  if(needShadow){ // the sun is always blocked by the complete floor, whichever scope is showing
   const a=G.room.visible,b=G.floor.visible; G.room.visible=G.floor.visible=true; R.shadowMap.needsUpdate=true; R.render(S,C); G.room.visible=a; G.floor.visible=b; needShadow=false }
  R.render(S,C);tags()}
}
R.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();toast('The 3D view stopped. Reload the page to restart it.')});
window.__v={spotAt,enterAt,sticks,touch,setEve,parts,EV,lightTo,W,ROOMS,setWalk,glide,st,C,O,go,setScope,setLight,setScan,THREE,G,S,R,U,redraw:()=>{dirty=4},loadFloor};
fit(); lightTo(0); setGal(0); mark(); requestAnimationFrame(frame);
try{
 await loadRoom(); $('msg').textContent='Ready'; await go('overview',true); C.position.sub(O.target).multiplyScalar(1.35).applyAxisAngle(UP,-.5).add(O.target); fit(); window.__ready=true; show(); toast(matchMedia('(pointer:coarse)').matches?'Tap any spot to step inside.':'Click any spot to step inside.',5000);
 tween('load',600,t=>$('load').style.opacity=1-t,()=>$('load').hidden=true); go('overview'); setTimeout(()=>loadFloor().catch(()=>{}),900);
}catch(e){ console.error(e); $('msg').textContent='The model did not load. Check your connection and reload the page.' }
