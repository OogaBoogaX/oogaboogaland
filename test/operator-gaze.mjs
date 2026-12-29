// rule: Manual Flight turns the operator in place, including across the yaw
// seam. A late observer inherits the settled heading even directly overhead.
import assert from "node:assert/strict";
globalThis.window = globalThis;
await import("../src/js/math.js");
await import("../src/js/scene.js");
await import("../src/js/operator-gaze.js");
const actor = () => {
  const root = BL.scene.createNode(), head = BL.scene.createNode();
  Object.assign(root.position,{x:3,y:1,z:7});
  root.rotation.y = .2;
  head.position.y = .85;
  head.rotation.x = .11;
  head.rotation.y = -.25;
  return {root, parts:{head}};
};
for (const hz of [20,60,120]) {
  const body = actor(), other = actor(), gaze = BL.operatorGaze.create(), observer = BL.operatorGaze.create();
  const dt = 1/hz, lens = {x:3.1,y:4,z:4}, start = structuredClone(body.root.position);
  const step = () => {
    const yaw = body.root.rotation.y, pitch = body.parts.head.rotation.x;
    gaze.restore();
    assert.equal(body.root.rotation.y,.2);
    const before = {...lens};
    gaze.pose(body,lens,dt);
    assert.deepEqual(lens,before);
    assert.deepEqual(body.root.position,start);
    assert(Math.cos(gaze.yaw-yaw) >= Math.cos(5*dt)-1e-8);
    assert(Math.abs(gaze.pitch-pitch) <= 3*dt+1e-8);
  };
  for(let i=0;i<2*hz;i++) step();
  assert(Math.cos(gaze.yaw)<-.99 && gaze.pitch<-.4);
  lens.x=2.9;
  for(let i=0;i<hz;i++) { step(); assert(Math.cos(gaze.yaw)<-.99); }
  const held=gaze.yaw;
  lens.y=22; lens.z=7;
  for(let i=0;i<hz;i++) { lens.x=3+(i%2?.01:-.01); step(); }
  assert(Math.abs(gaze.yaw-held)<1e-7 && Math.abs(gaze.pitch+1.2)<.001);
  const sample = new Array(15).fill(0);
  sample[13]=Math.round(gaze.yaw*100); sample[14]=Math.round(gaze.pitch*100);
  observer.pose(other,lens,dt,sample);
  assert(Math.abs(other.root.rotation.y-held)<.006);
  assert.equal(other.parts.head.rotation.x,-1.2);
  lens.x=4; lens.y=1;
  for(let i=0;i<2*hz;i++) step();
  assert(Math.sin(gaze.yaw)>.99 && gaze.pitch>.4);
  gaze.clear(); observer.clear();
  for(const a of [body,other]) {
    assert.deepEqual([a.root.rotation.y,a.parts.head.rotation.x,a.parts.head.rotation.y],[.2,.11,-.25]);
    assert.deepEqual(a.root.position,start);
  }
}
