// A separate visual playlist for match intervals. Never alters the encoder,
// audio source, or YouTube session. Advertiser videos remain rehearsal-only.
export const CAST_SHOWCASE_INTERVAL=30000;
export function showcaseSlot(rows,startedAt,now=Date.now()){
 if(!Array.isArray(rows)||!rows.length)return null;
 const index=Math.floor(Math.max(0,now-(Number(startedAt)||now))/CAST_SHOWCASE_INTERVAL);
 return {row:rows[index%rows.length],index};
}
export function showcasePlaylist(images=[],videos=[],{rehearsal=false}={}){
 const stills=images.filter(r=>r?.image).map(r=>({...r,kind:'image'}));
 const clips=videos.filter(r=>r?.url&&(rehearsal||r.clubContent===true)).map(r=>({...r,kind:'video'}));
 // Alternate visual acknowledgements and eligible club videos wherever possible.
 const result=[];for(let i=0;i<Math.max(stills.length,clips.length);i++){if(stills[i])result.push(stills[i]);if(clips[i])result.push(clips[i])}
 return result;
}
