'use strict';
(function(){
  const root = document.getElementById('rfIntro');
  if(!root) return;
  const brand = root.querySelector('.rfIntroBrand');
  const title = root.querySelector('.rfIntroTitle');
  const press = root.querySelector('.rfIntroPress');
  const black = root.querySelector('.rfIntroBlack');
  let state = 'brand';

  // Phase 1: fade in HOANG KHAI on full black screen (~0.55s), hold ~2.0s, then fade to title screen
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if(brand) brand.classList.add('show');
    });
  });

  setTimeout(() => {
    if(state !== 'brand') return;
    state = 'title';
    if(brand) brand.classList.remove('show');
    setTimeout(() => {
      if(title) title.classList.add('show');
    }, 380);
  }, 2550);

  function startGame(){
    if(state !== 'title') return;
    state = 'exiting';
    try{ if(typeof enableAudio === 'function') enableAudio(); }catch(e){}
    // Fade to pure black, then hide title & fade black away revealing main menu
    if(black) black.classList.add('show');
    setTimeout(() => {
      if(title) title.classList.remove('show');
      if(brand) brand.style.display = 'none';
      if(title) title.style.display = 'none';
      root.style.background = 'transparent';
      if(black) black.classList.remove('show');
      setTimeout(() => {
        root.remove();
        try{ if(typeof window.__rfAfterIntro==='function') window.__rfAfterIntro(); }catch(_){}
        try{
          const rf=document.getElementById('rf');
          if(rf && !rf.children.length && !rf.innerHTML.trim() && window.__rfShowErr){
            window.__rfShowErr('Menu chính (#rf) trống sau khi tắt màn hình Title.\nHãy chụp màn hình này gửi Khải/mình để kiểm tra.');
          }
        }catch(_){}
      }, 540);
    }, 460);
  }

  if(press){
    press.addEventListener('click', startGame);
  }
})();
