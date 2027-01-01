// Shared, device-independent coordinate transforms and radial analog stick.
export function stagePoint(clientX,clientY,rect,rotated){
 return rotated?{x:clientY-rect.top,y:rect.right-clientX}:{x:clientX-rect.left,y:clientY-rect.top};
}
export function stickVector(x,y,radius,deadzone=.09){
 const d=Math.hypot(x,y),n=Math.min(1,d/Math.max(1,radius));
 if(d===0||n<=deadzone)return {x:0,y:0,visualX:x,visualY:y};
 const value=(n-deadzone)/(1-deadzone);
 return {x:x/d*value,y:y/d*value,visualX:x/d*n*radius,visualY:y/d*n*radius};
}
export function cameraDelta(dx,dy,width,height,sensitivity=1){
 // Same thumb travel relative to screen height gives the same angular change.
 const gain=1.7/Math.max(240,Math.min(width,height))*sensitivity;
 return {yaw:dx*gain,pitch:dy*gain*.88};
}
