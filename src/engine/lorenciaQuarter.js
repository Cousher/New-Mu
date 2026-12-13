// Lorencia only. The original layer weights still define the boundaries of the roads.
import { THREE } from '../../vendor/three-engine.js';
import { muTileToWorld, getMuTerrainHeight } from './muMapData.js';
import { applyWorldStyleDMaterial } from './worldGeometry.js';

export const plazaSurface = `
#ifdef LORENCIA_QUARTER
  if (uStyleD > 0.5) {
    vec2 p = vWorldPos.xz;
    float a = valid2 ? mixA : 0.0;
    float paving = mix(i1 == 3 ? 1.0 : 0.0, i2 == 3 ? 1.0 : 0.0, a);
    float soil = mix((i1 == 1 || i1 == 2) ? 1.0 : 0.0, (i2 == 1 || i2 == 2) ? 1.0 : 0.0, a);
    // Derivatives taken before the tile branches keep narrow joints stable on glancing views.
    vec2 px = fwidth(p);
    float pixel = max(px.x, px.y);
    float visible = 1.0 - smoothstep(0.058, 0.36, pixel);
    if (paving > 0.001) {
      float weather = vnoise(p * 0.31);
      vec2 q = p + vec2(grain, vnoise(p.yx * 3.2) - 0.5) * 0.042;
      q.y += 0.06 * sin(0.82 * p.x);
      q.y /= 0.42;
      float row = floor(q.y);
      float width = 0.53 + 0.27 * hash21(vec2(row, 2.7));
      q.x = q.x / width + hash21(vec2(6.1,row));
      vec2 cell = floor(q);
      vec2 edge = (fract(q) - 0.5) * vec2(width, 0.42);
      vec2 d = abs(edge) - vec2(width * 0.5, 0.21) + 0.069;
      float joint = length(max(d,0.0)) + min(max(d.x,d.y),0.0) - 0.055;
      float bevel = 1.0 - smoothstep(-0.032 - pixel*0.33, 0.006 + pixel*0.33, joint);
      float rnd = hash21(cell + 41.0);
      vec3 stone = mix(vec3(0.155,0.164,0.173), vec3(0.34,0.29,0.218), rnd);
      stone *= (0.86 + 0.31 * weather + grain*0.38);
      vec3 mortar = mix(vec3(0.043,0.032,0.022),vec3(0.063,0.086,0.035), smoothstep(0.49,0.8,weather));
      vec3 cobble = mix(mortar,stone,bevel);
      vec2 normalEdge = sign(edge)*max(d,0.0);
      normalEdge /= max(0.005,length(normalEdge));
      float relief = 4.0*bevel*(1.0-bevel);
      float detail = visible * mix(0.68,1.0,uDetailQuality);
      vec3 block = mix(vec3(0.209,0.19,0.16), cobble, detail);
      col = mix(col, block * (0.75 + 0.58 * clamp(luma(col),0.0,0.85)), (0.29+0.57*visible)*paving);
      grad = mix(grad,grad*0.34 + vec2(normalEdge.x,-normalEdge.y)*relief*0.21*detail,paving);
      // A recessed bronze compass in the paving at the original spawn.
      vec2 dial = (p - vec2(0.75,0.0))*1.25;
      float radius = length(dial);
      if (radius > 0.12 && radius < 3.55) {
        vec2 k = abs(dial);
        vec2 diagonal = abs(vec2(dial.x+dial.y,dial.x-dial.y)) * 0.707107;
        float rays = min(min(k.x,k.y)+max(k.x,k.y)*0.145-0.393,
                         min(diagonal.x,diagonal.y)+max(diagonal.x,diagonal.y)*0.18-0.36);
        float star = max(rays, radius-2.72);
        float band = min(abs(radius-3.19)-0.058,abs(radius-2.98)-0.022);
        float mark = min(min(band,abs(star)-0.037),abs(radius-0.39)-0.049);
        float ink = 1.0-smoothstep(-0.012,0.018 + pixel*0.65,mark);
        col = mix(col, vec3(0.52,0.285,0.079)*(0.86+grain*0.45), ink*visible*paving);
      }
    }
    if (soil > 0.0) {
      float dirtMask = smoothstep(0.4,0.74,vnoise(p*0.68) + grain*0.19);
      col *= mix(vec3(1.0), mix(vec3(0.94,0.81,0.70),vec3(0.61,0.69,0.42),dirtMask), soil*distFade);
    }
  }
#endif
`;

// Model the masonry, ironwork and timber in batches, rather than one draw per brick.
export function createLorenciaQuarter(heightAt = (x,z) => getMuTerrainHeight('lorencia',x,z)) {
  const group = new THREE.Group();
  group.name = 'Lorencia · Barrio de los artesanos';
  const batches = new Map();
  let seed = 947;
  const rand = () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0) / 4294967296);
  function anchor(tx,ty) {
    const {x,z} = muTileToWorld('lorencia',tx,ty);
    return new THREE.Vector3(x,heightAt(x,z) ?? 0,z);
  }
  const transform = new THREE.Object3D();
  function part(kind,o,x,y,z,w,h,d,color,rz=0,ry=0,rx=0) {
    if (!batches.has(kind)) batches.set(kind,[]);
    transform.position.set(o.x+x,o.y+y,o.z+z);
    transform.rotation.set(rx,ry,rz,'YXZ');
    transform.scale.set(w,h,d);
    transform.updateMatrix();
    batches.get(kind).push([transform.matrix.clone(),new THREE.Color(color)]);
  }
  const wood=0x593220, trim=0xb48245, iron=0x372d29, gilt=0xdca957;
  const rock=[0x776659,0x907963,0x705b50,0xa18b72,0x806951];
  const stone=()=>rock[Math.floor(rand()*rock.length)];
  const forge=anchor(140.58,129.61);
  // Hearth faces north toward Hanzo. The footprint lies on blocked fountain tiles.
  for(let row=0;row<7;row++) {
    const y=.17+row*.34;
    for(let j=-1;j<=1;j++) {
      part('stone',forge,j*.76,y,.32,.747,.329,.84,stone());
      if (row<2 || row>5) part('stone',forge,j*.76,y,-.4,.747,.329,.60,stone());
    }
    if(row>=2 && row<=5) for(const side of [-1,1])
      part('stone',forge,side*.91,y,-.4,.445,.33,.62,stone());
  }
  for(let i=0;i<=10;i++){
    const a=Math.PI*i/10;
    part('stone',forge,.81*Math.cos(a),1.38+.81*Math.sin(a),-.73,.224,.33,.26,stone(),a-Math.PI/2);
  }
  for(let i=0;i<10;i++){
    const w=1.04+Math.max(0,4-i)*.31;
    part('stone',forge,0,2.54+i*.34,0,w,.329,Math.min(1.58,w),stone());
  }
  for(const [y,w] of [[.68,2.43],[2.39,2.42],[3.94,1.25],[5.62,1.24],[5.82,1.41]])
    part('iron',forge,0,y,0,w,.115,Math.min(w,1.78),iron);
  part('iron',forge,0,1.33,-.14,1.52,1.36,.10,0x241712);
  part('glow',forge,0,1.15,-.24,1.28,.83,.09,0xff660e);
  for(let i=-4;i<=4;i++) {
    part('iron',forge,i*.15,1.16,-.48,.036,.96,.04,iron);
    part('glow',forge,i*.15,.83,-.55,.14,.14+rand()*.14,.16,0xffb934,rand());
  }
  // Copper-edged lamp posts and pennants flank the old statue.
  const standards=[anchor(139.53,126.35),anchor(139.25,129.72)];
  for (const [_i,o] of standards.entries()) {
    part('wood',o,0,3.28,0,.165,6.56,.165,wood);
    part('iron',o,0,6.12,0,.12,.105,2.0,gilt);
    for(const y of [2.4,5.95,6.45]) part('iron',o,0,y,0,.24,.17,.24,gilt);
    part('iron',o,0,6.82,0,.34,.34,.34,gilt,Math.PI/4,0,0);
  }
  // Maple over the planting bed. Trunk, forks and low shrubs share material batches.
  const tree=anchor(135.65,133.58);
  part('wood',tree,0,1.57,0,.32,3.26,.34,wood,.05,.3);
  for(let j=0;j<9;j++){
    const a=j*2.4, h=2.8+j*.21, r=1.38-j*.085;
    part('wood',tree,Math.cos(a)*r*.5,h-.54,Math.sin(a)*r*.5,.125,Math.hypot(r,1.15),.15,wood,-Math.atan2(r,1.15),-a);
    for(let k=0;k<9;k++) {
      part('leaf',tree,Math.cos(a)*r+rand()-.5,h+rand()*.92,Math.sin(a)*r+rand()-.5,
        .48+rand()*.64,.38+rand()*.5,.58+rand()*.56,[0xa13b18,0xd77824,0xb25020,0xd59132,0x89401a][k%5],rand(),a,rand());
    }
  }
  for(const base of [tree,anchor(135.55,122.55),anchor(142,127.6),anchor(140.5,126.8)]) {
    for(let j=0;j<42;j++) {
      const x=(rand()-.5)*2.45,z=(rand()-.5)*2.35;
      part('leaf',base,x,.22+rand()*.3,z,.32+rand()*.35,.19+rand()*.31,.33+rand()*.28,
        [0x506529,0x728436,0x919241,0x395335][j%4],rand(),rand()*6);
      if(j%3===0)part('leaf',base,x,.68,z,.09,.1,.09,j%2?0xe2b654:0xefe1b5);
    }
  }
  // Exterior timber frame, leaded windows and awnings. The tavern entrance is at y=132.

  for (const ty of [126,130,134.2,136.25]) {
    const o=anchor(129.62,ty);

    for(const sign of [-1,1]){
      part('wood',o,0,2.46,sign*1.62,.38,5.0,.26,wood);
      part('wood',o,.02,3.87,sign*1.08,.29,1.68,.17,trim,0,0,sign*.79);
      part('iron',o,0,1.01,sign*1.62,.43,.19,.31,iron);
    }
    part('wood',o,0,3.36,0,.42,.29,3.55,wood);
    part('wood',o,.18,1.47,0,.46,.16,2.18,wood);
    part('wood',o,.12,2.39,0,.20,1.87,1.96,wood);
    part('glow',o,.245,2.4,0,.07,1.53,1.59,0xffb152);
    for(let j=-2;j<=2;j++)part('iron',o,.30,2.4,j*.4,.08,1.73,.06,iron);
    for(let j=-1;j<=1;j++)part('iron',o,.30,2.4,0,.08,.08,1.75,iron);
    for(let k=-4;k<=4;k++)part('wood',o,.54,3.83,k*.39,1.47,.17,.38,k%2?0x6e3025:0x873a2b,-.28);
  }
  // Frame the doorway without putting posts, thresholds or steps on the route.
  const doorway=anchor(129.62,132);
  part('wood',doorway,.04,4.73,0,.45,.39,4.65,wood);
  for(const sign of [-1,1]) {
    part('wood',doorway,.09,2.39,sign*2.01,.44,4.78,.29,wood);
    part('wood',doorway,.22,4.15,sign*1.48,.26,1.57,.26,wood,0,0,sign*.78);
    part('glow',doorway,.51,3.24,sign*2.01,.29,.46,.3,0xffc273);
    for(const y of [2.96,3.52])part('iron',doorway,.51,y,sign*2.01,.4,.105,.41,iron);
  }
  const counter=anchor(124.5,134.5);
  for(const j of [-2,-1,0,1,2]){
    part('wood',counter,j*2.08,.37,.76,2.12,.17,.14,trim);
    part('iron',counter,j*2.08,.86,.8,.23,.23,.12,gilt,.78);
    part('wood',counter,j*2.08,1.29,.75,2.1,.10,.19,wood);
  }
  for(const offset of [-4.7,4.7]){
    part('wood',counter,offset,2.78,0,.25,5.56,.26,wood);
    part('iron',counter,offset,3.18,0,.31,.18,.33,gilt);
    part('wood',counter,offset*.84,4.42,0,.21,2.45,.24,wood,Math.sign(offset)*.77);
  }
  part('wood',counter,0,5.14,0,9.6,.39,.32,wood);
  for(const x of [-3.35,1.65]){
    part('iron',counter,x,4.55,.24,.04,1.0,.04,iron);
    part('glow',counter,x,3.83,.24,.38,.52,.38,0xffc675);
    for(const y of [3.52,4.14])part('iron',counter,x,y,.24,.54,.12,.54,gilt);
    for(const dx of [-.2,.2])for(const dz of [-.2,.2])part('iron',counter,x+dx,3.83,.24+dz,.04,.54,.04,iron);
  }
  for(const [kind,list] of batches) {
    const geo=kind==='leaf'?leafSpray(rand):new THREE.BoxGeometry();
    const mat=kind==='glow'?new THREE.MeshBasicMaterial({toneMapped:false}):
      new THREE.MeshStandardMaterial({roughness:kind==='iron'?.39:.85,metalness:kind==='iron'?.64:.02});
    if(kind==='leaf') {
      mat.side=THREE.DoubleSide;
      mat.vertexColors=true;
    }
    if(['stone','wood','iron'].includes(kind) && typeof document !== 'undefined'){
      geo.setAttribute('aWorldAO',new THREE.BufferAttribute(new Uint8Array(geo.attributes.position.count).fill(255),1,true));
      applyWorldStyleDMaterial(mat,kind);
    }
    const mesh=new THREE.InstancedMesh(geo,mat,list.length);
    list.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)});
    mesh.userData.zoneOwned=true;
    mesh.name='Lorencia_'+kind;
    mesh.castShadow=kind!=='glow' && kind!=='leaf';
    mesh.receiveShadow=mesh.castShadow;
    group.add(mesh);
  }
  const clock={value:0};
  const flags=standards.map((o,i)=>createStandard(o,i,clock));
  const plume=createPlume(forge,clock);
  group.add(...flags,plume);
  return {group,update(time,active,quality,camera) {
    clock.value=time;
    group.visible=active && (!camera || camera.position.lengthSq()<115*115);
    plume.visible=quality!=='low';
  }};
}

function createStandard(origin,index,clock) {
  const geometry = new THREE.PlaneGeometry(1.64,3.28,12,18);
  const material = new THREE.ShaderMaterial({
    side:THREE.DoubleSide, uniforms:{time:clock,phase:{value:index*2.2}},
    vertexShader:`
    uniform float time,phase;
    varying vec2 st;
    varying float fold;
    void main(){
      st=uv;
      vec3 p=position;
      float freeEdge=1.0-uv.y;
      fold=sin(uv.x*12.0+sin(uv.y*5.0+time+phase))*0.5+0.5;
      p.z+=freeEdge*(0.14*fold+0.18*sin(time*1.8+phase+uv.y*4.0)+0.21);
      p.y+=freeEdge*(abs(uv.x-.5)*1.3+0.035*fold);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,
    fragmentShader:`
    varying vec2 st;
    varying float fold;
    void main(){
      vec2 p=vec2(abs(st.x-.5),st.y-.55);
      float line=abs(p.x+abs(p.y)*1.7-.32);
      float seam=min(0.5-p.x,min(st.y,1.0-st.y)*1.8);
      float sun=length(vec2(p.x,p.y*1.7));
      float mark=min(min(line-.024,abs(seam-.055)-.017),min(abs(sun-.172)-.014,sun-.089));
      float gold=1.-smoothstep(-.006,max(.003,fwidth(mark)),mark);
      vec3 dye=mix(vec3(.295,.013,.024),vec3(1.05,.62,.19),gold);
      gl_FragColor=vec4(dye*(.46+.54*fold),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  });
  const mesh=new THREE.Mesh(geometry,material);
  mesh.rotation.y=-Math.PI*.5;
  mesh.position.copy(origin);mesh.position.y+=4.44;
  mesh.userData.zoneOwned=true;
  return mesh;
}

// A single point batch. Both smoke and sparks reach zero alpha before the quad edge.
function createPlume(origin,clock) {
  const geo=new THREE.BufferGeometry();
  const ids=Float32Array.from({length:40},(_,i)=>i);
  geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(ids.length*3),3));
  geo.setAttribute('serial',new THREE.BufferAttribute(ids,1));
  const mat=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{time:clock},
    vertexShader:`
    attribute float serial;
    uniform float time;
    varying float age,smoke;
    void main(){
      smoke=1.-step(14.,serial);
      age=fract(serial*.618+time*mix(.62,.19,smoke));
      float drift=sin(serial*32.+time*1.3);
      vec3 spark=vec3(.32*drift,.91+age*1.65,-.86-.24*age);
      vec3 puff=vec3(.14*drift+age*age*2.,5.79+age*5.1,sin(serial)*.18);
      vec4 mv=modelViewMatrix*vec4(mix(spark,puff,smoke),1.);
      gl_Position=projectionMatrix*mv;
      gl_PointSize=clamp(mix(26.,380.+age*680.,smoke)/max(1.,-mv.z),1.,110.);
    }`,
    fragmentShader:`
    varying float age,smoke;
    void main(){
      vec2 p=gl_PointCoord*2.-1.;
      float alpha=(1.-smoothstep(.02,.94,dot(p,p)))*sin(age*3.141593);
      gl_FragColor=vec4(mix(vec3(2.5,.6,.08),vec3(.086,.072,.068),smoke),alpha*mix(.98,.19,smoke));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  });
  const points=new THREE.Points(geo,mat);
  points.position.copy(origin);points.frustumCulled=false;points.userData.zoneOwned=true;
  return points;
}

// Preserve exact imported matrices for instant A/B switching. Only the three
// counter pieces, their stools and the objects on top are in this fixture.
export function registerTavernBatch(im,type) {
  if (![144,146,150,153].includes(type)) return null;
  const base=im.instanceMatrix.array.slice();
  const d=base.slice();
  let affected=false;
  for(let j=0;j<im.count;j++) {
    const i=j*16;
    const x=base[i+12],z=base[i+14];
    if (x < -28 || x > -16 || z < -8.5 || z > -4.6) continue;
    affected=true;
    const factor=type===144 ? .635 : type===146 ? .7 : .72;
    // Vertical component only for the counter. Smaller objects scale uniformly.
    for(let k=0;k<12;k++) if(type!==144 || k%4===1) d[i+k]*=factor;
    if (type===150 || type===153) d[i+13]-=.805;
  }
  if(!affected) return null;
  let active=false;
  return enabled=>{
    if(active===enabled) return;
    active=enabled;
    im.instanceMatrix.array.set(enabled?d:base);
    im.instanceMatrix.needsUpdate=true;
    im.computeBoundingSphere();
  };
}

// A two-sided cluster of folded leaf blades. Shared by the maple and shrubs.
// Tip brightness and shaded roots are baked into vertex colors.
function leafSpray(rand) {
  const positions=[], colors=[], indices=[];
  for(let i=0;i<44;i++){
    const a=i*2.39996, y=rand()*1.6-.8, r=Math.sqrt(1-y*y)*(.24+rand()*.59);
    const cx=Math.cos(a)*r,cz=Math.sin(a)*r;
    const u=a+rand()*1.8-.9, dx=Math.cos(u), dz=Math.sin(u);
    const size=.19+rand()*.16, w=size*.52;
    const shade=.44+.37*rand()+.3*y;
    const start=positions.length/3;
    positions.push(cx-dx*size,y-.08,cz-dz*size,
      cx+dz*w,y+.06,cz-dx*w,
      cx+dx*size,y+.19*rand(),cz+dz*size,
      cx-dz*w,y-.06,cz+dx*w);
    for(const f of [.39,.91,1.25,.71])colors.push(shade*f,shade*f,shade*f);
    indices.push(start,start+1,start+2,start,start+2,start+3);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
