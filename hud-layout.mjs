// Layout in logical landscape CSS pixels, including rotated mobile screens.
// Keep touch targets readable as the inventory grows; use horizontal scrolling
// rather than squeezing acquired abilities into tiny buttons.
const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
export function powerLayout(w,h,count){
 const gap=7,nav=34,edge=clamp(h*.023,9,16);
 const keyW=Math.round(clamp(h*.22,72,94)),keyH=Math.round(clamp(h*.18,54,76));
 const maxW=Math.max(keyW,Math.floor(Math.min(w*.56,440,w-edge*2)));
 const fit=width=>Math.max(1,Math.floor((width+gap)/(keyW+gap)));
 const rows=count>Math.min(4,fit(maxW))&&h>=300?2:1;
 const colsNeeded=Math.max(1,Math.ceil(count/rows));
 const scrolling=colsNeeded>fit(maxW),visibleCols=Math.min(colsNeeded,fit(maxW-(scrolling?2*(nav+5):0)));
 return {keyW,keyH,rows,gap,visibleCols,scrolling,width:visibleCols*keyW+(visibleCols-1)*gap};
}
