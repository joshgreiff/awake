import { Scene, PerspectiveCamera, Mesh, BoxGeometry, CylinderGeometry, MeshStandardMaterial, MeshBasicMaterial, HemisphereLight, PointLight, Group, WebGLRenderer } from 'three';

export function createCabin() {
  const scene = new Scene();
  const eye = new PerspectiveCamera(60, 1, 0.03, 8);
  const frame = new Group();
  scene.add(frame, new HemisphereLight(0xb4d7ff, 0x6f4941, 1.1));
  const lamp = new PointLight(0xffbf72, 2.3, 3);
  lamp.position.set(-1, 0.22, -0.46);
  const screen = new PointLight(0x7afada, 0.38, 1.8);
  screen.position.set(0.3, -0.25, -0.5);
  scene.add(lamp, screen);
  const ivory = new MeshStandardMaterial({color:0xb9b098,roughness:0.72});
  const rim = new MeshStandardMaterial({color:0x4d5859,metalness:0.45});
  const rubber = new MeshStandardMaterial({color:0x171e24});
  const mint = new MeshBasicMaterial({color:0x91ffdb,toneMapped:false});
  const gold = new MeshBasicMaterial({color:0xffc478,toneMapped:false});
  function box(x:number,y:number,z:number,w:number,h:number,d:number,mat: MeshStandardMaterial | MeshBasicMaterial = ivory, angle=0) {
    const m = new Mesh(new BoxGeometry(w,h,d),mat);
    m.position.set(x,y,z);
    m.rotation.z=angle;
    frame.add(m);
    return m;
  }
  for(const side of [-1,1]){
    box(side*1.99,0,-1.68,1.46,2.6,0.28,rubber);
    box(side*1.33,0,-1.55,0.23,2.35,0.24,ivory);
    box(side*1.18,0,-1.65,0.07,1.46,0.18,rim);
    for(const sign of [-1,1]){
      box(side*1.13,sign*0.69,-1.62,0.84,0.39,0.28,rubber,side*sign*-0.82);
      box(side*1.16,sign*0.72,-1.46,0.77,0.32,0.21,ivory,side*sign*-0.82);
    }
    for(let i=0;i<7;i++)box(side*1.29,0.21-i*0.055,-1.418,0.096,0.02,0.04,rubber);
    for(let i=0;i<4;i++)box(side*(0.48+i*0.09),-0.435,-0.955,0.062,0.051,0.086,i===1?gold:rim);
  }
  box(0,1.09,-1.62,5,0.7,0.31,ivory);
  box(0,0.74,-1.57,2.06,0.08,0.26,rubber);
  box(0,0.716,-1.41,0.33,0.013,0.03,gold);
  box(0,-0.98,-1.4,5,1.09,0.6,rubber);
  box(0,-0.66,-1.15,3.1,0.38,0.45,ivory);
  box(0,-0.51,-1.13,0.91,0.47,0.24,rim);
  box(0,-0.51,-1,0.86,0.43,0.08,ivory);
  box(0,-0.49,-0.95,0.68,0.318,0.05,rubber);
  for(let i=0;i<8;i++)box(-0.26+i*0.027,-0.368,-0.922,0.017,0.007,0.01,i<5?mint:rim);
  for(const side of [-1,1]){
    const knob=new Mesh(new CylinderGeometry(0.025,0.027,0.05,12),rim);
    knob.rotation.x=Math.PI/2;
    knob.position.set(side*0.382,-0.396,-0.94);
    frame.add(knob);
  }
  return {scene,draw(renderer:WebGLRenderer,aspect:number,t:number){
    eye.aspect=aspect;
    eye.updateProjectionMatrix();
    frame.scale.x=Math.min(1,aspect/1.35);
    screen.intensity=0.38+0.035*Math.sin(t*1.7);
    const old=renderer.autoClear;
    renderer.autoClear=false;
    renderer.clearDepth();
    renderer.render(scene,eye);
    renderer.autoClear=old;
  }};
}
