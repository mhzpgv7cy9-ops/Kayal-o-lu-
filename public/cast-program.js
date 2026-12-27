// The selected program never silently displays an unavailable camera as live.
export const CAST_CAMERA_SLOTS=Object.freeze([1,2,3,4]);
export function cameraSlot(value){const n=Number(value);return CAST_CAMERA_SLOTS.includes(n)?n:1}
export function selectProgramCamera(current,available,requested=null){
 const ready=CAST_CAMERA_SLOTS.filter(n=>available.includes(n));
 if(requested!==null&&ready.includes(requested))return requested;
 if(ready.includes(current))return current;
 return ready[0]||0;
}
export function sourceReady(video){return !!(video?.srcObject?.getVideoTracks?.().some(t=>t.readyState==='live'&&!t.muted)&&video.readyState>=2&&video.videoWidth&&video.videoHeight)}
export function drawCleanCamera(canvas,video){
 if(!sourceReady(video))return false;
 const c=canvas.getContext('2d');if(!c)return false;
 const f=Math.min(canvas.width/video.videoWidth,canvas.height/video.videoHeight),w=video.videoWidth*f,h=video.videoHeight*f;
 c.fillStyle='#15171a';c.fillRect(0,0,canvas.width,canvas.height);c.drawImage(video,(canvas.width-w)/2,(canvas.height-h)/2,w,h);return true
}
