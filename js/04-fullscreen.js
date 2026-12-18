(()=>{
let pending=false;
function immersive(){
 if(pending||document.fullscreenElement||document.webkitFullscreenElement)return;
 const root=document.documentElement, request=root.requestFullscreen||root.webkitRequestFullscreen;
 if(!request)return;
 pending=true;
 try{Promise.resolve(request.call(root)).then(()=>{if(document.fullscreenElement||document.webkitFullscreenElement){try{Promise.resolve(screen.orientation?.lock?.('landscape')).catch(()=>{});}catch(_){}}}).catch(()=>{}).finally(()=>{pending=false;});}catch(_){pending=false;}
}
// Click is a trusted activation on mobile; do not consume gameplay pointer events.
document.addEventListener('click',immersive,{capture:true});
for(const type of ['gesturestart','gesturechange','gestureend'])document.addEventListener(type,e=>{if(e.cancelable)e.preventDefault();},{passive:false});
document.addEventListener('wheel',e=>{if(e.ctrlKey&&e.cancelable)e.preventDefault();},{passive:false});
document.addEventListener('dblclick',e=>{if(!e.target.closest('input,textarea')&&e.cancelable)e.preventDefault();},{passive:false});
})();
