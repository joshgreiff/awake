import {BoxGeometry,CylinderGeometry,Group,Mesh,MeshBasicMaterial,MeshLambertMaterial,PointLight,TorusGeometry, type Material} from 'three';
import { POND, heightAt, type ColliderGrid } from './layout';
import {mulberry32} from './noise';

export const shore={x:POND.x,z:POND.z+POND.r+0.64};
export const shorePose={...shore,y:heightAt(shore.x,shore.z)+1.25,yaw:0.14,pitch:0.018};

export function createShore(grid:ColliderGrid){
  const g=new Group();
  g.name='first-light';
  g.position.set(shore.x,heightAt(shore.x,shore.z),shore.z);
  const oak=new MeshLambertMaterial({color:0x775238});
  const aged=new MeshLambertMaterial({color:0x594131});
  const iron=new MeshLambertMaterial({color:0x343738});
  const linen=new MeshBasicMaterial({color:0xffcf87,toneMapped:false});
  function plank(x:number,y:number,z:number,w:number,h:number,d:number,m:Material){
    const b=new Mesh(new BoxGeometry(w,h,d),m);
    b.position.set(x,y,z);g.add(b);return b;
  }
  for(let i=0;i<3;i++)plank(0,0.43,i*.168-.168,2.5,.085,.162,i===1?aged:oak);
  for(const sign of [-1,1]){
    plank(sign*.95,.08,0,.18,.65,.45,aged);
    plank(sign*.95,.58,.23,.09,1.15,.09,iron).rotation.x=.12;
    for(const i of [-1,1])plank(sign*.95,.48,.16*i,.022,.01,.022,iron);
  }
  plank(0,.94,.26,2.43,.21,.08,oak).rotation.x=.12;
  for(const offset of [-.94,-.47,0,.47,.94])grid.add({x:shore.x+offset,z:shore.z,r:.28});
  const rng=mulberry32(748);
  const flame=new Mesh(new CylinderGeometry(.073,.095,.24,8),linen);
  const cap=new Mesh(new CylinderGeometry(.04,.13,.09,8),iron);
  const hook=new Mesh(new TorusGeometry(.085,.008,5,14),iron);
  const lit=new PointLight(0xffad55,1.35,3.5,2);
  const lantern=new Group();
  flame.position.y=.14;cap.position.y=.3;hook.position.y=.38;
  lantern.add(flame,cap,hook);
  lantern.position.set(-1,.48,-.02);
  lit.position.set(-1,.84,-.29);g.add(lantern,lit);
  const page=new MeshLambertMaterial({color:0xe5d1a8});
  for(const sign of [-1,1]){
    const book=plank(.79+sign*.092,.501,0,.18,.024,.252,page);
    book.rotation.z=sign*.088;
  }
  plank(.72,.52,0,.012,.011,.22,aged).rotation.y=-.29;
  // Slender seed heads on either side leave the view across the pond open.
  const stalk=new MeshLambertMaterial({color:0x747346});
  for(let i=0;i<34;i++){
    const x=(i%2?1:-1)*(1.7+rng()*1.65),z=-.3-rng()*1.2;
    const y=heightAt(shore.x+x,shore.z+z)-g.position.y;
    const h=.44+rng()*.57;
    plank(x,y+h/2-.06,z,.014,h,.014,stalk);
    plank(x,y+h-.04,z,.049,.17,.047,aged);
  }
  return g;
}

export const grove={x:-11.6,z:-8.1};
export function createGrove(){
  const root=new Group();
  root.name='pine-sanctuary';
  const wood=new MeshLambertMaterial({color:0x785135});
  const wax=new MeshLambertMaterial({color:0xeac897});
  const glow=new MeshBasicMaterial({color:0xffdc95,toneMapped:false});
  for(let i=-2;i<=2;i++){
    const x=grove.x-0.76+i*.28,z=grove.z-0.85-i*.28;
    const y=heightAt(x,z),h=.33+.12*Math.cos(i*2);
    const stump=new Mesh(new CylinderGeometry(.142,.17,h+.12,9),wood);
    stump.position.set(x,y+h/2-.06,z);
    const candle=new Mesh(new CylinderGeometry(.062,.062,.13,10),wax);
    candle.position.set(x,y+h+.065,z);
    const flame=new Mesh(new CylinderGeometry(.003,.021,.075,6),glow);
    flame.position.set(x,y+h+.166,z);
    root.add(stump,candle,flame);
  }
  const light=new PointLight(0xffa648,1.7,3.5);
  light.position.set(grove.x-.58,heightAt(grove.x,grove.z)+.8,grove.z-.58);
  root.add(light);
  return root;
}
