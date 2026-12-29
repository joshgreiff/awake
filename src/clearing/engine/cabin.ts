import {
  Scene, PerspectiveCamera, Mesh, BoxGeometry, CylinderGeometry, MeshStandardMaterial,
  MeshBasicMaterial, HemisphereLight, PointLight, Group, WebGLRenderer, TorusGeometry,
  SphereGeometry, Line, LineBasicMaterial, BufferGeometry, Vector3, AdditiveBlending,
} from 'three';

export function createCabin() {
  const scene = new Scene();
  const eye = new PerspectiveCamera();
  const metal = (color: number) => new MeshStandardMaterial({color,roughness:0.64,metalness:0.23});
  const light = (color: number) => new MeshBasicMaterial({color,toneMapped:false});
  const bone=metal(0xb0a88f), steel=metal(0x3a5058), black=metal(0x142126), oak=metal(0x765035);
  const green=light(0x90ffda), amber=light(0xffba63), white=light(0xffefd1);
  function box(x:number,y:number,z:number,w:number,h:number,d:number,m:MeshStandardMaterial|MeshBasicMaterial,angle=0){
    const o=new Mesh(new BoxGeometry(w,h,d),m);
    o.position.set(x,y,z);o.rotation.z=angle;scene.add(o);return o;
  }
  scene.add(new HemisphereLight(0xc3e1ff,0x95725c,1.05));
  const lamp=new PointLight(0xffae65,6,6), project=new PointLight(0x55fadd,1.5,4);
  lamp.position.set(-1.45,2.5,1.1);project.position.set(0,1.55,0);
  scene.add(lamp,project);
  // Floor, skylight ribs, aft door and forward observation glass.
  box(0,-0.08,0,5,0.15,6.6,black);
  for(let i=-5;i<=5;i++) box(i*0.41,0,0,0.395,0.035,6.5,i%3===0?steel:oak);
  box(0,3.24,0,5,0.2,6.6,steel);
  box(0,1.6,3.24,5,3.3,0.2,steel);
  // Looking forward, the exterior hatch is on the left side of the hull.
  box(-2.06,1.25,1.55,0.43,2.5,1.64,steel);
  box(-1.82,1.18,1.55,0.09,2.36,1.43,black);
  box(-1.75,2.36,1.55,0.05,0.04,1.47,amber);
  for(const sign of [-1,1]){
    box(-1.75,1.19,1.55+sign*0.72,0.05,2.36,0.04,amber);
    box(-1.73,1.35,1.55+sign*0.10,0.06,0.32,0.03,bone);
  }
  box(-1.66,0.07,1.55,0.35,0.12,1.47,steel);
  box(0,0.45,-3.15,5,0.9,0.23,bone);
  box(0,2.95,-3.15,5,0.46,0.25,steel);
  box(0,0.92,-3,4.5,0.06,0.34,black);
  for(const side of [-1,1]){
    box(side*2.35,1.6,0,0.2,3.25,6.6,bone);
    box(side*2,1.8,-3.15,0.64,2,0.25,steel);
    box(side*1.61,1.86,-3,0.087,2,0.13,bone);
    box(side*1.19,0.04,0,0.018,0.012,6.1,amber);
    box(side*2.04,0.49,0,0.46,0.98,6,black);
    box(side*2.04,1,0,0.53,0.045,6,oak);
    for(let i=-2;i<=2;i++){
      box(side*2.16,1.32,i*1.42,0.18,2.64,0.13,steel);
      box(side*1.88,2.79,i*1.42,0.21,1.02,0.16,steel,side*0.76);
      box(side*1.19,3.05,i*1.42,0.64,0.025,0.09,white);
    }
    for(let i=0;i<9;i++) box(side*1.98,1.04,-2.5+0.13*i,0.18,0.04,0.08,i%3?steel:green);
  }
  for(let i=0;i<11;i++)box(-2,1.16,-0.6+i*0.094,0.25,0.26+0.1*Math.sin(i),0.08,[oak,steel,bone][i%3]);
  // Starboard workbench, half-built glider and a brass task lamp.
  box(1.95,1.04,0,.59,.06,1.86,oak);
  box(1.93,1.081,0,.44,.012,.71,bone);
  box(1.91,1.13,0,.4,.036,.075,steel);
  box(1.91,1.15,0,.065,.06,.56,oak);
  box(1.91,1.21,.19,.035,.12,.093,bone);
  box(2.06,1.35,.59,.045,.58,.05,steel);
  box(1.93,1.64,.59,.29,.04,.06,steel);
  box(1.82,1.6,.59,.13,.066,.15,amber);
  const taskLamp=new PointLight(0xffc27c,.68,1.8);
  taskLamp.position.set(1.8,1.51,.59);scene.add(taskLamp);
  function drum(y:number,r:number,h:number,m:MeshStandardMaterial){
    const o=new Mesh(new CylinderGeometry(r,r*0.97,h,48),m);
    o.position.y=y;scene.add(o);
  }
  drum(0.43,0.42,0.86,steel);drum(0.84,0.93,0.14,bone);drum(0.92,0.87,0.04,black);
  for(const r of [0.26,0.49,0.71,0.83]){
    const ring=new Mesh(new TorusGeometry(r,r===0.83?0.009:0.002,5,72),r===0.83?green:steel);
    ring.rotation.x=Math.PI/2;ring.position.y=0.95;scene.add(ring);
  }
  const sky=new Group();scene.add(sky);
  const stars=[[-0.52,1.17,0.11],[-0.38,1.55,-0.14],[0.01,1.83,0.04],[0.44,1.61,-0.19],[0.58,1.25,0.14],[0.04,1.38,0.36]].map(v=>new Vector3(...v));
  const haze=new MeshBasicMaterial({color:0x5cffe0,transparent:true,opacity:0.16,blending:AdditiveBlending,depthWrite:false});
  stars.forEach((v,i)=>{
    for(const [size,mat] of [[0.031,i===2?amber:white],[0.083,haze]] as const){
      const orb=new Mesh(new SphereGeometry(size,12,8),mat);orb.position.copy(v);sky.add(orb);
    }
  });
  sky.add(new Line(new BufferGeometry().setFromPoints([...stars,stars[0]]),new LineBasicMaterial({color:0x82e7db,transparent:true,opacity:0.67})));
  return {scene,draw(renderer:WebGLRenderer,camera:PerspectiveCamera,t:number){
    eye.copy(camera);eye.position.copy(camera.position);
    sky.rotation.y=t*0.085;sky.position.y=0.025*Math.sin(t*1.3);
    const old=renderer.autoClear;
    renderer.autoClear=false;renderer.clearDepth();renderer.render(scene,eye);renderer.autoClear=old;
  }};
}
