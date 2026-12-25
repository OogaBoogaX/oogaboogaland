// rule: the broadcast lens respects a moving 3D range and never chases forever or crosses a blocked segment.
import assert from "node:assert/strict";
globalThis.window = globalThis;
await import("../src/js/math.js");
await import("../src/js/scene.js");
await import("../src/js/broadcast-flight.js");
const F = BL.broadcastFlight, host = {x:0,y:0,z:0}, clear = () => true;
for (const hz of [20,30,60,120]) {
  const flight = F.create(), p = flight.camera.position, dt = 1/hz;
  Object.assign(p,host);
  for (let i=0;i<hz*10;i++) {
    flight.fly(dt,host,clear,[0,0,1,0,0,0]);
    assert(flight.valid(host,clear));
  }
  assert(p.y > 54.99 && p.y <= 55);
  flight.fly(dt,host,clear,[1,0,1,1,1,1]);
  assert(p.x > 0 && flight.camera.pitch > 0 && flight.camera.yaw > 0);
  assert(!flight.valid({x:0,y:-1,z:0},clear));
  for (let i=0;i<hz;i++) flight.fly(dt,host,clear,[0,0,-1,0,0,0]);
  assert(p.y < 52);
  const view = F.lens();
  flight.reset();
  let done = false;
  for (let i=0;i<4*hz && !done;i++) {
    view.position.x = Math.sin(i*dt)*3;
    done = flight.follow(dt,host,clear,view);
  }
  assert(done && flight.fade === 1);
  flight.reset();
  const start = {...p};
  for (let i=0;i<hz;i++) flight.follow(dt,host,(a,b) => a === b,view);
  assert.deepEqual(p,start);
  assert.equal(flight.fade,1);
  flight.reset();
  F.read(flight.camera,view);
  p.z += 4;
  for (let i=0;i<3*hz;i++) {
    if (flight.follow(dt,host,clear,view)) break;
    assert(p.z >= view.position.z);
  }
  assert(flight.fade === 0 && F.distance(p,view.position) < .02);
}
