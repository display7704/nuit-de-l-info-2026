const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const smooth = x => { x = clamp(x, 0, 1); return x*x*(3-2*x); };
const nearestAngle = (angle, anchor) => anchor + Math.atan2(Math.sin(angle-anchor),Math.cos(angle-anchor));

// A short acceleration ramp, a steady walking speed and a matching braking ramp.
// The integral of the velocity gives the same distance at any display refresh rate.
function walkProgress(t, ramp) {
  const edge = u => ramp * (u - Math.sin(Math.PI * u) / Math.PI) / 2;
  if (t < ramp) return edge(t/ramp) / (1-ramp);
  if (t > 1-ramp) return 1 - edge((1-t)/ramp) / (1-ramp);
  return (t-ramp/2) / (1-ramp);
}

export function approachVelocity(previous, target, dt) {
  const rate = target === 0 ? 17 : 13;
  const blend = -Math.expm1(-rate*dt);
  const next = previous + (target-previous)*blend;
  return {velocity:Math.abs(next-target)<.002 ? target : next,
    distance:target*dt + (previous-target)*blend/rate};
}

// Sample a continuous, unwrapped heading once when a walk starts. A camera
// crossing ±π keeps turning in the same direction. Short corners are anticipated.
export function planWalk(path, startYaw, startPitch, endYaw, endPitch) {
  const length = path?.getLength() ?? 0;
  const count = Math.max(2, Math.ceil(length/.25));
  const headings = new Float64Array(count+1);
  let tangent = startYaw;
  for (let i=0; i<=count; i++) {
    if (length>.01 && i<count) {
      const t=i/count, here=path.getPoint(t), ahead=path.getPoint(Math.min(1,t+1.6/length));
      if (Math.hypot(ahead.x-here.x,ahead.z-here.z)>.001) {
        tangent=nearestAngle(Math.atan2(ahead.x-here.x,here.z-ahead.z),tangent);
      }
    }
    headings[i]=tangent;
  }
  const destination=nearestAngle(endYaw,headings[Math.round(.6*count)]);
  const durationForDistance=length/4.2+.48;
  const elapsedAt=new Float64Array(count+1);
  for (let i=0;i<=count;i++) {
    const t=i/count;
    const walking=startYaw+(headings[i]-startYaw)*smooth(t/.32);
    headings[i]=walking+(destination-walking)*smooth((t-.18)/.77);
    if (i) {
      // Allow enough time for both translation and rotation at every part of a bend.
      const turnTime=Math.abs(headings[i]-headings[i-1])/1.85;
      elapsedAt[i]=elapsedAt[i-1]+Math.max(durationForDistance/count,turnTime);
    }
  }
  const travelTime=elapsedAt[count];
  const duration=travelTime+Math.min(.4, travelTime*.32);
  const ramp=(duration-travelTime)/duration;
  function sample(elapsed, position) {
    const time=travelTime*walkProgress(clamp(elapsed/duration,0,1),ramp);
    let low=0, high=count;
    while (high-low>1) {
      const mid=(low+high)>>>1;
      if (elapsedAt[mid]<=time) low=mid; else high=mid;
    }
    const mix=clamp((time-elapsedAt[low])/(elapsedAt[high]-elapsedAt[low]),0,1);
    const progress=(low+mix)/count;
    if (path && length>.01) path.getPoint(progress,position);
    return {yaw:headings[low]+(headings[high]-headings[low])*mix,
      pitch:startPitch+(endPitch-startPitch)*smooth(progress)};
  }
  return {duration,sample};
}
