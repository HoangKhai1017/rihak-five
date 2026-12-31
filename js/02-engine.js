'use strict';
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const direction=(x,z)=>{let d=Math.hypot(x,z)||1;return [x/d,z/d];};
const ability=(p,k)=>clamp((p.attr?.[k]??80)*(p.rfSuperSubActive?1.05:1)*(0.82+0.18*(p.energy??1)),40,130);
const rfTacklingMachineVal=p=>clamp(((ability(p,"defensive_awareness")+ability(p,"aggressive")+ability(p,"sliding_tackle")+ability(p,"interceptions")+ability(p,"strength"))/5-40)/90,0,1);
const rfAirPick=(m,p)=>{if(!p)return null;const hasAH=rfSkill(p,"Airline Heading"),hasAT=rfSkill(p,"Accurate Touch");if(hasAH&&hasAT){if(p.rfAirPickKick!==m.lastKick){p.rfAirPickKick=m.lastKick;p.rfAirPick=Math.random()<.5?"Airline Heading":"Accurate Touch";}return p.rfAirPick;}return hasAH?"Airline Heading":hasAT?"Accurate Touch":null;};
const rfIsDefGK=p=>p?.rfActiveStyle==="Defensive GK";
const rfIsOffGK=p=>p?.role===0&&p?.rfActiveStyle!=="Defensive GK";
const factor=(p,k)=>{const v=ability(p,k);return (v<=110?v:110+(v-110)*.65)/80;};
const rfTurnAngle=(f,a)=>a&&Math.hypot(...a)>.15?Math.acos(clamp(direction(...f)[0]*direction(...a)[0]+direction(...f)[1]*direction(...a)[1],-1,1)):0;
const rfHard=(f,a)=>clamp((rfTurnAngle(f,a)-Math.PI/4)/(Math.PI*3/4),0,1);
const rfFirstTouchError=(p,aim,shot)=>{const r=p.rfReceive;if(!r)return 0;const angle=rfTurnAngle(r.facing,aim)*180/Math.PI;const bands=shot?[.05,.15,.30,.45]:[.03,.10,.20,.30];const penalty=(rfSkill(p,"Accurate Touch")?.22:1)*bands[angle<45?0:angle<90?1:angle<135?2:3];const control=(ability(p,"ball_control")+ability(p,"balance")+ability(p,"agility"))/3;const skill=ability(p,shot?"finishing":"short_passing");return penalty*clamp(1+(80-control)/180+(80-skill)/180,.75,1.4)+clamp(r.speed/45,0,.7)*(rfSkill(p,"Accurate Touch")?.035:.10);};
const rfTurnPlan=(p,aim,stance)=>!p.holding&&aim&&Math.max(rfTurnAngle([p.fx,p.fz],aim),rfTurnAngle(stance||[p.fx,p.fz],aim))>Math.PI/3?direction(...aim):null;
const rfTurnStep=(p,a,dt)=>{const old=Math.atan2(p.fz,p.fx),goal=Math.atan2(a[1],a[0]),d=Math.atan2(Math.sin(goal-old),Math.cos(goal-old)),v=old+clamp(d,-32*dt,32*dt);p.fx=Math.cos(v);p.fz=Math.sin(v);};
function rfBikeDuration(p){return .88-.40*clamp((ability(p,"agility")-40)/90,0,1);}
function rfBikeFoot(p,u){const w=Math.sin(Math.PI*clamp(u,0,1)),a=2.3*w,tilt=-Math.PI*.55*w,lf=rfLegFactor(p),hip=.92+.85*(lf-1),ly=lf*(-.43*Math.cos(a)-.42*Math.cos(a-.35))-.015,lz=lf*(.43*Math.sin(a)+.42*Math.sin(a-.35))+.075,xx=(p.shotFoot||1)*.135*(p.widthScale||1),zz=(ly*Math.sin(tilt)+lz*Math.cos(tilt))*(p.widthScale||1);return {x:p.x-p.fz*xx+p.fx*zz,z:p.z+p.fx*xx+p.fz*zz,y:(hip+ly*Math.cos(tilt)-lz*Math.sin(tilt)+.65*w)*(p.heightScale||1)};}
function rfBikePlan(p,b){const duration=rfBikeDuration(p),f=direction(p.x-21*(1-2*p.team),p.z),ghost={...p,fx:f[0],fz:f[1],shotFoot:/left/i.test(p.rf?.d?.[5]||'')?-1:1},foot=rfBikeFoot(ghost,.5),h=foot.y-.20625,disc=b.vy*b.vy+19.6*(b.y-h);if(disc<0)return null;const t=(b.vy+Math.sqrt(disc))/9.8;if(t<.025||t>3)return null;const drag=(1-Math.exp(-.32*t))/.32;return {t,duration,f,shotFoot:ghost.shotFoot,x:b.x+b.vx*drag-(foot.x-p.x),z:b.z+b.vz*drag-(foot.z-p.z)};}
class Match{
  eligible(){return this.players.filter(p=>!p.rfRedUntil);}
  releaseRed(p){p.rfRedUntil=0;p.rfYellows=0;p.x=clamp(p.x,-19,19);p.z=10.8;p.speed=0;p.delay=0;p.animTime=0;}
  discipline(dt){for(const p of this.players){if(!p.rfRedUntil)continue;if(this.left<=p.rfRedUntil-0.001||this.left<=0){this.releaseRed(p);continue;}p.z=13.5;p.speed=0;p.energy=Math.min(1,(p.energy??1)+dt*.012*factor(p,"stamina"));const f=direction(this.ball.x-p.x,this.ball.z-p.z);p.fx=f[0];p.fz=f[1];}if(this.active?.rfRedUntil)this.active=this.eligible().find(p=>!p.team&&p.role)||this.eligible().find(p=>!p.team);}

  tactical(p,attacking){const s=1-2*p.team,f=p.rfForm??0,i=p.role-1,b=this.ball;let slots;
    if(f===0){const diamond=[[-12,0],[-3,-8],[-3,8],[7,0]],order=[0,1,3,2],phase=attacking?Math.floor(this.t/7)%4:0;slots=order.map((_,j)=>diamond[order[(order.indexOf(j)+phase)%4]]);}
    else if(f===1)slots=attacking?[[-11,-5],[-3,6],[7,-3],[-2,-7]]:[[-17,-7],[-17,7],[-6,-8],[-6,8]];
    else if(f===2)slots=attacking?[[-4,-9],[-4,9],[9,-5],[9,5]]:[[-18,-7],[-18,7],[-7,-2],[2,5]];
    else if(f===4){slots=attacking?[[-15,-8],[-5,0],[-15,8],[8,0]]:[[-17,-9],[-17,0],[-17,9],[4,0]];}
    else slots=[[-12,-7],[-12,7],[6,-6],[6,6]];
    const a=slots[i],shift=clamp(b.x*s*.42,-8,10);return {x:clamp(a[0]*.70+shift*.70,-17,17)*s,z:clamp(a[1]*.70*s+b.z*.14,-10,10)};
  }

  styleTarget(p,attacking,q){
    const s=1-2*p.team,b=this.ball,bx=b.x*s,style=p.rfActiveStyle||'',aaVal=ability(p,'attacking_awareness'),daVal=ability(p,'defensive_awareness'),aaNorm=clamp((aaVal-45)/55,0,1),daNorm=clamp((daVal-45)/55,0,1),awNorm=attacking?aaNorm:daNorm,base=p.base[1],mates=this.eligible().filter(o=>o.team===p.team&&o!==p&&o.role),opps=this.eligible().filter(o=>o.team!==p.team&&o.role);
    let side=Math.sign(base)||((p.rfRole==='ALA Left')?-1:(p.id%2?-1:1));side*=s;
    const tps=this.rfTeamStyle(p.team);
    // 1. Base tactical target driven purely by Team Playstyle (formations no longer dictate AI movement)
    let tpX=bx,tpZ=b.z*0.5;
    if(tps==='possession'){
      if(attacking){
        const _sh=Math.sin((this.t||0)*0.85+p.role*1.57)*1.2;
        if(p.role===1){tpX=clamp(bx-5.2,-16.8,11.5);tpZ=clamp(b.z*0.45-side*1.4+_sh*0.6,-7.5,7.5);}
        else if(p.role===2){tpX=clamp(bx+0.6+_sh*0.7,-12.5,16.0);tpZ=clamp(b.z-5.8,-9.5,8.0);}
        else if(p.role===3){tpX=clamp(bx+1.4-_sh*0.7,-12.5,16.5);tpZ=clamp(b.z+5.8,-8.0,9.5);}
        else{tpX=clamp(bx+6.4,-6.0,17.8);tpZ=clamp(b.z*0.55+_sh*1.4,-6.8,6.8);}
      }else{
        tpX=clamp(bx-2.8,-17.5,3.5);
        tpZ=clamp(b.z*0.65+side*2.6,-8.8,8.8);
      }
    }else if(tps==='quickcounter'){
      if(attacking){
        tpX=clamp(bx+(p.role===1?4.5:10.2),-5.0,19.0);
        tpZ=clamp(side*5.2+b.z*0.25,-9.8,9.8);
      }else{
        tpX=clamp(bx-9.2,-19.4,-3.5);
        tpZ=clamp(b.z*0.40+side*1.8,-7.2,7.2);
      }
    }else if(tps==='highpress'){
      if(attacking){
        tpX=clamp(bx+4.8,-4.0,18.8);
        tpZ=clamp(b.z*0.72+side*2.6,-9.4,9.4);
      }else{
        tpX=clamp(bx+4.8,-7.5,16.8);
        tpZ=clamp(b.z*0.85+side*1.5,-9.8,9.8);
      }
    }else if(tps==='wingrotation'){
      const _rot=Math.sin((this.t||0)*1.05+p.role*1.57);
      const _ballWing=Math.sign(b.z||side)||1;
      if(attacking){
        if(p.role===1){tpX=clamp(bx-3.8,-15.5,13.0);tpZ=clamp(b.z*0.68,-7.2,7.2);}
        else if(p.role===2){tpX=clamp(bx+3.2+(_rot>0?3.6:-1.2),-8.5,18.2);tpZ=clamp(-9.2+(_rot*1.0),-10.4,-6.8);}
        else if(p.role===3){tpX=clamp(bx+3.2+(_rot<0?3.6:-1.2),-8.5,18.2);tpZ=clamp(9.2+(_rot*1.0),6.8,10.4);}
        else{tpX=clamp(bx+6.8,-3.0,18.8);tpZ=clamp(_ballWing*6.8+_rot*1.4,-10.0,10.0);}
      }else{
        tpX=clamp(bx-2.6,-17.5,3.5);
        tpZ=clamp(b.z*0.52+side*5.2,-9.8,9.8);
      }
    }else if(tps==='pivottarget'){
      if(attacking){
        if(p.role===4){tpX=clamp(bx+9.2,6.5,19.0);tpZ=clamp(b.z*0.18,-2.4,2.4);}
        else{tpX=clamp(bx+(p.role===1?-4.8:3.6),-15.2,17.2);tpZ=clamp(b.z*0.35+side*2.2,-5.0,5.0);}
      }else{
        tpX=clamp(p.role===4?bx+2.5:bx-4.2,-18.4,6.5);
        tpZ=clamp(p.role===4?b.z*0.2:b.z*0.48,-6.8,6.8);
      }
    }
    // 2. Player Playstyle target (ONLY active when player is in a position matching their playstyle)
    let x=tpX,z=tpZ,hasStyle=false;
    const other=mates.find(o=>o.rfActiveStyle?.includes('Winger')&&Math.sign(o.base[1])!==Math.sign(base));
    let px=tpX,pz=tpZ;
    switch(style){
      case 'Walling Target':
        hasStyle=true;
        if(attacking){px=clamp(bx+4.5,-1,15.5);pz=clamp(b.z*.26+(bx>10?side*1.8:0),-4.6,4.6);}
        else{px=clamp(bx+5,-7,8);pz=b.z*.30;}
        break;
      case 'Goal Hunter':
        hasStyle=true;
        if(attacking){const lastDef=opps.length?Math.max(...opps.map(o=>o.x*s)):bx+5;px=clamp(Math.max(bx+6.8,lastDef+.8),3.5,18.4);pz=clamp(Math.abs(b.z)>2.5?-Math.sign(b.z)*2.9:b.z*.22,-6.5,6.5);}
        else{px=clamp(bx+6,-5,12);pz=b.z*.25;}
        break;
      case 'Beast in Box':
        hasStyle=true;px=attacking?clamp(bx+10,10,19):clamp(bx+10,7,15);pz=b.z*.12;break;
      case 'Cling Winger':
        hasStyle=true;px=attacking?clamp(bx+5,-3,17):clamp(bx-5,-18,2);pz=attacking?side*9.6:clamp(b.z*.45+side*3.2,-8,8);break;
      case 'Target Winger':
        hasStyle=true;
        if(attacking){const oppFlank=b.z*side<-2.0;px=clamp(bx+(oppFlank?8.0:5.5),5,17.8);pz=oppFlank?side*2.6:side*7.8;}
        else{px=clamp(bx+9,5,15);pz=side*9.2;}
        break;
      case 'Flexible Winger':
        hasStyle=true;if(other&&(other.z*side>2||Math.abs(other.z)<2&&other.x*s>bx+4))side=-side;px=attacking?clamp(bx+4,-4,16):clamp(bx-4,-17,4);pz=side*8.7;break;
      case 'Build Up':
        hasStyle=true;px=clamp(bx-(attacking?8.5:10.5),-18,-4);
        {const oppSide=Math.abs(b.z)>1.8?-Math.sign(b.z)*Math.min(5.8,Math.abs(b.z)*.75):base*s*.55;pz=clamp(oppSide,-7.0,7.0);const back=mates.find(o=>o.rfRole==='FIXO');if(back&&back.x*s>px+4)pz=clamp(-back.z*.65,-7,7);}
        break;
      case 'Flexible Back':
        hasStyle=true;px=attacking?clamp(bx-5,-12,5):clamp(bx-9.5,-18,-4.5);pz=attacking?base*s*.55+b.z*.15:clamp(b.z*.42+base*s*.25,-6.2,6.2);break;
      case 'The Destroyer':
        hasStyle=true;
        if(attacking){
          // Hold deep defensive anchor when team attacks
          px=clamp(bx-8.2,-18.5,-3.5);
          pz=clamp(b.z*.38+base*s*.25,-6.2,6.2);
        }else if(bx<-2.5){
          // Opponent advancing toward box -> step up aggressively into passing/shooting lane
          px=clamp(bx-1.8,-16.8,-3.5);
          pz=clamp(b.z*.72,-5.8,5.8);
        }else{
          // Reset cleanly back to defensive base
          px=-12.5;
          pz=clamp(base*s*.55,-5.5,5.5);
        }
        break;
    }
    // Synergy: matching Player Playstyle blends with Team Playstyle; mismatched slot follows Team Playstyle 100%
    if(hasStyle){const _tw=(style==='The Destroyer'&&!attacking&&bx<-2.5)?0.35:0.62;x=tpX*_tw+px*(1-_tw);z=tpZ*_tw+pz*(1-_tw);}
    // Smart Running: slip behind defensive line & hunt through-ball gaps continuously
    if(attacking&&rfSkill(p,'Smart Running')&&this.owner&&this.owner!==p){
      const oppOut=this.eligible().filter(o=>o.team!==p.team&&o.role);
      const lastDefX=oppOut.length?Math.max(...oppOut.map(o=>o.x*s)):bx+4;
      const targetX=clamp(Math.max(bx+5.5,lastDefX+2.0),2,18.2);
      const lanes=[-8.2,-4.0,0,4.0,8.2];
      const phaseShift=(Math.floor((this.t+p.id*1.3)/1.8)%2?1:-1)*1.4;
      let bestZ=z,bestGap=-1;
      for(const lz of lanes){
        const candZ=clamp(lz+phaseShift,-9.8,9.8);
        const minOpp=oppOut.length?Math.min(...oppOut.map(o=>Math.hypot(o.x*s-targetX,o.z-candZ))):10;
        const score=minOpp-(Math.abs(candZ-p.z)*.08);
        if(score>bestGap){bestGap=score;bestZ=candZ;}
      }
      x=x*.22+targetX*.78;z=z*.22+bestZ*.78;
      if(this.t>=(p.rfSrFlashAt||0)){p.rfSrFlashAt=this.t+5.5;rfSkillFlash(p,'Smart Running');}
    }
    // Attacking Awareness: higher AA drives forward runs and offensive participation (Destroyer stays disciplined)
    if(attacking&&p.role&&this.owner&&this.owner!==p&&this.owner.team===p.team&&style!=='The Destroyer'){
      const push=(aaNorm-0.42)*4.6;if(Math.abs(push)>0.15)x=clamp(x+push,-16.5,18.0);
      if(opps.length){
        const near=opps.slice().sort((a,b)=>Math.hypot(a.x*s-x,a.z-z)-Math.hypot(b.x*s-x,b.z-z))[0];
        if(near&&Math.hypot(near.x*s-x,near.z-z)<2.6){
          const awayZ=z>=near.z?1:-1;
          const openShift=tps==='possession'?1.8:style==='Walling Target'?1.1:style==='Build Up'?1.5:/Winger/.test(style)?1.9:1.6;
          z=clamp(z+awayZ*openShift,-9.8,9.8);
          if(style==='Goal Hunter'||style==='Target Winger')x=clamp(x+1.1,-16.5,18.2);
        }
      }
    }
    const keeper=this.eligible().find(o=>o.team!==p.team&&!o.role), carrier=this.owner;
    let reservedPost=null;
    if(attacking&&carrier&&carrier!==p&&carrier.team===p.team&&carrier.x*s>11.5&&Math.abs(carrier.z)>2.6&&style!=='The Destroyer'&&(/Goal Hunter|Beast in Box|Target Winger/.test(style)||aaVal>=72)){
      const target={x:18.2*s,z:-Math.sign(carrier.z)*2.5};
      const team=this.eligible().filter(o=>o.team===p.team&&o!==carrier&&o.role&&!o.fallLeft&&!o.fakeStun);
      const pivots=team.filter(o=>/Goal Hunter|Beast in Box|Target Winger/.test(o.rfActiveStyle||'')||(o.attr?.attacking_awareness??68)>=72);
      const occupied=team.some(o=>!pivots.includes(o)&&(distance(o,target)<2.4||distance({x:o.x+(o.fx||0)*(o.speed||0)*.45,z:o.z+(o.fz||0)*(o.speed||0)*.45},target)<2.4));
      const key=carrier.id+':'+Math.sign(carrier.z);this.rfPostAssignments ||= {};
      let assignment=this.rfPostAssignments[p.team];
      if(!assignment||assignment.key!==key||!pivots.some(o=>o.id===assignment.id)||this.t-assignment.at>1.2){const ranked=pivots.slice().sort((a,b)=>(distance(a,target)-((a.attr?.attacking_awareness??68)-65)*0.12)-(distance(b,target)-((b.attr?.attacking_awareness??68)-65)*0.12)||a.id-b.id);assignment=this.rfPostAssignments[p.team]={key,id:ranked[0]?.id,at:this.t};}
      if(!occupied&&assignment.id===p.id&&(!keeper||distance(target,keeper)>1.6))return target;
      reservedPost=target;x=14.5;z=-Math.sign(carrier.z)*.4;
    }
    // Dynamic position-cover rotation (Attacking Awareness when attacking, Defensive Awareness when defending)
    let _isCovering=false;
    if(p.role&&!reservedPost&&mates.length){
      const _vacThresh=attacking?(5.8-1.8*aaNorm):(5.5-1.9*daNorm);
      const _anchorOf=(o)=>{const _sh=clamp(bx*0.42,-8,10);return {x:clamp((o.base?.[0]??0)*0.68+_sh*0.72,-17.5,17.5),z:clamp((o.base?.[1]??0)*0.72*s+b.z*0.18,-9.8,9.8)};};
      let _bestSlot=null,_bestSlotGap=Infinity;
      for(const _m of mates){
        if(!_m.base||_m===carrier)continue;
        const _an=_anchorOf(_m);
        const _mDist=Math.hypot(_m.x*s-_an.x,_m.z-_an.z);
        if(_mDist<_vacThresh)continue;
        const _alreadyCovered=mates.some(o=>o!==_m&&Math.hypot(o.x*s-_an.x,o.z-_an.z)<3.1);
        if(_alreadyCovered)continue;
        const _myD=Math.hypot(p.x*s-_an.x,p.z-_an.z);
        const _nearestOther=mates.some(o=>o!==_m&&o!==carrier&&Math.hypot(o.x*s-_an.x,o.z-_an.z)+0.35<_myD);
        if(_nearestOther)continue;
        if(_myD<_bestSlotGap){_bestSlotGap=_myD;_bestSlot=_an;}
      }
      if(_bestSlot){
        const _cw=attacking?(0.42+0.46*aaNorm):(0.48+0.46*daNorm);
        x=x*(1-_cw)+_bestSlot.x*_cw;
        z=z*(1-_cw)+_bestSlot.z*_cw;
        _isCovering=true;
      }
    }
    // Continuous active off-ball movement weave so teammates never stand frozen
    if(p.role&&(!carrier||carrier!==p)){
      const _ph=(this.t||0)*(attacking?1.25+0.45*aaNorm:1.05+0.35*daNorm)+(p.id||0)*1.91;
      const _amp=(_isCovering?0.45:0.95)+(attacking?0.70*aaNorm:0.45*daNorm);
      x=clamp(x+Math.cos(_ph)*_amp*(attacking?1.0:0.55),-17.8,18.2);
      z=clamp(z+Math.sin(_ph*1.15)*_amp,-10.1,10.1);
    }
    const lane=(a)=>{const dx=a.x-b.x,dz=a.z-b.z;return Math.min(4,...opps.map(o=>{const k=clamp(((o.x-b.x)*dx+(o.z-b.z)*dz)/(dx*dx+dz*dz||1),0,1);return distance(o,{x:b.x+k*dx,z:b.z+k*dz});}));};
    let best=null,score=-Infinity;
    for(const dx of [-4,-2,0,2,4])for(const dz of [-4,-2,0,2,4]){
      const a={x:clamp((x+dx)*s,-19,attacking?17.5:19),z:clamp(z+dz,-10.5,10.5)};
      if(attacking&&keeper&&distance(a,keeper)<3.4)continue;
      if(reservedPost&&distance(a,reservedPost)<3.2)continue;
      const sepNow=Math.min(8,...mates.map(o=>distance(o,a)));
      const sepProj=Math.min(8,...mates.map(o=>distance({x:o.x+(o.fx||0)*(o.speed||0)*0.42,z:o.z+(o.fz||0)*(o.speed||0)*0.42},a)));
      const sep=Math.min(sepNow,sepProj);
      const space=Math.min(8,...opps.map(o=>distance(o,a)));
      let v=-Math.hypot(dx,dz)*.65+Math.min(sep,4.5)*2.1+Math.min(space,5)*(attacking?1.15:.65)-distance(p,a)*.10;
      const _minSep=3.6+awNorm*1.1;if(sep<2.7)v-=5.6;else if(sep<_minSep)v-=2.2;
      if(attacking){if(reservedPost)v+=Math.max(0,5-Math.abs(a.x*s-14.5))*.8;v+=lane(a)*(.85+(p.team?this.difficulty*.45:0)+aaNorm*0.75);if(carrier&&carrier!==p){v+=Math.min(space,5)*(aaNorm*0.55);if(aaNorm>0.55&&a.x*s>bx+2)v+=Math.min(2.2,(a.x*s-bx)*0.14*(aaNorm-0.55));}if(rfSkill(p,'Smart Running')&&carrier&&carrier!==p){const oppOut=this.eligible().filter(o=>o.team!==p.team&&o.role);const lastDefX=oppOut.length?Math.max(...oppOut.map(o=>o.x*s)):0;if(a.x*s>lastDefX+.6)v+=2.6;v+=lane(a)*1.15;} if(carrier&&carrier!==p&&distance(a,carrier)<(tps==='possession'?2.0:2.8))v-=5;
        if(tps==='possession'&&carrier&&carrier!==p){const _dc=distance(a,carrier);if(_dc<4.2)v-=6.5;else if(_dc<=9.0)v+=2.6;else if(_dc>12.0)v-=2.0;if(sep<4.5)v-=4.5;}else if(tps==='quickcounter'&&a.x*s>bx+2.5)v+=2.8;else if(tps==='wingrotation'){if(Math.abs(a.z)>6.8)v+=4.2;else if(p.role!==1&&Math.abs(a.z)<3.2)v-=2.8;}else if(tps==='pivottarget'&&p.role===4&&Math.abs(a.z)<3.0&&a.x*s>bx+3)v+=3.0;
        if(/Goal Hunter|Beast in Box|Target Winger/.test(style)){v+=Math.min(space,5)*.65-Math.abs(21-a.x*s-5.5)*.35-Math.max(0,Math.abs(a.z)-6)*.5;}
        if(style==='Walling Target'&&bx>9)v+=Math.min(3,space)*.3;
      }else if(/Build Up|Flexible Back|The Destroyer/.test(style)){v-=Math.abs(a.z-b.z*.45)*.25;}
      if(v>score){score=v;best=a;}
    }return best||{x:clamp(x,-17,17)*s,z:clamp(z,-10,10)};
  }
  constructor(event=()=>{}){this.event=event;this.difficulty=0;this.teamPlaystyles=['possession','possession'];this.reset();}
  rfTeamStyle(team){return this.teamPlaystyles?.[team]||'possession';}
  get bot(){return [{reaction:3.2,skill:.12,risk:.025,error:3.0},{reaction:1.45,skill:.34,risk:.14,error:1.55},{reaction:.68,skill:.66,risk:.36,error:.68},{reaction:.16,skill:.94,risk:.62,error:.09}][this.difficulty]||{reaction:1,skill:.48,risk:.25,error:1};}
  reset(){this.celebration=null;this.history=[];this.periodPending=false;this.skillActive=null;this.advantage=null;this.score=[0,0];this.scorers=[];this.halfDone=false;this.left=300;this.ended=false;this.stats={shots:[0,0],shotsOnTarget:[0,0],passes:[0,0],passesCompleted:[0,0],saves:[0,0],steals:[0,0],slides:[0,0],fouls:[0,0],possTime:[0,0]};this.pStats={};this.matchYellows=new Map();this.autoPlayer=false;this.t=0;this.rfUsedSuperSub=new Set();this.rfLastLostAt=[-99,-99];this.rfStall=null;this.rfAntiStall=false;this.rfStallHelper=null;this.kickoff(0);}
  ensurePStat(p){if(!p||p.id==null)return null;const k=p.team+':'+(p.rf?.id??p.rfNetKey??p.id);if(!this.pStats)this.pStats={};if(!this.pStats[k])this.pStats[k]={id:p.id,key:k,team:p.team,role:p.role,rfRole:p.rfRole||'',rfId:p.rf?.id??null,name:p.rf?.d?.[0]||('#'+(p.role+1)),build:p.rfBuild||null,goals:0,assists:0,shots:0,passes:0,passAttempts:0,keyPasses:0,xg:0,xa:0,steals:0,interceptions:0,clearances:0,duelsWon:0,saves:0,fouls:0,yellows:0,reds:0,clutch:0,errorsToGoal:0,touches:0};const st=this.pStats[k];st.team=p.team;if(p.rf?.d?.[0])st.name=p.rf.d[0];if(p.rf?.id!=null)st.rfId=p.rf.id;if(p.rfBuild)st.build=p.rfBuild;if(p.rfRole)st.rfRole=p.rfRole;if(p.role!=null)st.role=p.role;return st;}
  addPStat(p,key,n=1){const st=this.ensurePStat(p);if(st)st[key]=(st[key]||0)+n;}
  rfActivateSuperSub(p){if(!p||!rfSkill(p,'Super Sub'))return false;this.rfUsedSuperSub??=new Set();const key=p.rfNetKey??p.rf?.id??p.id;if(this.rfUsedSuperSub.has(key))return false;this.rfUsedSuperSub.add(key);p.rfSuperSubActive=true;rfSkillFlash(p,'Super Sub');return true;}
  rfEstimateXG(p){if(!p)return .08;const gx=p.team?-20:20;const dx=Math.abs(gx-p.x),dz=Math.abs(p.z);const dist=Math.hypot(dx,dz);const angle=clamp(1-dz/Math.max(4,dist+1.5),0,1);const base=Math.exp(-dist/10.5)*(.28+.58*angle);return clamp(base,.02,.78);}
  rfCalcMVPRating(st){const team=st.team;const opp=1-team;const sFor=this.score?.[team]||0,sOpp=this.score?.[opp]||0;const isGK=st.role===0||/gk|thủ môn/i.test(st.rfRole||'');const isDef=st.role===1||/fixo|hậu vệ|cb/i.test(st.rfRole||'');const cleanSheet=sOpp===0?1:0;const ga=(st.goals||0)*3.2+(st.assists||0)*2.4+(st.keyPasses||0)*.85+(st.xg||0)*1.35+(st.xa||0)*1.65;const def=(st.steals||0)*(isDef?1.35:.95)+(st.interceptions||0)*(isDef?1.25:.85)+(st.clearances||0)*(isGK||isDef?.9:.55)+(st.saves||0)*2.1+cleanSheet*(isGK?2.4:isDef?1.4:.3);const clutch=(st.clutch||0);const pa=st.passAttempts||0,pc=st.passes||0;const passAcc=pa>=3?clamp((pc/pa-.65)*2.2,-.8,1.0):0;const eff=passAcc+(st.duelsWon||0)*.35+Math.min(1.1,(st.touches||0)*.04)-(st.errorsToGoal||0)*2.2;const res=sFor>sOpp?2.2:sFor===sOpp?.5:0;const disc=(st.fouls||0)*-.8+(st.yellows||0)*-1.6+(st.reds||0)*-4.5;const raw=ga+def+clutch+eff+res+disc;const rating=Math.round(clamp(6.0+raw*.22,3.0,10.0)*10)/10;return {raw,rating};}
  getMVP(team){const list=Object.values(this.pStats||{}).filter(s=>s.team===team).map(s=>({...s,...this.rfCalcMVPRating(s)}));if(list.length){list.sort((a,b)=>(b.raw-a.raw)||((b.goals||0)-(a.goals||0))||((b.assists||0)-(a.assists||0))||((b.saves||0)-(a.saves||0)));if(list[0].rfId!=null)return list[0];}const pl=this.players.find(p=>p.team===team&&p.role===4)||this.players.find(p=>p.team===team&&p.role)||this.players.find(p=>p.team===team);return pl?{id:pl.id,team:pl.team,role:pl.role,rfId:pl.rf?.id??null,name:pl.rf?.d?.[0]||('#'+(pl.role+1)),build:pl.rfBuild||null,rating:6.0,raw:0}:{id:-1,team,role:0,rfId:null,name:'—',build:null,rating:6.0,raw:0};}
  kickoff(team){this.rfBikePrep=null;this.outPending=null;this.goalTouch=null;this.assistTouch=null;this.previousManualPlayer=null;this.advantage=null;const spots=[[-19.1,0],[-8,1],[-4,-5.5],[-3,5.3],[-1.3,0]];
    this.players=[];for(let side=0;side<2;side++)for(let r=0;r<5;r++){let sign=1-2*side,base=spots[r];
      this.players.push({id:side*5+r,team:side,role:r,x:base[0]*sign,z:base[1]*sign,fx:sign,fz:0,speed:0,stride:r,delay:0,think:.7,base});}
    this.ball={x:0,z:0,y:0,vx:0,vz:0,vy:0};this.owner=null;this.active=this.players[4];this.last=null;this.lastKick=-1;this.guard=0;this.receiver=null;this.restartSpot=null;this.switchAt=this.t+2;
    const defendingForward=this.players[(1-team)*5+4];defendingForward.x=team?-5.5:5.5;
    this.marks=null;this.markAt=0;this.restart=0;let taker=this.players[team*5+4];taker.x=team?.65:-.65;this.give(taker);this.setRestart(taker,"GIAO BÓNG");this.separate();
  }
  setRestart(p,label){this.rfCrossed=false;this.rfPassOrigin=null;this.setpiece={p,label,left:5};this.restart=0;this.guard=1.2;}
  nearestPass(p,loft=false){if(p.fallLeft>0||p.fakeStun>0)return;p.kickPower=loft?.65:.25;if(!this.contactRelease)p.passFoot=this.choosePassFoot(p,null);p.rfPassKind=loft?'long_pass':'short_pass';if(!this.contactRelease&&this.owner===p){if(!this.pendingContact){const duration=(p.holding?.65:.26)*rfSigTiming(p,false),contact=(p.holding?.32:.1248)*rfSigTiming(p,false);this.pendingContact={p,method:"nearestPass",args:Array.from(arguments),left:contact,contact,duration};p.anim=p.holding?"throw":"pass";p.animTime=duration;p.kickDuration=duration;p.speed=0;}return;}const q=this.eligible().filter(q=>q.team===p.team&&q!==p).sort((a,b)=>distance(p,a)-distance(p,b))[0];if(!q)return;let d=distance(p,q),flight=clamp(d/12,.65,1.5);const arc=loft?rfLoftArc(Math.max(.1,d-.77),.65,false,!!p.holding,rfSig(p,"Long Ball Specialist")):null;this.kick(p,q.x,q.z,arc?arc.speed:this.rfPassSpeed(p,d,.25,false),arc?arc.lift:0);this.receiver=q;this.ball.airPass=loft;this.ball.rfCross=false;q.header=null;p.anim=this.ball.thrown?"throw":"pass";p.animTime=this.ball.thrown?.65:.42;}
  give(p){if(this.rfBikePrep){const q=this.rfBikePrep.p;q.rfBikePrep=null;q.rfBikeLanding=false;q.rfBikeFacing=null;if(q.anim==="bicycle"){q.anim=null;q.animTime=0;}this.rfBikePrep=null;}if(this.rfPassOrigin&&p.role===0&&this.last!==p&&!this.ball.shot&&this.last?.team===p.team&&this.rfPassOrigin.team===p.team&&!this.rfPassOrigin.allowed){const o=this.rfPassOrigin;this.rfPassOrigin=null;this.out(1-p.team,o.x,o.z,"PHẠT GIÁN TIẾP");return;}if(this.rfPossTeam!==p.team){this.rfPossTeam=p.team;this.rfCrossed=false;}p.rfReceive=!this.owner&&this.last&&this.last!==p&&this.last.team===p.team&&!this.setpiece?{at:this.t,facing:[p.fx,p.fz],speed:Math.hypot(this.ball.vx,this.ball.vz,this.ball.vy),air:this.ball.airPass&&this.ball.y>.35,height:this.ball.y}:null;this.rfPassOrigin=null;if(!this.owner&&this.last&&this.last!==p&&!this.setpiece&&!this.ball.shot){if(this.last.team===p.team){this.stats.passesCompleted??=[0,0];this.stats.passesCompleted[p.team]++;this.addPStat(this.last,'passes',1);}else if(this.last.team!==p.team){this.addPStat(p,'interceptions',1);this.rfLastError={p:this.last,team:this.last.team,at:this.t};this.rfLastLostAt??=[-99,-99];this.rfLastLostAt[this.last.team]=this.t;}}this.addPStat(p,'touches',1);if(!this.owner&&this.ball&&Math.hypot(this.ball.vx,this.ball.vz,this.ball.vy)>0.5)this.event('touch',Math.hypot(this.ball.vx,this.ball.vz,this.ball.vy)*.55);if(this.goalTouch&&this.goalTouch.team===p.team&&this.goalTouch.entityId!==p.id)this.assistTouch=this.goalTouch;else if(this.goalTouch?.team!==p.team)this.assistTouch=null;this.goalTouch=p.rf?{id:p.rf.id,name:p.rf.d[0],build:p.rfBuild,team:p.team,entityId:p.id,role:p.rfRole}:null;this.ball.freeKick=false;this.ball.penalty=false;const backToGK=p.role===0&&this.receiver===p&&this.last?.team===p.team;this.owner=p;this.receiver=null;p.header=null;this.last=p;this.guard=.65;this.setpiece=null;p.think=.38+Math.random()*.30;
    if(!p.team&&(p.role||backToGK)){this.active=p;this.switchAt=this.t+2.5;}
    Object.assign(this.ball,{x:p.x+p.fx*.56,z:p.z+p.fz*.56,y:0,vx:0,vz:0,vy:0,curve:0,noSpin:false,shot:false,airPass:false,target:null,through:false});}
  kick(p,x,z,speed,lift=0,precise=false){
    const restartLabel=this.setpiece?.label;this.rfPassOrigin={team:p.team,x:p.x,z:p.z,allowed:!p.role||p.x*(1-2*p.team)>=0};const thrown=p.role===0&&p.holding; p.holding=false;
    this.setpiece=null;
    this.stats.passes[p.team]++;this.addPStat(p,'passAttempts',1);
    if(!precise&&Math.abs(x)<20.9){const error=(rfSkill(p,"Brilliant Pass")?.75:1)*(.06+Math.max(0,130-ability(p,lift>0||Math.hypot(x-p.x,z-p.z)>14?"long_passing":"short_passing")*(!thrown&&p.passFoot&&p.passFoot!==(/left/i.test(p.rf?.d?.[5]||'')?-1:1)?.85:1))/90*(1+Math.hypot(x-p.x,z-p.z)/20));z+=(Math.random()-.5)*error;x+=(Math.random()-.5)*error*.45;}const f=direction(x-p.x,z-p.z);
    this.owner=null;this.receiver=null;this.last=p;this.lastKick=this.t;this.goalTouch=p.rf?{id:p.rf.id,name:p.rf.d[0],build:p.rfBuild,team:p.team,entityId:p.id,role:p.rfRole}:null;if(!p.rfBikeHit&&!(rfSkill(p,"Accurate Touch")&&Math.abs(x)<20.9&&p.fx*f[0]+p.fz*f[1]<-.45)){p.fx=f[0];p.fz=f[1];}p.delay=.43;
    Object.assign(this.ball,{x:p.x+f[0]*.77,z:p.z+f[1]*.77,y:thrown?1.25:.04,vx:f[0]*speed,vz:f[1]*speed,vy:lift,curve:0,rfGroundCurve:false,shot:false,airPass:false,rfHeaderGoalSkill:null,saveChecked:false,target:null,through:false,penalty:false,freeKick:restartLabel==="ĐÁ PHẠT"});
    this.ball.thrown=thrown;this.ball.noSpin=false;if(thrown){p.anim='throw';p.animTime=.65;this.ball.vy=Math.max(2.4,lift);}this.event('kick',Math.hypot(speed,lift));
  }
  rfPower(p){return .65+clamp(ability(p,"shot_power"),40,130)/180;}
  rfPassSpeed(p,d,power,loft){return ((loft?8+power*21:6+power*24)*this.rfPower(p)+Math.min(d,25)*.18)*(loft&&rfSig(p,"Long Ball Specialist")?1.06:1);}
  pass(p,through=false,aim=null,power=.35,loft=false,stance=null){if(!p.rfBikeHit&&p.animTime>0&&["bicycle","bikeRecover"].includes(p.anim))return;if(p.fallLeft>0||p.fakeStun>0)return;p.kickPower=power;if(!this.contactRelease||this.rfOneTouch)p.passFoot=this.choosePassFoot(p,aim);p.rfPassKind=loft||power>=.7?'long_pass':'short_pass';if(!this.contactRelease&&this.owner===p&&!this.setpiece&&p.rfReceive&&this.t-p.rfReceive.at<(rfSkill(p,"Accurate Touch")?.32:.12)){this.contactRelease=true;this.rfOneTouch=true;try{this.pass(...arguments);if(p.anim!=="bicycle"&&p.anim!=="backheel"){p.animTime=.16;p.kickDuration=.16;}}finally{this.contactRelease=false;this.rfOneTouch=false;}return;}if(!this.contactRelease&&this.owner===p){if(!this.pendingContact){const duration=(p.holding?.65:.26)*rfSigTiming(p,false),contact=(p.holding?.32:.1248)*rfSigTiming(p,false);const turn=rfSkill(p,"Accurate Touch")&&rfTurnAngle(stance||[p.fx,p.fz],aim)>Math.PI*.65?null:rfTurnPlan(p,aim,stance);this.pendingContact={p,method:"pass",args:[p,through,aim,power,loft,stance||[p.fx,p.fz]],left:contact,contact,duration,turn};p.anim=p.holding?"throw":"pass";p.animTime=duration;p.kickDuration=duration;p.speed=0;}return;}
    const dx=1-p.team*2; let score=-Infinity,best=null,tx,tz,speed,lift;
    for(const q of this.eligible()){if(q.team!==p.team||p===q)continue;
      for(const lead of through?[1.4+power*1.4,2.8+power*3.5,4.9+power*4.2]:[0])for(const lateral of through?[-2,0,2]:[0]){
        const x=clamp(q.x+dx*lead,-20,20),z=clamp(q.z+lateral+(through?q.fz*1.2:0),-11,11);
        const d=Math.hypot(x-p.x,z-p.z),[ax,az]=direction(x-p.x,z-p.z);
        const skill=ability(p,loft?"long_passing":"short_passing");const arc=loft?rfLoftArc(Math.max(.1,d-.77),power,through,!!p.holding,rfSig(p,"Long Ball Specialist")):null;const v=arc?arc.speed:this.rfPassSpeed(p,d,power,false)*(through?.76:1);
        const h=arc?arc.lift:0;
        let quality=-(Math.abs(d-(through?13:8))*.12)+(x-p.x)*dx*(through?.22:.07)+(aim?(ax*aim[0]+az*aim[1])*30:0)-(q.role===0&&!aim?5:0)-Math.abs(d-(2.5+power*24))*1.35-Math.abs(lateral)*.18;
        for(const o of this.eligible()){if(o.team===p.team)continue;const along=(o.x-p.x)*ax+(o.z-p.z)*az;if(along>0&&along<d){const t=loft?-Math.log(Math.max(.01,1-.32*Math.max(0,along-.77)/v))/.32:along/v, gap=Math.abs((o.x-p.x)*az-(o.z-p.z)*ax);if(!loft||h*t-4.9*t*t<1.1)quality-=Math.max(0,2.2+Math.min(2,t*3)-gap)*(1.4+skill*.022);}quality-=Math.max(0,3-distance(o,{x,z}))*1.5;}
        if(through)quality-=Math.max(0,distance(q,{x,z})-v*.25)*.2;
        if(p.team)quality+=(Math.random()-.5)*this.bot.error*2;
        if(quality>score){score=quality;best=q;tx=x;tz=z;speed=v;lift=h;}
      }
    }if(!best)return;
    if(this.rfOneTouch||!p.passFoot)p.passFoot=this.choosePassFoot(p,direction(tx-p.x,tz-p.z));if(!p.holding&&p.passFoot!==(/left/i.test(p.rf?.d?.[5]||'')?-1:1)){const d=Math.hypot(tx-p.x,tz-p.z),a=Math.atan2(tz-p.z,tx-p.x)+(Math.random()+Math.random()-1)*.20;tx=p.x+Math.cos(a)*d;tz=p.z+Math.sin(a)*d;}
    const passHard=Math.max(rfHard(stance||[p.fx,p.fz],aim),rfHard(stance||[p.fx,p.fz],[tx-p.x,tz-p.z]));
    if(!p.holding&&passHard>0){const d=Math.hypot(tx-p.x,tz-p.z),skill=ability(p,loft||d>=12?"long_passing":"short_passing"),err=(Math.random()+Math.random()-1)*passHard*Math.max(.08,(130-skill)/90)*.32*(rfSig(p,"Creative Passer")?.88:1)*(rfSkill(p,"Brilliant Pass")?(through?.60:.75):1);const a=Math.atan2(tz-p.z,tx-p.x)+err;tx=p.x+Math.cos(a)*d;tz=p.z+Math.sin(a)*d;}
    if(this.rfOneTouch){const d=Math.hypot(tx-p.x,tz-p.z),e=rfFirstTouchError(p,[tx-p.x,tz-p.z],false),a=Math.atan2(tz-p.z,tx-p.x)+(Math.random()<.5?-1:1)*e*(.35+Math.random()*.65)*(rfSkill(p,"Brilliant Pass")?.75:1);tx=p.x+Math.cos(a)*d;tz=p.z+Math.sin(a)*d;}if(this.setpiece?.label==="PHẠT GÓC"&&loft){const d=Math.hypot(tx-p.x,tz-p.z);const t=clamp(0.76+power*.30,0.76,1.08);speed=d*.32/(1-Math.exp(-.32*t));lift=4.9*t+1.2/t;}
    if(loft){const d=Math.max(.1,Math.hypot(tx-p.x,tz-p.z)-.77);const arc=rfLoftArc(d,power,through,!!p.holding,rfSig(p,"Long Ball Specialist"));speed=arc.speed;lift=arc.lift;}this.kick(p,tx,tz,speed,lift);this.ball.noSpin=power>=.9;this.ball.curve=power>=.9?0:(loft?.12:0)*(tz>=p.z?1:-1);if(rfSkill(p,"Brilliant Pass")&&!p.holding){rfSkillFlash(p,"Brilliant Pass");const d=Math.hypot(tx-p.x,tz-p.z),f=direction(tx-p.x,tz-p.z);let side=0;for(const o of this.eligible()){if(o.team===p.team)continue;const along=(o.x-p.x)*f[0]+(o.z-p.z)*f[1],lat=(o.z-p.z)*f[0]-(o.x-p.x)*f[1];if(along>1&&along<d-1&&Math.abs(lat)<3.2)side+=lat>=0?1:-1;}if(side){const charge=clamp(power/.5,0,1),w=Math.sign(side)*(.30+ability(p,"curve")*.007)*(.55+.95*charge),t=Math.min(2.4,d/Math.max(1,speed)*1.25),a=-w*t*.46,vx=this.ball.vx,vz=this.ball.vz;this.ball.vx=vx*Math.cos(a)-vz*Math.sin(a);this.ball.vz=vx*Math.sin(a)+vz*Math.cos(a);this.ball.curve=w;this.ball.rfGroundCurve=!loft;this.ball.noSpin=false;}}if(rfSig(p,"Outside Foot Player")&&!p.holding&&!this.ball.thrown&&!this.ball.rfGroundCurve&&!this.ball.noSpin&&!rfSkill(p,"Brilliant Pass")&&power<.85){const w=(p.passFoot===-1?-1:1)*.32,t=Math.min(1.2,Math.hypot(tx-p.x,tz-p.z)/Math.max(1,speed)),a=-w*t*.46,vx=this.ball.vx,vz=this.ball.vz;this.ball.vx=vx*Math.cos(a)-vz*Math.sin(a);this.ball.vz=vx*Math.sin(a)+vz*Math.cos(a);this.ball.curve=w;this.ball.rfGroundCurve=!loft;}if(this.ball.thrown){p.anim='throw';p.animTime=.65;}else{p.anim=rfSkill(p,"Accurate Touch")&&rfTurnAngle(stance||[p.fx,p.fz],[tx-p.x,tz-p.z])>Math.PI*.65?"backheel":"pass";p.animTime=.42;if(p.anim==="backheel"||this.rfOneTouch&&rfSkill(p,"Accurate Touch"))rfSkillFlash(p,"Accurate Touch");}
    this.receiver=best;best.retreat=0;best.escape=null;this.ball.airPass=loft;this.ball.rfCross=!!(loft&&(this.setpiece?.label==="PHẠT GÓC"||(p.x*dx>=6&&Math.abs(p.z)>=5.2&&tx*dx>=12&&Math.abs(tz)<=8.2&&Math.abs(tz-p.z)>=3.2)));this.ball.target={x:tx,z:tz};this.ball.through=through;best.header=null;
    if(!p.holding&&!this.setpiece&&p.role&&!loft&&distance(p,best)<=10.5){
      const gs=1-2*p.team,aaBoost=(p.attr?.attacking_awareness??70)*.035;
      const gx=clamp(p.x+gs*(5.8+aaBoost),-18.5,18.8);
      const gz=clamp(p.z+(Math.abs(p.z)<2.4?(best.z>=0?-2.8:2.8):-Math.sign(p.z)*1.4),-9.6,9.6);
      p.rfGiveGo={until:this.t+2.1,x:gx,z:gz};
    }
  }
  knockOn(p,aim,forceCroqueta=false){if(this.owner!==p||this.setpiece||!p.role||p.fakeStun>0||this.t<(p.knockAt||0))return false;
    const f=aim?direction(...aim):direction(p.fx,p.fz);if(Math.hypot(...f)<.1)return false;
    if(!p.rfCroquetaEnd&&!p.rfCroqueta&&rfSkill(p,"La Croqueta")&&(forceCroqueta||p.team&&this.eligible().some(q=>q.team!==p.team&&distance(q,p)<2.7&&(q.x-p.x)*f[0]+(q.z-p.z)*f[1]>0))){const side=((this.ball.z-p.z)*f[0]-(this.ball.x-p.x)*f[1])>=0?-1:1,quality=clamp((ability(p,"ball_control")+ability(p,"dribbling")-80)/180,0,1);const duration=.52-.20*quality;const dr=clamp((ability(p,"dribbling")-40)/90,0,1),width=.50+.60*dr,push=1+1.5*dr;p.rfCroqueta={left:duration,duration,side,f,quality,dr,width,push};for(const q of this.eligible()){if(q.team===p.team||!q.role||q.fallLeft>0)continue;const dx=q.x-p.x,dz=q.z-p.z,front=dx*f[0]+dz*f[1],lateral=Math.abs(-dx*f[1]+dz*f[0]);if(front>.15&&front<1.4+dr*.8&&lateral<.65+dr*.35&&distance(q,p)<2.6){q.fakeStun=Math.max(q.fakeStun||0,.18+.42*dr);q.fakeTurn=null;q.slide=0;q.slideHit=true;q.speed=0;q.rfCroquetaFooledUntil=this.t+duration+.12+.28*dr;q.delay=Math.max(q.delay||0,.18+.42*dr);}}p.knockAt=this.t+1.1;p.anim="croqueta";rfSkillFlash(p,"La Croqueta");p.animTime=p.rfCroqueta.left;return true;}const n=(this.t-(p.knockLast??-100)<5)?Math.min(4,(p.knockCount||0)+1):1;
    if(rfSkill(p,"Fineness Pace"))rfSkillFlash(p,"Fineness Pace");const length=(rfSkill(p,"Fineness Pace")?.60:1)*(4.5+(n-1)*1.5)*clamp(.85+factor(p,"sprint_speed")*.15,.8,1.15)*(1+(1-factor(p,"ball_control"))*.35), speed=length*.85/(1-Math.exp(-.85*.55));
    p.knockCount=n;p.knockLast=this.t;p.knockAt=this.t+.65;p.knockUntil=this.t+.85;p.knockRelease=this.t+.38/clamp(factor(p,"ball_control"),.65,1.4);p.escape=null;p.fx=f[0];p.fz=f[1];p.anim='pass';p.animTime=.23;
    this.owner=null;this.receiver=p;this.last=p;this.lastKick=this.t;this.guard=0;this.switchAt=this.t+1.3;
    Object.assign(this.ball,{x:p.x+f[0]*.8,z:p.z+f[1]*.8,y:0,vx:f[0]*speed,vz:f[1]*speed,vy:0,curve:0,noSpin:false,shot:false,airPass:false,target:null,through:false});
    this.event('knock',speed);return true;
  }
  fakeShot(p,aim){if(!p.rfBikeHit&&p.animTime>0&&["bicycle","bikeRecover"].includes(p.anim))return;if(p.fallLeft>0||p.fakeStun>0)return;if(this.owner!==p||this.setpiece||this.t<(p.fakeAt||0))return false;const f=aim?direction(...aim):direction(p.fx,p.fz);if(!Math.hypot(...f))return false;p.fakeAt=this.t+(p.team?6:1.0);const old=[p.fx,p.fz];for(const q of this.eligible()){if(q.team===p.team)continue;if(!q.role){if(distance(q,p)>4.2)continue;q.fakeStun=.85*clamp(factor(p,"dribbling"),.55,1.4);q.delay=Math.max(q.delay,1);q.speed=0;q.anim="dive";q.animTime=.65;q.nextDiveAt=this.t+gkDiveDuration(q)+gkDiveRecovery(ability(q,"gk_reflexes"));continue;}if(distance(q,p)>3.4&&!(this.marks?.get(q.id)===p&&distance(q,p)<5))continue;q.slide=0;q.slideHit=true;q.retreat=0;q.fakeTurn=p;q.fakeStun=rfSig(p,"Trickster")?1.12:1;q.delay=0;q.speed=0;q.anim='';q.animTime=0;}p.fx=f[0];p.fz=f[1];p.anim='fake';p.animTime=.48;p.escape={x:clamp(p.x+f[0]*2.5,-20.5,20.5),z:clamp(p.z+f[1]*2.5,-11.5,11.5),left:.32*clamp(factor(p,"dribbling"),.65,1.4)};this.guard=.12*factor(p,"dribbling");this.ball.x=p.x+f[0]*.56;this.ball.z=p.z+f[1]*.56;this.event('fake');return true;}
  choosePassFoot(p,aim){return this.chooseContactFoot(p);}
  chooseContactFoot(p){
    const pref=/left/i.test(p.rf?.d?.[5]||'')?-1:1;
    if(p.holding||this.setpiece)return pref;
    const f=direction(p.fx,p.fz),side=[-f[1],f[0]],lat=((this.ball.x-p.x)*side[0]+(this.ball.z-p.z)*side[1])*pref;
    const blocked=this.eligible().some(q=>q.team!==p.team&&distance(p,q)<.85&&((q.x-p.x)*side[0]+(q.z-p.z)*side[1])*pref>.25);
    const instant=this.rfOneTouch||this.owner!==p;
    return lat<-(instant?.28:.62)||(blocked&&lat<-.22)?-pref:pref;
  }
  chooseShotFoot(p,aimZ=0,aim=null){return this.chooseContactFoot(p);}
  shoot(p,power,aimZ=0,curl=false,drive=false,aim=null,stance=null){if(!p.rfBikeHit&&p.animTime>0&&["bicycle","bikeRecover"].includes(p.anim))return;if(p.fallLeft>0||p.fakeStun>0||this.setpiece?.label==="PHẠT GIÁN TIẾP")return;const cannon=drive&&!curl&&!p.holding&&rfSkill(p,"Power Cannon");const cannonPower=clamp((ability(p,"shot_power")-40)/90,0,1),cannonFin=clamp((ability(p,"finishing")-40)/90,0,1);const cannonTiming=cannon?1-(.12+.18*cannonPower):1;const cannonError=cannon?1-(.18+.32*cannonFin):1;p.kickPower=power;p.rfShotKind=power<=.22&&!curl&&!drive?'tap_in_shot':'long_shot';if(!this.contactRelease&&this.owner===p&&!this.setpiece&&p.rfReceive&&this.t-p.rfReceive.at<(rfSkill(p,"Accurate Touch")?.32:.12)){this.contactRelease=true;this.rfOneTouch=true;try{this.shoot(...arguments);if(p.anim!=="bicycle"&&p.anim!=="backheel"){p.animTime=.16;p.kickDuration=.16;}}finally{this.contactRelease=false;this.rfOneTouch=false;}return;}if(!this.contactRelease&&this.owner===p){if(!this.pendingContact){p.shotFoot=this.chooseShotFoot(p,aimZ,aim);const duration=(p.holding?.65:.36)*rfSigTiming(p,true)*cannonTiming,contact=(p.holding?.32:.1728)*rfSigTiming(p,true)*cannonTiming;const goalAim=direction(21*(1-p.team*2)-p.x,clamp(aimZ,-1,1)*1.65-p.z);const turn=rfTurnPlan(p,goalAim,stance)||(!p.holding&&rfTurnAngle(stance||[p.fx,p.fz],aim)>Math.PI/2?goalAim:null);this.pendingContact={p,method:"shoot",args:[p,power,aimZ,curl,drive,aim,stance||[p.fx,p.fz]],left:contact,contact,duration,turn};p.anim=p.holding?"throw":"shot";p.animTime=duration;p.kickDuration=duration;p.speed=0;}return;}if(!p.rfBikeHit&&(!this.contactRelease||this.rfOneTouch))p.shotFoot=this.chooseShotFoot(p,aimZ,aim);const weak=p.shotFoot!==(/left/i.test(p.rf?.d?.[5]||'')?-1:1);const fin=ability(p,"finishing")*(weak?.80:1),curve=ability(p,"curve")*(weak?.75:1);const s=1-p.team*2, keeper=this.players[(1-p.team)*5],pen=this.setpiece?.label==="PENALTY";
    const central=curl&&Math.abs(p.z)<3.8;let target=0,best=-Infinity;const desired=curl&&aim?clamp(p.z+aim[1]/Math.max(.35,Math.abs(aim[0]))*Math.max(1,21-p.x*s),-1.7,1.7):null;for(const z of [-1.65,-1.15,-.55,0,.55,1.15,1.65]){let score=Math.abs(z-keeper.z)*(central?4.5:2)+aimZ*z*.3;if(central)score+=Math.abs(z)*1.5;if(desired!==null)score-=Math.abs(z-desired)*(central?.65:3.2);for(const o of this.eligible()){if(o.team===p.team||!o.role)continue;const dx=21*s-p.x,dz=z-p.z,k=((o.x-p.x)*dx+(o.z-p.z)*dz)/(dx*dx+dz*dz||1);if(k>0&&k<1)score-=Math.max(0,1.5-Math.hypot(o.x-p.x-k*dx,o.z-p.z-k*dz))*3;}if(score>best){best=score;target=z;}}
    const unreal=curl&&rfSkill(p,"Unreal Curl")&&Number(p.attr?.curve??0)>=88;const far=-Math.sign(p.z||keeper.z||1)*1.60;if(unreal)target=far;const range=Math.hypot(21*s-p.x,p.z),pressure=Math.min(...this.eligible().filter(q=>q.team!==p.team&&q.role).map(q=>distance(p,q)));
    const facing=stance||[p.fx,p.fz], sideOn=clamp(Math.abs(facing[1]),0,1), technique=Math.pow(sideOn,2.5), idealPower=clamp(.38+range*.018,.42,.78), powerError=Math.abs(power-idealPower);
    const cannonAim=target;
    if(drive){const alignment=clamp(facing[0]*s,0,1),rush=clamp((p.speed||0)/8,0,1),over=Math.max(0,power-.72);const error=(.35+range*.075+Math.max(0,3-pressure)*.55+(1-alignment)*1.25+rush*.65+over*7);target+=(Math.random()+Math.random()-1)*error*(p.team?this.bot.error:1);}
    const sigTarget=target;target=target+(curl?(1.35-.92*technique+powerError*2.8):1)*(Math.random()-.5)*(p.team?this.bot.error:1)*(.45+range*.085+Math.max(0,2.5-pressure)*.65+power*.6)*clamp(1.12-(fin-40)*.004,.82,1.12);
    const accurate=this.rfOneTouch&&rfSkill(p,"Accurate Touch"), bicycle=accurate&&!!p.rfBikeHit;const rfShotDifficulty=Math.max(rfHard(facing,aim),rfHard(facing,[21*s-p.x,target-p.z]))*(accurate?.30:1);const spStat=clamp((ability(p,'shot_power')-40)/90,0,1),tapIn=!curl&&!drive&&power<=.25,heavyShot=!curl&&(drive||power>=.68);const speed=rfSigShot(p)*(unreal?1.16:1)*(heavyShot?1.08+.06*spStat:curl?.94:1)*((curl?21:drive?30:tapIn?18:20)+power*(curl?19:drive?31:25))*this.rfPower(p)*(weak?.90:1)*(1-rfShotDifficulty*(.22+.23*Math.max(.08,(130-fin)/90)));
    if(p.attr)target+=(Math.random()-.5)*Math.max(.08,(135-fin)/35)*(1.12-(p.energy??1)*.12);const shotHard=Math.max(rfHard(facing,aim),rfHard(facing,[21*s-p.x,target-p.z]))*(accurate?.30:1);if(shotHard>0)target+=(Math.random()+Math.random()-1)*shotHard*Math.max(.08,(130-fin)/90)*(.65+range*.13);if(this.rfOneTouch){const e=rfFirstTouchError(p,[21*s-p.x,target-p.z],true);target+=(Math.random()<.5?-1:1)*e*(2.8+range*.32)*(.45+Math.random()*.55);}if(accurate)target=sigTarget+(target-sigTarget)*.42;if(!unreal&&range<9&&rfSig(p,"Clinical Finisher"))target=sigTarget+(target-sigTarget)*.90;if(unreal){const accuracy=clamp((fin-40)/90,0,1);target=far+(Math.random()+Math.random()-1)*(.12+.75*(1-accuracy)**2+Math.max(0,2-pressure)*.12);}if(weak)target+=(Math.random()+Math.random()-1)*(.85+range*.075+power*.65);if(cannon)target=cannonAim+(target-cannonAim)*cannonError;let bend=0,lift=0,launchZ=target;
    if(tapIn&&range<10)target=sigTarget+(target-sigTarget)*.65;
    if(curl){
      bend=(p.attr?(.25+curve/100):1)*1.18*(.28+.72*technique)*(central?-Math.sign(target||1):Math.sign(p.z))*s*Math.min(1.48+power*.92, (20+power*20)*.90/Math.max(3,range));
      if(!unreal&&rfSig(p,"Curl Specialist"))bend*=1.12;
      if(unreal) bend=(weak?.75:1)*-Math.sign(far)*s*Math.min(4.8,1.65*speed/Math.max(4,range))*(.85+.15*clamp((curve-88)/42,0,1));
      // Solve launch angle using the same drag, gravity and spin as ball physics.
      const simulate=(angle,vy)=>{let x=p.x+Math.cos(angle)*.77,z=p.z+Math.sin(angle)*.77,y=.04,vx=Math.cos(angle)*speed,vz=Math.sin(angle)*speed,w=bend;const dt=.74/60;for(let i=0;i<240;i++){let ox=x,oz=z,oy=y;if(y>.02){w*=Math.exp(-dt*.28);const a=w*dt,xx=vx;vx=xx*Math.cos(a)-vz*Math.sin(a);vz=xx*Math.sin(a)+vz*Math.cos(a);}x+=vx*dt;z+=vz*dt;y+=vy*dt-4.9*dt*dt;vy-=9.8*dt;if(y<0){y=0;if(vy<-.95){vy=-vy*.38;vx*=.90;vz*=.90;w*=.55;}else vy=0;}const drag=Math.exp(-dt*(y>.06?.32:.44));vx*=drag;vz*=drag;if(x*s>=21){const k=(21*s-ox)/(x-ox);return {z:oz+(z-oz)*k,y:oy+(y-oy)*k,t:(i+k)*dt};}}return {z,y,t:3};};
      let angle=Math.atan2(target-p.z,21*s-p.x),t=Math.max(.08,range/speed),height=unreal?1.69+(Math.random()-.5)*(.08+.28*(130-fin)/90):.55+power*.75+Math.pow(power,7)*1.25+(1-technique)*.25;
      for(let i=0;i<14;i++){lift=(height-.04)/t+4.9*t;const r=simulate(angle,lift);const slope=(simulate(angle+.005,lift).z-r.z)/.005;angle+=clamp((target-r.z)/(Math.abs(slope)>1?slope:s*Math.max(2,range)),-.22,.22)*.65;t=clamp(r.t,.08,1.8);}
      const reach=Math.max(1,range);this.kick(p,p.x+Math.cos(angle)*reach,p.z+Math.sin(angle)*reach,speed,lift,true);
    }else{lift=drive?Math.max(.25,2.2+4.9*range/speed+power*1.5+Math.pow(power,6)*9+(Math.random()-.5)*(.7+Math.max(0,2.5-pressure)*.55+power*1.8)):0;this.kick(p,21.5*s,launchZ,speed,lift);}
    const _isVolley=!bicycle&&!p.holding&&!this.setpiece&&(this.rfOneTouch||this.ball.airPass||p.rfVolleyHit)&&(this.ball.y>=0.34&&this.ball.y<=1.42*(p.heightScale||1))&&distance(p,this.ball)<=1.12*(p.widthScale||1);this.ball.rfGroundCurve=false;this.ball.noSpin=drive||(!curl&&power>=.9);this.ball.curve=this.ball.noSpin?0:bend;this.ball.shot=true;this.ball.rfCross=false;this.ball.rfHeavyShot=heavyShot;if(pen){this.ball.penalty=true;}p.anim=bicycle?"bicycle":_isVolley?"volley":"shot";if(bicycle){const y=p.rfBikeHit?.y??clamp(p.rfReceive.height??1.15,.65,1.85);if(p.rfBikeHit){this.ball.x=p.rfBikeHit.x;this.ball.z=p.rfBikeHit.z;}this.ball.y=y;const t=Math.max(.12,range/speed);this.ball.vy=(1.05-y)/t+4.9*t;}else if(_isVolley){const y=clamp(p.rfVolleyHit?.y??this.ball.y,0.36,1.28*(p.heightScale||1));if(p.rfVolleyHit){this.ball.x=p.rfVolleyHit.x;this.ball.z=p.rfVolleyHit.z;}this.ball.y=y;const t=Math.max(.10,range/speed);this.ball.vy=clamp((1.0-y)/t+4.9*t,-1.8,3.6);}{const _sd=direction(this.ball.vx,this.ball.vz);for(const _tm of this.eligible()){if(_tm.team!==p.team||!_tm.role||_tm===p)continue;const _dx=_tm.x-p.x,_dz=_tm.z-p.z,_al=_dx*_sd[0]+_dz*_sd[1],_lat=-_dx*_sd[1]+_dz*_sd[0];if(_al>0.3&&_al<range+1.2&&Math.abs(_lat)<1.55){const _side=_lat>=0?1:-1;_tm.rfDodgeTime=0.52;_tm.rfDodgeMax=0.52;_tm.rfDodgeSide=_side;_tm.rfDodgeDir=[-_sd[1]*_side,_sd[0]*_side];}}}p.animTime=p.anim==="bicycle"?(p.rfBikeHit?p.rfBikeDuration*.5:rfBikeDuration(p)*.5):_isVolley?0.44:.5;if(_isVolley)p.kickDuration=0.44;if(bicycle){p.rfBikeDuration=p.rfBikeDuration||rfBikeDuration(p);p.rfBikeFacing=p.rfBikeFacing||[p.fx,p.fz];p.rfBikeRecover=.42+.36*(1-clamp((ability(p,"agility")-40)/90,0,1));p.rfBikeLanding=true;}if(p.anim==="bicycle"||this.rfOneTouch&&rfSkill(p,"Accurate Touch"))rfSkillFlash(p,"Accurate Touch");if(unreal)rfSkillFlash(p,"Unreal Curl");if(cannon)rfSkillFlash(p,"Power Cannon");this.stats.shots[p.team]++;this.stats.passes[p.team]--;this.addPStat(p,'shots',1);this.addPStat(p,'passAttempts',-1);{const xg=this.rfEstimateXG(p);this.addPStat(p,'xg',xg);if(this.assistTouch&&this.assistTouch.team===p.team&&this.assistTouch.entityId!==p.id&&this.t-(this.assistTouch.at??-99)<=8){const ap=this.players.find(q=>q.id===this.assistTouch.entityId);if(ap){this.addPStat(ap,'keyPasses',1);this.addPStat(ap,'xa',xg);}}}}
  supportPlayer(team=0,active=this.active){const o=this.owner;if(!o||o.team===team||this.setpiece||this.outPending)return null;const rank=p=>/fixo/i.test(p.rfRole||'')?0:/ala/i.test(p.rfRole||'')?1:/pivot/i.test(p.rfRole||'')?2:p.role===1?0:p.role===4?2:1;return this.eligible().filter(p=>p.team===team&&p.role&&p!==active&&distance(p,o)<=12&&!p.fallLeft&&!p.fakeStun).sort((a,b)=>rank(a)-rank(b)||distance(a,o)-distance(b,o))[0]||null;}
  switchPlayer(){
    const current=this.active, list=this.eligible().filter(p=>!p.team&&p.role), previous=this.previousManualPlayer;
    let order;
    if(this.setpiece){const i=list.indexOf(current);order=list.slice(i+1).concat(list.slice(0,i));}
    else {const focus=this.ball;order=list.filter(p=>p!==current).sort((a,b)=>distance(a,focus)-distance(b,focus));}
    const next=order.find(p=>p!==current);
    if(next){this.previousManualPlayer=current.id;this.active=next;this.switchAt=this.t+2.5;}
  }
  steal(p,target){p.anim="steal";p.animTime=Math.max(p.animTime||0,.38);this.stats.steals??=[0,0];this.stats.steals[p.team]++;this.addPStat(p,'steals',1);this.addPStat(p,'duelsWon',1);this.rfLastError={p:target,team:target.team,at:this.t};this.rfLastLostAt??=[-99,-99];this.rfLastLostAt[target.team]=this.t;this.give(p);this.guard=1.25;target.delay=1.65;target.retreat=.8;target.animTime=0;let f=direction(p.x-target.x,p.z-target.z);if(distance(p,target)<.05)f=[1-p.team*2,0];p.escape={x:p.x+f[0]*3,z:p.z+f[1]*3,left:.75};p.fx=f[0];p.fz=f[1];p.delay=1.15;this.event("steal");}
  tackleReach(p,target,slide=false){
    const b=this.ball,dx=b.x-p.x,dz=b.z-p.z,d=Math.hypot(dx,dz);
    const stallAtk=p.team&&this.rfAntiStall&&target?.team===0;
    const maxP=(slide?1.10:stallAtk?1.02:.92)*rfSigReach(p);
    const maxB=(slide?.94:stallAtk?.86:.72)*rfSigReach(p);
    if(b.y>.32||distance(p,target)>maxP||d>maxB)return false;
    return d<.28||(dx*p.fx+dz*p.fz)/d>(slide?.35:.05);
  }
  defend(p,manual,slide=false,support=false){if(!p.rfBikeHit&&p.animTime>0&&["bicycle","bikeRecover"].includes(p.anim))return;if(p.fallLeft>0||p.fakeStun>0||(p.rfWrongFoot||0)>0)return;if(p.slide>0||p.rfPoke||p.delay>0||p.retreat>0||(!slide&&this.guard>0)||this.setpiece||!this.owner||this.owner.team===p.team)return;let target=this.owner,d=distance(p,target);if(slide){this.stats.slides??=[0,0];this.stats.slides[p.team]++;const strong=rfSkill(p,"Strong Slide"),k=clamp((ability(p,"sliding_tackle")-40)/90,0,1),lead=clamp((distance(p,this.ball)-.65)/(8+(strong?3:0)),0,.28);let f=direction(this.ball.x+target.fx*target.speed*lead-p.x,this.ball.z+target.fz*target.speed*lead-p.z);p.rfSlideStart=this.t;p.rfSlideTarget=target;p.slideDir=f;p.fx=f[0];p.fz=f[1];p.anim='slide';p.animTime=.78;p.slide=.72*(rfSkill(p,"Strong Slide")?1.30:1);p.delay=clamp(1.35-.55*factor(p,"sliding_tackle"),.65,1.2);p.slideHit=false;if(rfSkill(p,"Strong Slide"))rfSkillFlash(p,"Strong Slide");return;}if(this.guard>0||!this.tackleReach(p,target))return;const toBall=direction(this.ball.x-p.x,this.ball.z-p.z);p.fx=toBall[0];p.fz=toBall[1];p.anim='steal';p.animTime=.42;const tmOn=rfSkill(p,"Tackling Machine");if(tmOn&&this.t>=(p.rfTmFlashAt||0)){p.rfTmFlashAt=this.t+4;rfSkillFlash(p,"Tackling Machine");}p.delay=(rfSig(p,"Clean Tackler")?.52:.62)*(tmOn?.68:1);p.rfPoke={target,manual,support,left:.42,contactAt:tmOn?.22:.26,hit:false};}
  foul(p,q,reason){
    this.stats.fouls[p.team]++;this.addPStat(p,'fouls',1);this.rfLastError={p,team:p.team,at:this.t};const behind=reason==='Xoạc từ phía sau',fallen=q.anim==='fall',fast=(p.speed||0)>=7;let red=behind&&fallen,yellow=!red&&(behind||(fallen&&fast));if(yellow){p.rfYellows=(p.rfYellows||0)+1;this.addPStat(p,'yellows',1);this.matchYellows??=new Map();const yk=p.rfNetKey||p.rf?.id;if(yk!=null)this.matchYellows.set(yk,p.rfYellows);red=p.rfYellows>=2;}if(red){this.addPStat(p,'reds',1);p.rfRedUntil=this.left-15;p.rfRedFrom={x:p.x,z:p.z};this.rfRedEvent=p;p.speed=0;p.animTime=0;}if(red||yellow)reason+=' · '+(p.rf?.d?.[0]||p.id)+' · '+(red?'THẺ ĐỎ':'THẺ VÀNG');p.slide=0;p.slideHit=true;p.delay=1.3;
    const x=q.x,z=q.z,sign=1-q.team*2,penalty=x*sign>=13.7&&Math.abs(z)<=7.7;
    const f={team:q.team,x,z,reason,penalty,until:this.t+2.5};
    if(!red&&!penalty&&this.owner===q&&q.role&&x*sign>0&&q.fx*sign>.3){this.advantage=this.advantage||f;this.guard=Math.max(this.guard,.6);this.event('advantage',reason);return;}
    this.awardFoul(f);
  }
  awardFoul(f){this.pendingContact=null;this.advantage=null;const sign=1-f.team*2;this.out(f.team,f.penalty?15*sign:f.x,f.penalty?0:f.z,f.penalty?"PENALTY":"ĐÁ PHẠT");this.setpiece.reason=f.reason;this.event('foul',f.reason);}
  restartMovement(r,dt,input){const sign=1-r.p.team*2;for(const p of this.eligible()){p.boost=0;p.animTime=Math.max(0,(p.animTime||0)-dt*(p.role===0&&["dive","catch","throw","splitSave"].includes(p.anim)?gkAnimRate(p):1));p.delay=Math.max(0,p.delay-dt);p.slide=0;if(p.role===0&&p.saveStartZ!=null){gkStep(p);if(p.animTime>0)continue;}if(p.fallLeft>0){p.fallLeft=Math.max(0,p.fallLeft-dt);p.speed=0;continue;}const wall=r.wall?.find(w=>w.id===p.id);if(wall){p.x=wall.x;p.z=wall.z;p.speed=0;p.fx=-sign;p.fz=0;continue;}if(p===r.p||(r.label==='GIAO BÓNG'&&p.team!==r.p.team)){p.speed=0;continue;}
    if(!this.demo&&p===this.active&&!p.team){const mag=Math.min(1,Math.hypot(input?.x||0,input?.z||0));if(mag<=.08){p.speed=0;continue;}let x=clamp(p.x+input.x*4,-20.55,20.55),z=clamp(p.z+input.z*4,-11.55,11.55);if(r.label==='GIAO BÓNG')x=Math.min(x,-.4);if(r.label==='PENALTY'){if(!p.role&&p.team!==r.p.team){x=20.5*sign;z=clamp(z,-3.2,3.2);}else{x=sign*Math.min(x*sign,10);}}const oldX=p.x,oldZ=p.z;this.move(p,x,z,4.2*mag,dt);if(r.label==='GIAO BÓNG')p.x=Math.min(p.x,-.4);if(r.label==='PENALTY'){if(!p.role&&p.team!==r.p.team){p.x=20.5*sign;p.z=clamp(p.z,-3.2,3.2);}else p.x=sign*Math.min(p.x*sign,19);}else if(p.team!==r.p.team&&distance(p,r.p)<3.2&&distance(p,r.p)<distance({x:oldX,z:oldZ},r.p)){p.x=oldX;p.z=oldZ;p.speed=0;}continue;}
    let x,z;if(r.label==='GIAO BÓNG'){x=clamp(p.base[0]*sign,-20,20);z=p.base[1]*sign;this.move(p,x,z,3,dt);continue;}if(r.label==='PENALTY'){if(p.role===0&&p.team!==r.p.team){x=20.5*sign;z=0;}else{x=sign*(10-p.role*.9);z=(p.team===r.p.team?1:-1)*(3+p.role*1.5);}}else if(p.role===0){x=(1-p.team*2)*-19;z=0;if(r.label==='ĐÁ PHẠT'&&p.team!==r.p.team){const range=21-r.p.x*sign;x=sign*(20.25-clamp(range*.035,.15,1.05));z=clamp(-r.p.z*.22,-1.35,1.35);}}else if(p.team===r.p.team){const aa=clamp(((p.attr?.attacking_awareness??70)-45)/55,0,1);const fwdBase=r.p.x+sign*(p.role===4?5.5:p.role===1?0.5:3.2+aa*4.0);let best=-Infinity;for(const dx of [-4,0,4,7])for(const dz of [-6,-3,0,3,6]){let cx=clamp(fwdBase+dx*sign,-18,19.2),cz=clamp(p.base[1]*sign*0.75+dz,-10.2,10.2);if(r.label==='PHẠT GÓC')cx=clamp(sign*(16.5-p.role*1.3)+dx*.25,-19,19.2);let space=Math.min(...this.eligible().filter(o=>o.team!==p.team).map(o=>distance(o,{x:cx,z:cz})));let sep=Math.min(...this.eligible().filter(o=>o.team===p.team&&o!==p).map(o=>distance(o,{x:cx,z:cz})));let fwdBonus=clamp((cx-r.p.x)*sign,-4,10)*(.22+.32*aa);let score=Math.min(space,7)+Math.min(sep,5)*.75+fwdBonus-distance(p,{x:cx,z:cz})*.16;if(score>best){best=score;x=cx;z=cz;}}}else{const q=this.players[r.p.team*5+p.role];x=q.x+sign*1.4;z=q.z;}if(p.team!==r.p.team&&r.label!=='PENALTY'&&distance({x,z},r.p)<3.2){let d=direction(x-r.p.x,z-r.p.z);if(!d[0]&&!d[1])d=[sign,0];x=r.p.x+d[0]*3.2;z=r.p.z+d[1]*3.2;}this.move(p,x,z,4.2,dt);}}
  slideContact(p,old,b){
    const q=this.owner;if(!q||q.team===p.team||p.slideHit)return false;
    const sx=p.x-old.x,sz=p.z-old.z;
    const gap=o=>{const k=clamp(((o.x-old.x)*sx+(o.z-old.z)*sz)/(sx*sx+sz*sz||1),0,1);return Math.hypot(o.x-old.x-k*sx,o.z-old.z-k*sz);};
    const footOld={x:old.x+p.fx*.78,z:old.z+p.fz*.78},footNew={x:p.x+p.fx*.78,z:p.z+p.fz*.78},vx=footNew.x-footOld.x,vz=footNew.z-footOld.z,t=clamp(((b.x-footOld.x)*vx+(b.z-footOld.z)*vz)/(vx*vx+vz*vz||1),0,1);const hit=b.y<.30&&Math.hypot(b.x-footOld.x-vx*t,b.z-footOld.z-vz*t)<.28+.20*clamp((ability(p,"sliding_tackle")-40)/90,0,1)+(rfSkill(p,"Strong Slide")?.18:0),body=gap(q)<.78;
    const [dx,dz]=direction(old.x-q.x,old.z-q.z),behind=dx*q.fx+dz*q.fz<-.55;
    if(body&&Math.random()<clamp((behind?.85:hit?.015:.72)/factor(p,"sliding_tackle"),.03,.98)){q.anim=Math.random()<clamp(.85-.35*factor(q,"balance"),.15,.8)?"fall":"evade";q.animTime=q.anim==="fall"?clamp(1.55-(ability(q,"strength")-40)*.017+((Number(q.rf?.d?.[4])||75)-75)*.012,.32,1.9)+.32:.45;q.rfFallDuration=q.animTime;q.fallLeft=q.animTime;this.foul(p,q,behind?'Xoạc từ phía sau':'Xoạc trúng người');return true;}
    if(hit&&Math.random()<clamp(.65+.34*clamp((ability(p,"sliding_tackle")-40)/90,0,1)+(rfSkill(p,"Strong Slide")?.12:0),.55,.995)){p.slideHit=true;this.stats.steals??=[0,0];this.stats.steals[p.team]++;this.addPStat(p,'steals',1);this.addPStat(p,'duelsWon',1);this.rfLastError={p:q,team:q.team,at:this.t};this.rfLastLostAt??=[-99,-99];this.rfLastLostAt[q.team]=this.t;this.owner=null;this.receiver=null;this.last=p;this.lastKick=this.t;Object.assign(b,{vx:p.fx*5.8,vz:p.fz*5.8,vy:.58,shot:false,curve:(p.fx*q.fz-p.fz*q.fx)*.55});q.anim="evade";q.animTime=.45;q.rfBumpTime=.34;q.rfBumpMax=.34;q.rfBumpX=p.fx*.75;q.rfBumpZ=p.fz*.75;p.slide=0;p.animTime=Math.min(p.animTime,.32);}
    else if(body){p.slideHit=true;p.slide=0;}
    return false;
  }
  move(p,tx,tz,speed,dt){
    if(this.pendingContact?.p===p&&this.pendingContact.turn){p.speed=0;return;}
    if(p.role===0&&this.owner!==p&&!p.slide&&p.saveStartZ==null){const dx=tx-p.x,dz=tz-p.z,d=Math.hypot(dx,dz);const v=Math.min(speed*(.45+ability(p,"sprint_speed")/140),d/Math.max(dt,.001));p.speed=d<.12?0:v;const step=Math.min(d,p.speed*dt);if(d>.001){p.x=clamp(p.x+dx/d*step,-20.55,20.55);p.z=clamp(p.z+dz/d*step,-11.55,11.55);p.stride+=step*3.3*(rfSig(p,"Close Control")?1.14:rfSig(p,"Explosive Dribbler")||rfSig(p,"Long Reach Defender")?.88:rfSig(p,"Calm Keeper")?1.08:1);}rfGKFace(p,this.ball,dt);return;}
    speed*=p.attr?(.45+ability(p,"sprint_speed")/140)*(this.owner===p?(.65+factor(p,"dribbling")*.35):1):1;const dx=tx-p.x,dz=tz-p.z,d=Math.hypot(dx,dz),desired=Math.min(speed,d/Math.max(dt,.001));
    const old=Math.atan2(p.fz,p.fx), angle=d>1e-6?Math.atan2(dz,dx):old;
    const turn=Math.atan2(Math.sin(angle-old),Math.cos(angle-old));
    const sliding=p.slide>0, receiving=!this.owner&&this.receiver===p&&speed>8, rate=sliding?18:receiving?11*factor(p,"agility"):clamp(8.5-p.speed*.65,3.2,8.5)*(.55+.45*factor(p,"agility"));
    const sigTurn=sliding?1:rfSig(p,"Elegant Controller")||rfSig(p,"Agile Defender")||rfSig(p,"Low Stance Defender")&&this.owner?.team!==p.team?1.08:rfSig(p,"Physical Controller")?.95:1;const a=old+clamp(turn,-dt*rate*sigTurn,dt*rate*sigTurn);
    const remaining=Math.abs(Math.atan2(Math.sin(angle-a),Math.cos(angle-a)));
    const target=desired*(sliding?1:Math.max(.12,Math.cos(remaining)));
    const _prevSpd=p.speed||0;
    const _oldAng=old;
    const blend=1-Math.exp(-dt*(target>p.speed?((p===this.active&&!this.demo?11.5:8.8)*Math.pow(factor(p,"acceleration"),1.65)):(remaining>1?16:24)));
    p.speed+=(target-p.speed)*blend;
    const _dAng=Math.atan2(Math.sin(a-_oldAng),Math.cos(a-_oldAng));
    const _instTurn=dt>.0001?clamp(_dAng/dt,-9,9):0;
    p.rfTurnVel=(p.rfTurnVel||0)+(_instTurn-(p.rfTurnVel||0))*Math.min(1,dt*14);
    const _instAcc=dt>.0001?clamp((p.speed-_prevSpd)/dt,-16,16):0;
    p.rfAccel=(p.rfAccel||0)+(_instAcc-(p.rfAccel||0))*Math.min(1,dt*10);
    if(d<1e-6)return;
    if(!(p.role===0&&p.anim==='dive'&&p.animTime>0)){p.fx=Math.cos(a);p.fz=Math.sin(a);}
    const step=Math.min(p.speed*dt,d);
    if(step>0.0001){p.x=clamp(p.x+Math.cos(a)*step,-20.55,20.55);p.z=clamp(p.z+Math.sin(a)*step,-11.55,11.55);p.stride+=step*3.3*(rfSig(p,"Close Control")?1.14:rfSig(p,"Explosive Dribbler")||rfSig(p,"Long Reach Defender")?.88:rfSig(p,"Calm Keeper")?1.08:1);}
  }
  intercept(p){const b=this.ball;if(p===this.receiver&&b.airPass&&p.header?.shoot&&rfSkill(p,"Accurate Touch")){const q=rfBikePlan(p,b);if(q)return {x:clamp(q.x,-20.5,20.5),z:clamp(q.z,-11.5,11.5)};}let best={x:b.x,z:b.z};for(let t=.06;t<=1.8;t+=.06){const air=b.y>.06||b.vy>0,drag=air?.32:.44,k=(1-Math.exp(-drag*t))/drag;let q={x:clamp(b.x+b.vx*k,-20.5,20.5),z:clamp(b.z+b.vz*k,-11.5,11.5)};best=q;const vmax=8.2*(.45+ability(p,"sprint_speed")/140),acc=9*Math.pow(factor(p,"acceleration"),1.7),reach=vmax*t+(Math.min(vmax,p.speed||0)-vmax)*(1-Math.exp(-acc*t))/acc;if(distance(p,q)<reach+.85&&Math.max(0,b.y+b.vy*t-4.9*t*t)<.8)break;}return best;}
  assignMarks(chasers){
    this.marks=new Map();const own=this.owner;if(!own)return;
    const team=1-own.team, ch=chasers[team], targets=this.eligible().filter(q=>q.team!==team&&q.role&&q!==own), used=new Set();
    if(ch&&ch.role)this.marks.set(ch.id,own);
    const awareness=p=>clamp((ability(p,'defensive_awareness')-40)/70+(p.team?([-.15,.02,.22,.50][this.difficulty]??0):0),0,1);
    if(own){for(const tmP of this.eligible().filter(q=>q.team===team&&q.role&&rfSkill(q,'Tackling Machine')&&(this.demo||q!==this.active))){const justLost=(this.t-(this.rfLastLostAt?.[team]??-99))<4.5;const oppAdv=own.x*(1-team*2)<4;if((justLost||oppAdv)&&distance(tmP,own)<(justLost?9.5:6.5)){const tv=rfTacklingMachineVal(tmP);if(this.t>=(tmP.rfTmFlashAt||0)){tmP.rfTmFlashAt=this.t+4.5;rfSkillFlash(tmP,'Tackling Machine');}this.move(tmP,own.x,own.z,(6.6+2.2*tv),0.016);if(distance(tmP,own)<1.05*rfSigReach(tmP)&&tmP.delay<=0&&!tmP.rfPoke)this.defend(tmP,false,false,false);}}}
    const defenders=this.eligible().filter(p=>p.team===team&&p.role&&p!==ch&&(this.demo||p!==this.active)).sort((a,b)=>awareness(b)-awareness(a));
    for(const p of defenders){const k=awareness(p);if(k<.12)continue;
      if(this.t>=(p.rfMarkDecisionAt||0)){p.rfMarkDecisionAt=this.t+(p.team?([2.2,1.5,.95,.55][this.difficulty]??1.4):1.4);p.rfMarkEnabled=Math.random()<Math.pow(k,.8);p.rfMarkDuplicate=k<.43&&(!p.team||this.difficulty<2)&&Math.random()<(.43-k)*.85;}
      if(!p.rfMarkEnabled)continue;
      const pool=p.rfMarkDuplicate?targets:targets.filter(q=>!used.has(q.id));let best=null,cost=Infinity;
      for(const q of pool){
        if(rfSkill(q,'Smart Running')){
          if(!p.rfSrCheck)p.rfSrCheck={};
          const rec=p.rfSrCheck[q.id];
          if(!rec||this.t>=rec.at){
            const defQ=clamp(((ability(p,'defensive_awareness')+ability(p,'interceptions'))/2-40)/90,0,1);
            const spotChance=clamp(0.28+0.58*defQ,0.28,0.86);
            p.rfSrCheck[q.id]={at:this.t+1.8,spotted:Math.random()<spotChance};
          }
          if(!p.rfSrCheck[q.id].spotted)continue;
        }
        const v=distance(p,q)+(q.x*(1-2*team)+21)*k*.22+(p.markId===q.id?0:1.5);if(v<cost){cost=v;best=q;}
      }
      if(best){this.marks.set(p.id,best);p.markId=best.id;used.add(best.id);}
    }
  }
  rfSmartAction(p,dt){
    if(!p.team||this.difficulty<1||this.setpiece||this.pendingContact||p.delay||p.fallLeft||p.fakeStun)return false;
    const k=this.difficulty/3,s=1-2*p.team,ps=this.eligible(),opp=ps.filter(o=>o.team!==p.team),gk=opp.find(o=>!o.role),mates=ps.filter(o=>o.team===p.team&&o!==p&&o.role),range=21-p.x*s;
    const space=q=>Math.min(12,...opp.map(o=>distance(o,q)));
    const lane=(q,shot=false)=>{const dx=q.x-p.x,dz=q.z-p.z,d=Math.hypot(dx,dz)||1;return Math.min(5,...opp.filter(o=>!shot||o.role).map(o=>{const t=clamp(((o.x-p.x)*dx+(o.z-p.z)*dz)/(d*d),0,1);return distance({x:o.x+o.fx*o.speed*t*.18*k,z:o.z+o.fz*o.speed*t*.18*k},{x:p.x+dx*t,z:p.z+dz*t})-t*k*.65;}));};
    const pressure=space(p),facing=q=>{const f=direction(q.x-p.x,q.z-p.z);return p.fx*f[0]+p.fz*f[1];};
    if(p.think>0)return false;
    const noiseScale=[2.8,1.8,.85,.18][this.difficulty]??1.2;
    const hasFwdOption=mates.some(q=>(q.x-p.x)*s>.8&&lane(q)>.95&&distance(p,q)>=1.4);
    const trapped=pressure<2.2&&!hasFwdOption;
    let best=null,score=-Infinity;const offer=(v,a)=>{v+=(Math.random()-.5)*noiseScale;if(v>score){score=v;best=a;}};
    for(const q of mates){const d=distance(p,q),l=lane(q),free=space(q),advance=(q.x-p.x)*s;if(d<1.4)continue;
      const dirBonus=advance>1.0?(1.6+Math.min(advance,10)*.24):(advance<-1.0?(trapped?.9:(-3.4-Math.min(-advance,8)*.30)):0);
      const _tps=this.rfTeamStyle(p.team);const psBonus=(p.rfActiveStyle==='Walling Target'&&q.rfActiveStyle?.includes('Winger')&&pressure<3.2?1.6:0)+(p.rfActiveStyle==='Build Up'&&l>1.35&&advance>-1?1.4:0)+(_tps==='possession'?(d>=4.2&&d<9.5&&l>.75?4.0:d>12.5?-2.8:d<3.2?-2.4:0):0)+(_tps==='quickcounter'?(advance>2.2?4.2:(advance<0&&!trapped?-2.6:0)):0)+(_tps==='highpress'&&advance>0.5?2.0:0)+(_tps==='wingrotation'?((Math.abs(q.z)>5.0?4.8:Math.abs(q.z)>3.5?2.8:0)+(q.z*p.z<-2?3.2:0)+(Math.abs(q.z)<2.2&&range>6?-2.2:0)):0)+(_tps==='pivottarget'&&q.role===4&&l>.65?5.8:0);
      const v=2.6+dirBonus+psBonus+Math.min(free,6)*.60+Math.min(l,3)*1.15-Math.max(0,d-14)*.18+facing(q)*.55+(pressure<2.5&&advance>=0?1.35:0);
      offer(v,()=>this.pass(p,false,direction(q.x-p.x,q.z-p.z),clamp((d-2.5)/24,.12,.85),l<.8&&d>8&&free>3&&advance>0));
      const lead={x:clamp(q.x+s*4,-19,19),z:q.z};if(advance>1.5&&space(lead)>2.3&&lane(lead)>1.05&&range>5.5)offer(v+(this.difficulty>=2?1.8:1.1)+(this.rfTeamStyle(p.team)==='quickcounter'?3.0:this.rfTeamStyle(p.team)==='possession'?-2.2:0),()=>this.pass(p,true,direction(q.x-p.x,q.z-p.z),clamp((d+3)/24,.22,.82),false));}
    const maxShotRange=this.difficulty===3?16:15;
    if(p.role&&range<maxShotRange&&Math.abs(p.z)<9){for(const z of [-1.85,-.8,.8,1.85]){const q={x:21*s,z},l=lane(q,true),face=facing(q);if(l<.72||face<-.28)continue;const _stShot=this.rfTeamStyle(p.team);const ghShot=(p.rfActiveStyle==='Goal Hunter'&&range<11?1.2:0)+(this.difficulty===3&&range<13?.85:0)+(_stShot==='possession'&&range>10.5?-3.2:0)+(_stShot==='highpress'&&range<12?1.5:0)+(_stShot==='pivottarget'&&p.role!==4&&range>9.5?-1.5:0);const v=11.0+ghShot-range*.42+Math.min(l,3)*.88+Math.min(2.6,Math.abs(z-(gk?.z||0)))*.75+face*1.25-Math.max(0,2-pressure)*1.4+(ability(p,'finishing')-75)*.05;offer(v,()=>this.shoot(p,clamp(.26+range*.036,.26,.78),z/2.65,false,range>8.5,direction(q.x-p.x,z-p.z)));}}
    if(p.role){const drvSpd=this.difficulty===3?8.2:this.difficulty===2?7.4:6.5;for(const dz of [-4,-2,0,2,4]){const q={x:clamp(p.x+s*3.5,-19.8,19.8),z:clamp(p.z+dz,-10,10)},free=space(q);if(free<1.1)continue;offer(3.5+Math.min(free,6)*.82+facing(q)*.65+(range>9?1.2:0)-(pressure<1.9?2.4:0)+(this.rfTeamStyle(p.team)==='wingrotation'&&range>6&&Math.abs(q.z)>Math.abs(p.z)?1.8:0),()=>this.move(p,q.x,q.z,drvSpd,dt));}}
    if(!best)return false;p.think=this.difficulty===3?(.09+Math.random()*.07):this.difficulty===2?(.16+Math.random()*.11):(.28+Math.random()*.20);best();return true;
  }
  ai(p,dt,chaser,receiver){
    const ball=this.ball,s=p.team?-1:1,own=this.owner,attacking=own&&own.team===p.team;
    let tx=p.x,tz=p.z,speed=3.7; if(p.team&&this.difficulty===0&&own!==p&&receiver!==p&&p.role&&p===chaser){p.beginnerWait=(p.beginnerWait??(this.t+.8+p.id%3*.3));if(this.t<p.beginnerWait){this.move(p,p.x,p.z,0,dt);return;}if(this.t>p.beginnerWait+2.5)p.beginnerWait=this.t+.45;}
    if(!own&&p.role===0&&this.last?.team===p.team&&this.last!==p&&!ball.shot&&(receiver===p||(ball.vx*s<-.15&&Math.abs(ball.z+ball.vz*Math.max(0,(-21*s-ball.x)/(ball.vx||.001)))<3.2))){const q=this.intercept(p);this.move(p,q.x,q.z,8.2,dt);return;}
    if(own===p){p.rfGiveGo=null;p.think-=dt;if(this.rfSmartAction(p,dt))return;
      if(p.role===0){if(p.think<0)this.pass(p);}
      else {let opp=this.eligible().filter(q=>q.team!==p.team&&q.role!==0).sort((a,b)=>distance(a,p)-distance(b,p))[0];
        const pressure=distance(p,opp);tx=20.4*s;tz=p.z*.34;speed=5.8;
        if(pressure<2.4){tz=clamp(p.z+(p.z>=opp.z?3.1:-3.1),-10,10);}
        const clearBreak=p.team&&21-p.x*s<17&&Math.abs(p.z)<8&& !this.eligible().some(o=>o.team!==p.team&&o.role&&(o.x-p.x)*s>-.6&&(o.x-p.x)*s<22-p.x*s&&Math.abs(o.z-p.z)<3.4);
        if(clearBreak){const range=21-p.x*s,gk=this.eligible().find(o=>o.team!==p.team&&!o.role),far=gk?.z>0?-1.65:1.65; if(range<8.5||(range<12&&distance(p,gk)<4)){this.shoot(p,range<4?.32:.56,far/2.65,false,false,direction(21*s-p.x,far-p.z));p.think=.5;return;}this.move(p,20*s,p.z*.45,8.2,dt);return;}
        if(p.think<0){const range=21-p.x*s,goalZ=this.players[(1-p.team)*5].z>0?-1.5:1.5;
          const lane=this.eligible().filter(o=>o.team!==p.team&&o.role).some(o=>{const dx=21*s-p.x,dz=goalZ-p.z,k=((o.x-p.x)*dx+(o.z-p.z)*dz)/(dx*dx+dz*dz||1);return k>0&&k<1&&Math.hypot(o.x-p.x-k*dx,o.z-p.z-k*dz)<1.05;});
          if(p.team&&pressure<2.2&&pressure>.7&&range<19&&this.t>(p.fakeAt||0)&&Math.random()<.14*(p.team?(this.difficulty+1)/4:1)){this.fakeShot(p,direction(s*.65,p.z>=opp.z?1:-1));return;}
          if(p.team&&pressure<2.6&&range>6&&this.t>=(p.knockAt||0)&&Math.random()<.16*(this.difficulty+1)/4){let best=null,score=-Infinity;for(const dz of [-.8,-.35,0,.35,.8]){const f=direction(s,dz),q={x:p.x+f[0]*5,z:p.z+f[1]*5};if(Math.abs(q.x)>19||Math.abs(q.z)>10)continue;let space=Math.min(...this.eligible().filter(o=>o.team!==p.team).map(o=>Math.min(distance(o,q),distance(o,{x:p.x+f[0]*2.5,z:p.z+f[1]*2.5}))));if(space>score){score=space;best=f;}}if(best&&score>1.65&&this.knockOn(p,best))return;}
          if(range<16&&Math.abs(p.z)<9&&pressure>.85&&(!lane||(Math.abs(p.z)>3.5&&range>6))){const wantsCurl=(Math.abs(p.z)>3.5&&range>6)||(Math.abs(p.z)<3.8&&range>3&&range<11&&Math.abs(this.players[(1-p.team)*5].z)>.65&&Math.random()<.48);if(wantsCurl&&Math.abs(p.fz)<.87&&pressure>2.0){const side=-Math.sign(p.z||this.players[(1-p.team)*5].z||1);this.move(p,p.x,p.z+side*2,3.6,dt);p.think=.04;return;}const curl=wantsCurl&&Math.abs(p.fz)>.65,drive=!curl&&range>8;const far=curl&&Math.abs(p.z)>=3.8?-Math.sign(p.z)*1.65:goalZ;this.shoot(p,range<5?.25:.48+Math.random()*.22,far/2.65,curl,drive,curl?direction(21*s-p.x,far-p.z):null);}
          else if(pressure<2.8||lane&&range<13||Math.abs(p.z)>10||Math.random()<.18){const mates=this.eligible().filter(q=>q.team===p.team&&q!==p&&q.role);const open=mates.filter(q=>(q.x-p.x)*s>2&&this.eligible().every(o=>o.team===p.team||distance(o,{x:q.x+s*4,z:q.z})>2.4));const through=open.length>0&&range>7;const target=(through?open:mates).sort((a,b)=>distance(a,p)-distance(b,p))[0];let blocked=false;if(target){const [fx,fz]=direction(target.x-p.x,target.z-p.z),d=distance(target,p);blocked=this.eligible().some(o=>o.team!==p.team&&(o.x-p.x)*fx+(o.z-p.z)*fz>1&&(o.x-p.x)*fx+(o.z-p.z)*fz<d&&Math.abs((o.x-p.x)*fz-(o.z-p.z)*fx)<1.4);}this.pass(p,through,target?direction(target.x-p.x,target.z-p.z):null,.35+Math.random()*.3,blocked&&target&&distance(target,p)>6);}
          p.think=(.48+Math.random()*.42)*(p.team?this.bot.reaction:1);}
      }
    }else if(p.rfGiveGo&&this.t<p.rfGiveGo.until&&own&&own.team===p.team&&own!==p&&p.role){this.move(p,p.rfGiveGo.x,p.rfGiveGo.z,8.9,dt);return;}else if(!own&&receiver===p){const q=this.intercept(p);this.move(p,q.x,q.z,ball.through?8.2:8.2,dt);return;}else if(p.role===0){
      if(p.rfActiveStyle!=="Defensive GK"&&own&&own.team!==p.team&&own.x*s< -15&&Math.abs(own.z)<5.5&&own.fx*s<-.15){const cover=this.eligible().some(q=>q.team===p.team&&q.role&&q.x*s<own.x*s-0.8&&distance(q,own)<5);if(!cover&&distance(p,own)<5.5&&distance(p,own)<distance(own,{x:-21*s,z:0})+1){const gx=-20*s, d=distance(own,{x:gx,z:0});const f=direction(own.x-gx,own.z);tx=gx+f[0]*Math.min(4,d*.55);tz=f[1]*Math.min(4,d*.55);this.move(p,tx,tz,7.2+1.6*clamp((ability(p,"gk_positioning")-40)/70,0,1),dt);if(distance(p,ball)<2.4&&this.guard<=0&&!p.delay)this.defend(p,false,true);return;}}
      if(!own&&ball.vx*s<-.15&&this.last?.team!==p.team){
        const reflex=ability(p,"gk_reflexes"),div=clamp((ability(p,"gk_diving")-40)/70,0,1),pos=clamp((ability(p,"gk_positioning")-40)/70,0,1),reaction=clamp(.16-(reflex-40)*.0018,.075,.16);
        if(this.t-this.lastKick>=reaction*(rfSkill(p,"Spider's Sense")?.90:1)){let x=ball.x,z=ball.z,y=ball.y,vx=ball.vx,vz=ball.vz,vy=ball.vy,w=(ball.curve||0)*(rfSkill(p,"Spider's Sense")?.88:.75),hit=null,goalHit=null;const plane=clamp(p.x*s,-20.4,-17)*s,gPlane=-20.75*s,h=.015;
          for(let i=0;i<110;i++){const ox=x,oz=z,oy=y;if(y>.02){w*=Math.exp(-h*.28);const a=w*h,xx=vx;vx=xx*Math.cos(a)-vz*Math.sin(a);vz=xx*Math.sin(a)+vz*Math.cos(a);}x+=vx*h;z+=vz*h;y+=vy*h-4.9*h*h;vy-=9.8*h;if(y<0){y=0;vy=vy<-.95?-vy*.38:0;}const drag=Math.exp(-h*(y>.06?.32:.44));vx*=drag;vz*=drag;if(!hit&&ox*s>=plane*s&&x*s<=plane*s){const k=(plane-ox)/(x-ox||1);hit={z:oz+(z-oz)*k,y:oy+(y-oy)*k,t:(i+k)*h};}if(!goalHit&&ox*s>=gPlane*s&&x*s<=gPlane*s){const k=(gPlane-ox)/(x-ox||1);goalHit={z:oz+(z-oz)*k,y:oy+(y-oy)*k,t:(i+k)*h};break;}}
          const _h=hit||goalHit;
          if(_h&&Math.abs(_h.z)<3.5&&_h.y<2.8&&p.x*s<=-17.0){const target=clamp(_h.z,-2.35,2.35),delta=target-p.z;const lowShot=_h.y<=.55;const saveLead=lowShot?clamp(.22+reflex*.003,.34,.55):.56;if(_h.t<=saveLead&&p.animTime<=0&&this.t>=(p.nextDiveAt||0)){if(!hit&&goalHit)p.x=clamp(p.x-s*.45,-20.55,20.55);gkStart(p,lowShot,delta,this.t,_h.y);return;}if(_h.t<=saveLead){p.speed=0;return;}const max=(4+7.4*div+2*pos)*(.45+ability(p,"sprint_speed")/140)*(1+.18*pos)*(rfSkill(p,"Spider's Sense")?.88:1);const v=Math.min(max,Math.abs(delta)/Math.max(dt,.001));p.speed+=(v-p.speed)*(1-Math.exp(-dt*9*Math.pow(factor(p,"acceleration"),1.7)*(1+.45*pos)));const step=Math.sign(delta)*Math.min(Math.abs(delta),p.speed*dt);p.z+=step;if(!hit&&goalHit)p.x-=s*Math.min(.6,p.speed*dt*.45);const f=direction(ball.x-p.x,ball.z-p.z);if(!(p.anim==='dive'&&p.animTime>0)){p.fx=f[0];p.fz=f[1];}return;}
        }
      }
      if(!own&&!ball.shot&&this.last&&this.last.team!==p.team&&ball.airPass&&ball.rfCross&&rfSkill(p,"Long Handling")){const hS=clamp((ability(p,"gk_handling")-40)/90,0,1),jS=clamp((ability(p,"jumping")-40)/90,0,1),pS=clamp((ability(p,"sprint_speed")-40)/90,0,1),q=this.intercept(p);if(rfIsDefGK(p)){if((ball.x*s<-11.5&&Math.abs(ball.z)<9.0)||(q.x*s<=-17.35&&Math.abs(q.z)<=7.7)){const lhTx=clamp(q.x*s,-20.2,-17.35)*s,lhTz=clamp(q.z,-5.5,5.5);this.move(p,lhTx,lhTz,7.4+1.8*pS,dt);const f=direction(ball.x-p.x,ball.z-p.z);if(!(p.anim==="dive"&&p.animTime>0)){p.fx=f[0];p.fz=f[1];}if(distance(p,ball)<1.85+.45*hS&&ball.y<2.65+.55*jS&&ball.x*s<=-13.7&&Math.abs(ball.z)<=7.7){rfSkillFlash(p,"Long Handling");if(Math.random()<.55+.38*hS){this.give(p);if(this.owner===p){p.holding=true;p.anim="catch";p.animTime=.65;p.rfReboundAt=null;this.stats.saves[p.team]++;this.addPStat(p,"saves",1);this.setRestart(p,"THỦ MÔN PHÁT BÓNG");}return;}p.anim="airCatch";p.animTime=.64;this.last=p;this.lastKick=this.t;Object.assign(ball,{vx:s*(7.5+3.0*hS),vz:(ball.z>=0?1:-1)*(4.0+2.5*hS),vy:2.4,shot:false,airPass:false,rfCross:false});this.stats.saves[p.team]++;this.addPStat(p,"saves",1);this.addPStat(p,"clearances",1);this.event("rfSave");return;}return;}}else if(rfIsOffGK(p)){if((ball.x*s<-8.5&&Math.abs(ball.z)<9.5)||(q.x*s<=-12.5&&Math.abs(q.z)<=8.2)){const lhTx=clamp(q.x*s,-20.2,-9.5)*s,lhTz=clamp(q.z,-8.2,8.2);this.move(p,lhTx,lhTz,8.2+2.0*pS,dt);const f=direction(ball.x-p.x,ball.z-p.z);if(!(p.anim==="dive"&&p.animTime>0)){p.fx=f[0];p.fz=f[1];}if(distance(p,ball)<1.95+.45*hS&&ball.y<2.55+.55*jS){const inBox=p.x*s<=-13.7&&Math.abs(p.z)<=7.7&&ball.x*s<=-13.7&&Math.abs(ball.z)<=7.7;rfSkillFlash(p,"Long Handling");if(inBox){if(Math.random()<.42+.45*hS){this.give(p);if(this.owner===p){p.holding=true;p.anim="catch";p.animTime=.65;p.rfReboundAt=null;this.stats.saves[p.team]++;this.addPStat(p,"saves",1);this.setRestart(p,"THỦ MÔN PHÁT BÓNG");}return;}p.anim="airCatch";p.animTime=.64;this.last=p;this.lastKick=this.t;Object.assign(ball,{vx:s*(8.5+3.5*hS),vz:(ball.z>=0?1:-1)*(4.5+2.5*hS),vy:2.6,shot:false,airPass:false,rfCross:false});this.stats.saves[p.team]++;this.addPStat(p,"saves",1);this.addPStat(p,"clearances",1);this.event("rfSave");return;}p.anim="header";p.animTime=.45;this.last=p;this.lastKick=this.t;Object.assign(ball,{vx:s*(9.0+3.0*hS),vz:(ball.z>=0?1:-1)*(3.5+2.5*hS),vy:3.1,shot:false,airPass:false,rfCross:false});this.addPStat(p,"clearances",1);this.event("header",.8);return;}return;}}}
      if(!own&&p.rfActiveStyle!=="Defensive GK"&&ball.x*s<-13.7&&Math.abs(ball.z)<7.7&&ball.y<1.1){const q=this.intercept(p),gap=distance(p,q),opp=Math.min(...this.eligible().filter(o=>o.team!==p.team).map(o=>distance(o,q)));if(q.x*s<-13.7&&Math.abs(q.z)<7.7&&gap<5&&gap+1.2<opp){this.move(p,q.x,q.z,7.6,dt);const f=direction(ball.x-p.x,ball.z-p.z);if(distance(p,ball)<1.5){if(!(p.anim==='dive'&&p.animTime>0)){p.fx=f[0];p.fz=f[1];}if(p.animTime<=0&&this.t>=(p.nextDiveAt||0)&&this.last?.team!==p.team){gkStart(p,ball.y<=.55&&ball.vy<=1.5,ball.z-p.z,this.t,ball.y);}}return;}}
      const threat=ball.x*s<-5&&!attacking;const _deepWide=ball.x*s<-13.0&&Math.abs(ball.z)>3.0;const _gkLine=p.rfActiveStyle==='Defensive GK'?20.15:(_deepWide?clamp(20.25-Math.max(0,5.5-Math.abs(ball.z))*.12,19.35,20.35):19.1);tx=-s*_gkLine;tz=threat?clamp(ball.z*(_deepWide?.34:.28),_deepWide?-1.78:-1.65,_deepWide?1.78:1.65):0;const gap=Math.hypot(tx-p.x,tz-p.z);if(gap<(threat?.32:.85)){p.speed=0;rfGKFace(p,ball,dt);return;}speed=(p.x*s>-18.6||Math.abs(p.z)>2.0)?11.5:threat?6.2:4.8;
    }else if(!own&&ball.airPass&&this.rfAerialTarget?.p===p&&this.rfAerialTarget.kick===this.lastKick){tx=this.rfAerialTarget.x;tz=this.rfAerialTarget.z;speed=8.8;}else if(own&&own.team!==p.team&&this.rfHpHelpers?.[p.team]===p){tx=clamp(own.x,-20.2,20.2);tz=clamp(own.z,-11.2,11.2);speed=9.2;p.rfJockey=false;this.move(p,tx,tz,speed,dt);if(distance(p,own)<1.05*rfSigReach(p)&&!p.delay&&!p.rfPoke)this.defend(p,false);return;}else if(p.team&&this.rfAntiStall&&own&&own.team===0&&p===this.rfStallHelper){const trap=direction(-own.x,-own.z);tx=clamp(own.x+trap[0]*1.15,-20.2,20.2);tz=clamp(own.z+trap[1]*1.15,-11.2,11.2);speed=this.difficulty===3?8.8:8.0;p.rfJockey=false;this.move(p,tx,tz,speed,dt);if(distance(p,own)<1.05*rfSigReach(p)&&!p.delay&&!p.rfPoke)this.defend(p,false);return;}else if((!own&&receiver&&receiver.team===p.team?p===receiver:!attacking&&p===chaser)){
      const lead=p.team?(this.difficulty===3?.25:.10+this.difficulty*.04):.10;if(own&&own.team!==p.team&&p.role){
        const dOwn=distance(p,own),s=1-2*p.team,gx=-21*s,gf=direction(gx-own.x,-own.z);
        const tmOn=rfSkill(p,'Tackling Machine');
        // Human-like defender reaction delay & cut overshoot (prevents instant glue-tracking)
        const defQ=clamp(((ability(p,'defensive_awareness')+ability(p,'agility'))/2-40)/90,0,1);
        const reactGap=clamp(.28-.14*defQ-(p.team?(this.difficulty===3?.11:this.difficulty*.025):0),.07,.30);
        if(!p.rfTrack||p.rfTrack.id!==own.id){p.rfTrack={id:own.id,x:own.x,z:own.z,fx:own.fx,fz:own.fz,spd:own.speed||0,at:this.t};}
        const dot=p.rfTrack.fx*own.fx+p.rfTrack.fz*own.fz;
        const cut=dot<.58&&(own.speed||0)>1.6;
        if(cut&&this.t>=p.rfTrack.at){p.rfTrack.at=this.t+reactGap+(p.rfTrack.cutExtra||.10);p.rfTrack.cutExtra=0;}
        else if(this.t>=p.rfTrack.at){p.rfTrack.x=own.x;p.rfTrack.z=own.z;p.rfTrack.fx=own.fx;p.rfTrack.fz=own.fz;p.rfTrack.spd=own.speed||0;p.rfTrack.at=this.t+reactGap*.65;p.rfTrack.cutExtra=.10;}
        const tk=p.rfTrack;
        const stallPress=p.team&&this.rfAntiStall&&own.team===0;
        if(!stallPress&&!tmOn&&dOwn>1.35&&dOwn<3.8&&own.fx*s<0.25&&(own.speed||0)>=1.3){tx=clamp(tk.x+gf[0]*1.55,-20,20);tz=clamp(tk.z+gf[1]*1.55,-11,11);speed=clamp((tk.spd||2)*0.90,2.2,5.0);p.rfJockey=true;}
        else{const q=stallPress?{x:ball.x,z:ball.z}:{x:tk.x+tk.fx*tk.spd*lead,z:tk.z+tk.fz*tk.spd*lead};tx=q.x;tz=q.z;speed=stallPress?(7.8+2.0*this.rfAggression(p)):(tmOn?8.6:6.4+2.1*this.rfAggression(p));if(p.team&&this.difficulty===3)speed=Math.max(speed,stallPress?8.6:7.4);if(!stallPress&&this.t<tk.at-reactGap*.4)speed*=.86;p.rfJockey=false;}
      }else{const q=own?{x:own.x+own.fx*own.speed*lead,z:own.z+own.fz*own.speed*lead}:this.intercept(p);tx=q.x;tz=q.z;speed=own?6.6+2.2*this.rfAggression(p):8.8;p.rfJockey=false;}
    }else{let role=p.role;
      if(p.rfForm!==undefined){const q=this.styleTarget(p,!!(attacking||!own&&this.last?.team===p.team),this.tactical(p,!!(attacking||!own&&this.last?.team===p.team)));const mark=this.marks?.get(p.id);if(own&&own.team!==p.team&&p.rfActiveStyle==='Flexible Back'&&p.x*s>own.x*s-2){q.x=clamp(own.x*s-5,-19,-5)*s;q.z=clamp(own.z*.45,-6,6);}else if(own&&own.team!==p.team&&mark){const k=clamp((ability(p,'defensive_awareness')-40)/70,0,1);
        if(!p.rfMT||p.rfMT.id!==mark.id||this.t>=p.rfMT.at){p.rfMT={id:mark.id,x:mark.x,z:mark.z,at:this.t+(.22-.10*k)};}
        const _st=p.rfActiveStyle||'';
        // Playstyle-driven futsal defending: zone anchor vs press balance
        const _zr=_st==='Build Up'?3.2:_st==='Flexible Back'?4.6:_st==='Cling Winger'?5.2:/Target Winger|Flexible Winger/.test(_st)?4.2:3.8;
        const _mw=_st==='Build Up'?(.16+.12*k):_st==='Flexible Back'?(.28+.16*k):_st==='Cling Winger'?(.36+.18*k):/Target Winger|Flexible Winger/.test(_st)?(.24+.14*k):(.20+.12*k);
        const _mg=_st==='Cling Winger'?1.18:_st==='Build Up'?1.55:1.34;
        const qx0=q.x,qz0=q.z,gx=-21*s,f=direction(gx-p.rfMT.x,-p.rfMT.z),mx=p.rfMT.x+f[0]*_mg,mz=p.rfMT.z+f[1]*_mg;
        const mDist=Math.hypot(mx-qx0,mz-qz0),zoneFade=mDist>_zr?clamp(1-(mDist-_zr)/3.2,0.10,1):1,w=_mw*zoneFade;
        q.x=qx0*(1-w)+mx*w;q.z=qz0*(1-w)+mz*w;
        // Weak-side wingers tuck inward to protect futsal central passing lane
        if(/Target Winger|Flexible Winger/.test(_st)&&own&&Math.sign(own.z||1)!==Math.sign(q.z||1)&&Math.abs(own.z)>3.0)q.z*=.76;}if(p.team&&this.difficulty>=1&&own&&own.team!==p.team&&this.rfAdapt){
          const ad=this.rfAdapt,tot=ad.left+ad.right+ad.center;
          if(tot>3){
            const ak=this.difficulty/3,flankBias=(ad.right-ad.left)/tot;
            q.z=clamp(q.z+flankBias*2.1*ak,-9.5,9.5);
            if(ad.center/tot>.52&&p.rfRole==='FIXO')q.x=clamp(q.x+1.3*ak*s,-19,19);
          }
        }
        if(p.team&&this.difficulty>=1&&own&&own.team!==p.team&&mark){const mw=[0,.24,.42,.62][this.difficulty]??.30,goal={x:-21*s,z:0};const threat=mark.x*s<-4;const anchor=threat?goal:own;const f=direction(anchor.x-mark.x,anchor.z-mark.z);const dist=threat?1.45:1.65;q.x=q.x*(1-mw)+(mark.x+f[0]*dist)*mw;q.z=q.z*(1-mw)+(mark.z+f[1]*dist)*mw;}
        const gap=distance(p,q), forward=(q.x-p.x)*s, ownSpeed=own?.speed||0;
        const defensive=own&&own.team!==p.team, cover=this.eligible().filter(o=>o!==p&&o.team===p.team&&o.role&&o.x*s<own?.x*s-1).length;
        const urgentAttack=attacking&&gap>2.2&&forward>1.2&&ownSpeed>5.5;
        const urgentDefense=defensive&&gap>1.0&&(forward<-.5||this.rfTeamStyle(p.team)==='quickcounter'||(p.rfActiveStyle==='The Destroyer'&&own.x*s<-2.5))&&(p.rfActiveStyle==='Flexible Back'||p.rfActiveStyle==='The Destroyer'||p.rfActiveStyle==='Cling Winger'||this.rfTeamStyle(p.team)==='quickcounter'||ownSpeed>5||(p.rfActiveStyle==='Build Up'&&cover===0));
        const urgentMark=defensive&&mark&&gap>3&&mark.speed>5.5;
        const _awP=clamp((ability(p,attacking?'attacking_awareness':'defensive_awareness')-45)/55,0,1);let pace=gap<.45?1.8+0.6*_awP:gap<1.8?3.6+0.9*_awP:5.8+1.1*_awP;
        if(p.team&&defensive&&gap>1.4){if(this.difficulty===3)pace=Math.max(pace,7.4);else if(this.difficulty===2)pace=Math.max(pace,6.2);}
        const _tpsP=this.rfTeamStyle(p.team);if(_tpsP==='quickcounter'&&gap>1.0)pace=Math.max(pace,9.4);else if(_tpsP==='highpress'&&defensive)pace=Math.max(pace,9.0);if(p.rfActiveStyle==='The Destroyer'&&defensive&&own?.x*s<-2.5)pace=Math.max(pace,8.2);if(urgentAttack||urgentDefense||urgentMark)pace=Math.max(pace,p.team&&this.difficulty===3?9.0:8.6);else if(gap>5)pace=Math.max(pace,p.team&&this.difficulty===3?7.8:6.7);
        if((p.energy??1)<.25&&!urgentDefense)pace=Math.min(pace,7.8);
        this.move(p,q.x,q.z,pace,dt);if(this.rfAutoSlide(p,own,dt))this.defend(p,false,true);else if(defensive&&p.rfActiveStyle==='Cling Winger'&&distance(p,own)<1.4)this.defend(p,false);return;}

      if(attacking||!own&&this.last&&this.last.team===p.team){
        const ahead=role===1?-7:role===4?8:4, bx=clamp(ball.x*s+ahead,-13,role===1?6:15)*s,bz=role===1?ball.z*.25:role===4?-ball.z*.35:p.base[1]*s;
        if(p.plan&&this.t<p.plan.until&&p.plan.owner===own?.id){this.move(p,p.plan.x,p.plan.z,role===1?7.6:8.2,dt);return;}let best=-Infinity;for(const dx of [-5,-2,0,2,5])for(const dz of [-5,-2,0,2,5]){let q={x:clamp(bx+dx*s,-17,17),z:clamp(bz+dz,-9,9)};let space=Math.min(...this.eligible().filter(o=>o.team!==p.team).map(o=>distance(o,q)));let sep=Math.min(...this.eligible().filter(o=>o.team===p.team&&o!==p).map(o=>distance(o,q)));let lane=0;const [lx,lz]=direction(q.x-ball.x,q.z-ball.z),ld=distance(q,ball);for(const o of this.eligible()){if(o.team===p.team)continue;let ox=o.x-ball.x,oz=o.z-ball.z,along=ox*lx+oz*lz;if(along>0&&along<ld&&Math.abs(ox*lz-oz*lx)<1.3)lane+=2;}let score=-lane+Math.min(space,7)*1.4+Math.min(sep,6)*.8-distance(p,q)*.18-Math.hypot(dx,dz)*.3;if(score>best){best=score;tx=q.x;tz=q.z;}}speed=role===1?7.6:8.2;p.plan={x:tx,z:tz,until:this.t+.22,owner:own?.id};
      }else{
        let mark=this.marks.get(p.id)||this.players[(1-p.team)*5+role];tx=clamp(mark.x-s*1.65,-17,17);tz=clamp(mark.z*.86+ball.z*.14,-9,9);speed=8.5;
      }
    }
    this.move(p,tx,tz,speed,dt);if(p.role===0&&this.owner!==p)rfGKFace(p,ball,dt);if(!attacking&&p.role&&p===chaser){
      if(this.rfAutoSlide(p,own,dt))this.defend(p,false,true);
      else if(!p.rfJockey||(own&&distance(p,own)<1.32)||(own&&(own.speed||0)<2.1)||rfSkill(p,'Tackling Machine'))this.defend(p,false);
    }
  }
  rfAutoSlide(p,own,dt){
    if(!own||own.team===p.team||!p.role||(!p.team&&p===this.active&&!this.demo)||p.delay||p.slide||p.fallLeft||p.fakeStun||this.guard>0||this.setpiece||this.t<(p.rfSlideCheck||0))return false;
    const b=this.ball,d=distance(p,b),[dx,dz]=direction(p.x-own.x,p.z-own.z),angle=dx*own.fx+dz*own.fz;
    const strong=rfSkill(p,"Strong Slide");if(d<.85||d>(strong?3.0:2.5)||b.y>.3||angle<-.25)return false;
    p.rfSlideCheck=this.t+.85;
    const skill=clamp((ability(p,"sliding_tackle")-40)/70,0,1),s=1-2*p.team;
    const cover=this.eligible().some(q=>q!==p&&q.team===p.team&&q.role&&q.x*s<own.x*s-1&&distance(q,own)<5);
    const urgent=!cover&&own.x*s<-8, booked=(p.rfYellows||0)>0;
    if(angle<-.55&&(!urgent||booked))return false;
    if(booked&&angle<.25)return false; if(!urgent&&angle<-.05)return false; const lead=clamp((d-.65)/(strong?11:8),0,.28),aim={x:b.x+own.fx*own.speed*lead,z:b.z+own.fz*own.speed*lead},f=direction(aim.x-p.x,aim.z-p.z),bodyAlong=(own.x-p.x)*f[0]+(own.z-p.z)*f[1],ballAlong=distance(p,aim),bodySide=Math.abs((own.x-p.x)*f[1]-(own.z-p.z)*f[0]);if(bodyAlong>0&&bodyAlong<ballAlong-.35&&bodySide<.65)return false;
    const aggression=this.rfAggression(p);const chance=clamp((strong?1.65:1)*(.008+.32*aggression**2)*(p.role===4?.55:p.role===1?1:.8)*(.80+.20*skill)*(urgent?1.2:1)*(booked?.45:1),0,.92);
    return Math.random()<chance;
  }
  separate(){
    const ps=this.eligible();
    for(let pass=0;pass<10;pass++){
      let worst=0;
      for(let i=0;i<ps.length;i++)for(let j=i+1;j<ps.length;j++){
        let a=ps[i],b=ps[j],dx=a.x-b.x,dz=a.z-b.z,d=Math.hypot(dx,dz);
        if(d>=0.78)continue;worst=Math.max(worst,0.78-d);
        if(d<1e-6){let angle=(i*7+j*3)*2.39996;dx=Math.cos(angle);dz=Math.sin(angle);}else{dx/=d;dz/=d;}
        const gap=0.78-d;
        const pwr=q=>clamp((ability(q,"strength")+ability(q,"balance"))/2,40,130);
        const pa=pwr(a),pb=pwr(b);
        let shareA=pb/(pa+pb),shareB=pa/(pa+pb);
        if(a===this.owner&&a.rfShielding&&b.team!==a.team&&!(a.team===0&&this.rfAntiStall)){const res=clamp(.12+(100-pa)*.0012,.08,.24);shareA=res;shareB=1-res;}
        else if(b===this.owner&&b.rfShielding&&a.team!==b.team&&!(b.team===0&&this.rfAntiStall)){const res=clamp(.12+(100-pb)*.0012,.08,.24);shareB=res;shareA=1-res;}
        const push=gap*1.04;
        a.x=clamp(a.x+dx*push*shareA,-20.55,20.55);a.z=clamp(a.z+dz*push*shareA,-11.55,11.55);
        b.x=clamp(b.x-dx*push*shareB,-20.55,20.55);b.z=clamp(b.z-dz*push*shareB,-11.55,11.55);
        if(pass===0&&a.team!==b.team&&a.role&&b.role&&!a.fallLeft&&!b.fallLeft&&!a.slide&&!b.slide&&((a.speed||0)>1.6||(b.speed||0)>1.6)){
          const da=ability(a,"strength")*.62+ability(a,"balance")*.38;
          const db=ability(b,"strength")*.62+ability(b,"balance")*.38;
          const diff=da-db,aWin=diff>=0,win=aWin?a:b,lose=aWin?b:a,adiff=Math.abs(diff);
          if(this.t>=(a.rfDuelAt||0)&&this.t>=(b.rfDuelAt||0)){
            const dir=aWin?-1:1,knock=clamp(.10+adiff*.010,.08,.34);
            lose.x=clamp(lose.x+dx*dir*knock,-20.55,20.55);lose.z=clamp(lose.z+dz*dir*knock,-11.55,11.55);
            win.x=clamp(win.x-dx*dir*knock*.22,-20.55,20.55);win.z=clamp(win.z-dz*dir*knock*.22,-11.55,11.55);
            win.speed=(win.speed||0)*(.90);lose.speed=(lose.speed||0)*(.70);
            const _imp=clamp(.45+adiff*.022,.45,1.15);
            lose.rfBumpTime=Math.max(lose.rfBumpTime||0,.36);lose.rfBumpMax=.36;lose.rfBumpX=dx*dir*_imp;lose.rfBumpZ=dz*dir*_imp;
            win.rfBumpTime=Math.max(win.rfBumpTime||0,.20);win.rfBumpMax=.20;win.rfBumpX=-dx*dir*_imp*.35;win.rfBumpZ=-dz*dir*_imp*.35;
            if(adiff>=10&&!lose.fakeStun){lose.fakeStun=.24+clamp(adiff-10,0,20)*.012;lose.fakeTurn=null;}
            a.rfDuelAt=b.rfDuelAt=this.t+.58;
          }
        }
      }if(worst<.002)break;
    }
  }
  rfAggression(p){const _tps=this.rfTeamStyle(p.team);const _b=_tps==='highpress'?.42:_tps==='quickcounter'?-.18:_tps==='possession'?-.10:0;return clamp(((p.attr?.aggressive??80)-40)/90+_b+(p.rfActiveStyle==='The Destroyer'?.18:0),0,1);}
  rfPressEligible(p,own,dt){
    if(!own||own.team===p.team){p.rfPursuit=null;return true;}
    if(p.team&&this.rfAntiStall&&own.team===0){if(p.rfPursuit){p.rfPursuit.until=0;p.rfPursuit.lost=0;}return true;}
    const a=this.rfAggression(p),d=distance(p,own);let r=p.rfPursuit;
    if(!r||r.owner!==own){r=p.rfPursuit={owner:own,gap:d,lost:0,until:0,engaged:false};}
    if(d<2.5){r.until=0;r.lost=0;}
    if(r.engaged&&d>3.5+5*a){r.lost=clamp(r.lost+(d>r.gap+.015?dt: d<r.gap-.015?-dt*2:dt*.35),0,8);if(r.lost>.45+2.8*a||d>6+12*a){r.until=this.t+1.4+2.6*(1-a);r.lost=0;r.engaged=false;}}
    r.gap=d;return this.t>=r.until;
  }
  styleChasePenalty(p){return /Beast in Box|Target Winger/.test(p.rfActiveStyle||"")?5:0;}
  chaseCost(p){let q=this.intercept(p);return distance(p,q)/(8.8*factor(p,"sprint_speed"))+distance(p,this.ball)*.025+(p.retreat>0?2:0);}
  goalNetPhysics(dt){const b=this.ball,s=this.goalNetSide||1; if(!s)return; b.x+=b.vx*dt;b.z+=b.vz*dt;b.y+=b.vy*dt-4.9*dt*dt;b.vy-=9.8*dt;const hit=(key,u,y,v)=>{if(!this.rfGoalNetSoundPlayed){this.rfGoalNetSoundPlayed=true;this.event('net',Math.abs(v));}this.netHit={key,u,y,force:Math.sign(v)*clamp(Math.abs(v)*.11,.25,2.45),time:performance.now()/1000};};const back=(this.stadium===1?21.95:22.81)-.20625;if(b.x*s>=back){hit("goal"+s,b.z,b.y+.2,b.vx);b.x=s*back;b.vx*=-.22;b.vz*=.72;b.vy*=.62;}if(Math.abs(b.z)>=2-.20625&&b.x*s>21){const z=Math.sign(b.z);hit("goalSide"+s+":"+z,b.x,b.y+.2,b.vz);b.z=z*(2-.20625);b.vz*=-.18;}if(b.y<0){b.y=0;if(b.vy<-.8)this.event('bounce',-b.vy);b.vy=b.vy<-.8?-b.vy*.3:0;}if(b.x*s<21.05){b.x=s*21.05;b.vx=0;}const drag=Math.exp(-dt*1.45);b.vx*=drag;b.vz*=drag;}
  celebrate(side){this.rfGoalNetSoundPlayed=false;this.goalNetSide=side===0?1:-1; if(Math.abs(this.ball.vx)<2)this.ball.vx=this.goalNetSide*5;const prevFor=this.score[side],prevOpp=this.score[1-side];this.score[side]++;const nowFor=this.score[side];this.stats.shotsOnTarget??=[0,0];this.stats.shotsOnTarget[side]++;const isOpener=prevFor===0&&prevOpp===0;const isEqualizer=nowFor===prevOpp;const isLead=prevFor<=prevOpp&&nowFor>prevOpp;const isLate=(this.left||0)<=75;const isComeback=prevFor<prevOpp&&nowFor>=prevOpp;const clutchGoal=(isOpener?2.0:0)+(isEqualizer?2.2:0)+(isLead?1.6+(isLate?1.4:0):0)+(isComeback&&!isEqualizer?.8:0);const clutchAst=clutchGoal*.45;if(this.goalTouch&&this.goalTouch.team===side){const gp=this.players.find(q=>q.id===this.goalTouch.entityId);if(gp){this.addPStat(gp,'goals',1);if(clutchGoal>0)this.addPStat(gp,'clutch',clutchGoal);if(this.ball?.rfHeaderGoalSkill&&this.ball.rfHeaderGoalSkill.team===side&&this.ball.rfHeaderGoalSkill.entityId===gp.id){rfSkillFlash(gp,"Airline Heading");this.ball.rfHeaderGoalSkill=null;}}}if(this.assistTouch&&this.assistTouch.team===side&&this.assistTouch.entityId!==this.goalTouch?.entityId){const ap=this.players.find(q=>q.id===this.assistTouch.entityId);if(ap){this.addPStat(ap,'assists',1);if(clutchAst>0)this.addPStat(ap,'clutch',clutchAst);}}if(this.rfLastError&&this.rfLastError.team===1-side&&this.t-this.rfLastError.at<=8&&this.rfLastError.p){this.addPStat(this.rfLastError.p,'errorsToGoal',1);}const penalized=this.players.filter(p=>p.team!==side&&p.rfRedUntil).sort((a,b)=>b.rfRedUntil-a.rfRedUntil);if(penalized.length&&!this.rfPvP)this.releaseRed(penalized[0]);this.scorers.push({side,role:this.goalTouch?.role||this.last?.rfRole,name:this.goalTouch?.name||this.last?.rf?.d[0]||"Không rõ",own:this.goalTouch?this.goalTouch.team!==side:false,assistRole:this.assistTouch?.team===side?this.assistTouch.role:null,assistTeam:this.assistTouch?.team??null,minute:Math.max(1,Math.ceil((300-this.left)*8/60))});this.advantage=null;this.owner=null;this.receiver=null;this.setpiece=null;this.celebration={side,left:2.6};this.event("goal",side);}
  resumeAfterGoal(){const c=this.celebration;if(!c)return;const old=this.players.slice();this.pendingContact=null;this.celebration=null;this.kickoff(1-c.side);this.players.forEach((p,i)=>{const q=old[i];if(!q)return;for(const k of Object.keys(q))if(k.startsWith('rf')||['attr','energy','heightScale','widthScale','base','shirtNumber','number','shirtName'].includes(k))p[k]=q[k];if(p!==this.owner&&p.base){p.x=p.base[0]*(1-2*p.team);p.z=p.base[1]*(1-2*p.team);}});this.goalNetSide=0;this.netHit=null;this.discipline(0);if(this.owner?.rfRedUntil){const q=this.eligible().find(p=>p.team===this.owner.team);if(q){this.give(q);this.setRestart(q,"GIAO BÓNG");}}}
  goalCross(x,z,y){if(Math.abs(x)<21||Math.abs(z)>=2.0||y>=2.08)return false;const side=x>0?0:1;this.celebrate(side);return true;}
  queueHeader(through,aim,power){if(!this.owner&&this.receiver===this.active&&this.ball.airPass){this.active.header={through,aim,power};return true;}return false;}
  head(p,h){if(p.fallLeft>0||p.fakeStun>0)return;p.header=null;if(h.shoot&&rfSkill(p,"Accurate Touch")&&p.rfBikeHit){p.rfReceive={at:this.t,facing:[p.fx,p.fz],speed:Math.hypot(this.ball.vx,this.ball.vz,this.ball.vy),air:true,height:this.ball.y,bicycle:true};this.contactRelease=true;this.rfOneTouch=true;try{this.shoot(p,h.power,h.aim?.[1]||0,false,false,h.aim,p.rfReceive.facing);}finally{this.contactRelease=false;this.rfOneTouch=false;}return;}if(h.volley&&h.shoot){p.rfVolleyHit={x:this.ball.x,z:this.ball.z,y:this.ball.y};p.rfReceive={at:this.t,facing:[p.fx,p.fz],speed:Math.hypot(this.ball.vx,this.ball.vz,this.ball.vy),air:true,height:this.ball.y};this.contactRelease=true;this.rfOneTouch=true;try{this.shoot(p,h.power,h.aim?.[1]||0,false,false,h.aim,p.rfReceive.facing);}finally{this.contactRelease=false;this.rfOneTouch=false;p.rfVolleyHit=null;}return;}const _hs=p.heightScale||1;if(h.rfAerial){const hasAH=rfSkill(p,"Airline Heading");const b=this.ball,x=b.x,z=b.z,y=clamp(b.y,1.38*_hs,2.30*_hs),skill=clamp((ability(p,"heading_accuracy")-40)/90,0,1),jSkill=clamp((ability(p,"jumping")-40)/90,0,1),a=h.aim||[1-2*p.team,0],baseSpread=.7-.58*skill,err=(Math.random()-.5)*(hasAH?Math.max(.06,baseSpread*.54):baseSpread),f=direction(a[0]*Math.cos(err)-a[1]*Math.sin(err),a[0]*Math.sin(err)+a[1]*Math.cos(err));this.kick(p,p.x+f[0]*15,p.z+f[1]*15,(h.shoot?12:9)+7*skill+(hasAH?1.8*jSkill+.8*skill:0),h.clear?3:0,true);Object.assign(b,{x,z,y,vy:h.shoot?-.8:h.clear?3:1.1,shot:h.shoot,airPass:false,rfHeaderGoalSkill:(h.shoot&&hasAH)?{entityId:p.id,team:p.team}:null});if(h.shoot){this.stats.shots[p.team]++;this.addPStat(p,'shots',1);this.addPStat(p,'xg',this.rfEstimateXG(p));}else if(h.clear){this.addPStat(p,'clearances',1);}p.anim="header";p.animTime=.65;return;}const _hasAH=h.shoot&&rfSkill(p,"Airline Heading");if(h.shoot)this.shoot(p,h.power,h.aim?.[1]||0,false);else this.pass(p,h.through,h.aim,h.power,false);if(_hasAH){this.ball.rfHeaderGoalSkill={entityId:p.id,team:p.team};}p.anim="header";p.animTime=.65;this.ball.vx*=.65;this.ball.vz*=.65;this.ball.y=clamp(this.ball.y,1.38*_hs,2.18*_hs);this.ball.vy=h.shoot?-.8:1.2;}
  queueOut(team,x,z,label="ĐÁ BIÊN"){if(this.outPending)return;const b=this.ball,p=this.owner;if(p){b.vx=p.fx*(p.speed||0);b.vz=p.fz*(p.speed||0);b.vy=0;b.curve=0;}this.owner=null;this.receiver=null;this.pendingContact=null;this.outPending={team,x,z,label,left:.7};}
  venueCollision(ox,oz,oy,dt){const b=this.ball,R=.20625,indoor=this.stadium===1;let best=null;const check=(axis,sign,plane,lo,hi,height,key,soft)=>{const a=axis==='x'?ox:oz,c=b[axis],v=axis==='x'?'vx':'vz',other=axis==='x'?'z':'x',o=axis==='x'?oz:ox,limit=plane-sign*R;if(sign*b[v]<=0||sign*(c-limit)<0)return;const t=Math.max(0,(limit-a)/(c-a||1));if(t>1||sign*(a-plane)>R)return;const u=o+(b[other]-o)*t,y=oy+(b.y-oy)*t+R;if(u<lo-R||u>hi+R||y>height+R||y< -R)return;if(!best||t<best.t)best={axis,sign,limit,v,other,t,u,y,key,soft};};for(const sign of [-1,1]){if(!indoor){check('x',sign,sign*24.75,-15.64,15.64,8,'end'+sign,true);check('z',sign,sign*15.64,-24.75,24.75,8,'side'+sign,true);}else{for(let row=0;row<6;row++){const h=1.2+row*1.85,x=sign*(22.46+row*1.48),z=sign*(14.46+row*1.48);check('x',sign,x,-14.45,14.45,h,null,false);if(sign===-1){check('z',sign,z,-24.65,-2.55,h,null,false);check('z',sign,z,2.55,24.65,h,null,false);}else check('z',sign,z,-24.65,24.65,h,null,false);}check('x',sign,sign*30.8,-24,24,12,null,false);check('z',sign,sign*23.8,-31,31,12,null,false);}}if(!best)return;const h=best,speed=Math.abs(b[h.v]);b[h.axis]=h.limit-h.sign*.002;b[h.v]*=h.soft?-.18:-.38;b[h.other==='x'?'vx':'vz']*=h.soft?.38:.62;b.vy*=h.soft?.42:.58;b.curve=0;if(h.soft){this.netHit={key:h.key,u:h.u,y:h.y,force:h.sign*Math.min(1.1,Math.max(.12,speed*.045)),time:performance.now()/1000};this.event('net',speed);}else this.event('bounce',speed);}
  stepOut(dt){const r=this.outPending,b=this.ball;dt=Math.min(dt,r.left);if(b.curve&&(b.y>.02||b.rfGroundCurve)){b.curve*=Math.exp(-dt*.28);const a=b.curve*dt,vx=b.vx,vz=b.vz;b.vx=vx*Math.cos(a)-vz*Math.sin(a);b.vz=vx*Math.sin(a)+vz*Math.cos(a);}const ox=b.x,oz=b.z,oy=b.y;b.x+=b.vx*dt;b.z+=b.vz*dt;b.y+=b.vy*dt-4.9*dt*dt;b.vy-=9.8*dt;this.venueCollision(ox,oz,oy,dt);if(b.y<0){b.y=0;if(b.vy<-.85){this.event('bounce',-b.vy);b.vy*=-.28;b.vx*=.76;b.vz*=.76;}else b.vy=0;}const friction=Math.exp(-dt*(b.y>.06?.42:.88));b.vx*=friction;b.vz*=friction;for(const p of this.eligible()){p.speed=(p.speed||0)*Math.exp(-dt*3.2);if(p.speed>.25){p.x=clamp(p.x+p.fx*p.speed*dt,-20.55,20.55);p.z=clamp(p.z+p.fz*p.speed*dt,-11.55,11.55);p.stride=(p.stride||0)+dt*p.speed*2.1;}else{const dBall=direction(b.x-p.x,b.z-p.z);rfTurnStep(p,dBall,dt*4.5);}p.animTime=Math.max(0,(p.animTime||0)-dt);}r.left-=dt;if(r.left<=1e-8){this.outPending=null;this.out(r.team,r.x,r.z,r.label);}}
  out(team,x,z,label="ĐÁ BIÊN"){if(this.advantage){const a=this.advantage;this.advantage=null;if(team!==a.team){this.awardFoul(a);return;}}const p=this.eligible().filter(q=>q.team===team&&(label==="PHÁT BÓNG"?q.role===0:q.role)).sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))[0];if(!p)return;p.fallLeft=0;p.fakeStun=0;p.delay=0;p.slide=0;p.anim=null;p.animTime=0;p.x=x;p.z=z;p.fx=1-team*2;p.fz=0;this.give(p);this.guard=1.1;this.setRestart(p,label);if(label==="PHẠT GÓC"){const sign=1-team*2; p.fx=-sign*.65;p.fz=-Math.sign(z)*.76;Object.assign(this.ball,{x:p.x,z:p.z});const mates=this.eligible().filter(q=>q.team===team&&q.role&&q!==p);mates.forEach((q,i)=>{q.x=sign*[16,13,9][i];q.z=[-2.2,2.2,0][i];});const defs=this.eligible().filter(q=>q.team!==team&&q.role);defs.forEach((q,i)=>{q.x=sign*[17.5,15,12,8][i];q.z=[-2.8,2.8,0,3][i];});}if(label==="ĐÁ PHẠT"){
      for(const q of this.eligible()){if(q.team===team||!q.role)continue;const d=distance(q,p);if(d<3){const f=d>.01?direction(q.x-p.x,q.z-p.z):[-(1-team*2),0];q.x=clamp(p.x+f[0]*3.2,-20.5,20.5);q.z=clamp(p.z+f[1]*3.2,-11.5,11.5);}}
      Object.assign(this.ball,{x:p.x,z:p.z});
    }if(label==='ĐÁ PHẠT'||label==='PENALTY'){const sign=1-team*2,gk=this.players[(1-team)*5];gk.x=20.5*sign;gk.z=label==='PENALTY'?0:clamp(-z*.22,-1.35,1.35);if(label==='ĐÁ PHẠT'){const f=direction(21*sign-x,-z);this.setpiece.wall=this.eligible().filter(q=>q.team!==team&&q.role).sort((a,b)=>distance(a,p)-distance(b,p)).slice(0,x*sign>0?1:0).map(q=>({id:q.id,x:clamp(x+f[0]*3.5,-20,20),z:clamp(z+f[1]*3.5,-11,11)}));}}this.separate();this.event("out",label);}
  step(dt,input){
    if(this.ended)return;this.discipline(dt);if(!this.rfAdapt)this.rfAdapt={left:0,right:0,center:0};else{this.rfAdapt.left*=.997;this.rfAdapt.right*=.997;this.rfAdapt.center*=.997;if(this.owner&&this.owner.team===0&&this.owner.x>2){const oz=this.owner.z;if(oz<-2.6)this.rfAdapt.left+=dt*1.2;else if(oz>2.6)this.rfAdapt.right+=dt*1.2;else this.rfAdapt.center+=dt*1.1;}}if(this.rfPossTeam!=null&&this.ball.x*(1-2*this.rfPossTeam)>0)this.rfCrossed=true;if(this.recoverBenchEnergy?.(dt))return;if(this.outPending){this.stepOut(dt);return;}if(this.pendingContact){const c=this.pendingContact;if(this.owner!==c.p||c.p.fallLeft>0||c.p.fakeStun>0){this.pendingContact=null;}else{const animDt=dt*(c.p.role===0&&c.p.anim==="throw"?gkAnimRate(c.p):1);if(c.turn&&!c.turnDone){rfTurnStep(c.p,c.turn,dt*.65);c.p.speed=0;c.p.animTime=c.duration;if(rfTurnAngle([c.p.fx,c.p.fz],c.turn)<=.035){c.turnDone=true;c.p.fx=c.turn[0];c.p.fz=c.turn[1];}}if(!c.turn||c.turnDone)c.left-=animDt;if(c.left<=0){if(c.turn){c.p.fx=c.turn[0];c.p.fz=c.turn[1];}this.pendingContact=null;this.contactRelease=true;try{this[c.method](...c.args);}finally{this.contactRelease=false;}c.p.animTime=Math.max(.02,c.duration-c.contact+animDt);c.p.kickDuration=c.duration;}}}if(this.periodPending&&!this.celebration&&(this.setpiece||(this.owner&&this.ball.x*(1-2*this.owner.team)<=0))){this.periodPending=false;if(!this.halfDone){this.halfDone=true;this.event('half');}else{this.ended=true;this.event('end');}return;}if(this.celebration){const c=this.celebration;this.goalNetPhysics(dt);c.left-=dt;const scorer=this.players.find(q=>q.id===this.goalTouch?.entityId)||this.eligible().find(q=>q.team===c.side&&q.role);for(const p of this.eligible()){if(p.team===c.side){if(p===scorer){p.animTime=Math.max(0,c.left);p.speed=Math.max(0,(p.speed||0)*.96);p.stride=(p.stride||0)+dt*6;}else if(scorer){const tx=clamp(scorer.x-(1-2*c.side)*1.4+(p.role-2)*.7,-19,19),tz=clamp(scorer.z+(p.role%2?1:-1)*1.4,-10,10);const d=Math.hypot(tx-p.x,tz-p.z);if(d>1.2){this.move(p,tx,tz,3.6,dt);}else{p.speed=0;p.stride=(p.stride||0)+dt*3.5;rfTurnStep(p,direction(scorer.x-p.x,scorer.z-p.z),dt*.16);}p.animTime=Math.max(0,c.left);}}else{const tx=p.base?clamp(p.base[0]*(1-2*p.team)*.75,-18,18):0,tz=p.base?clamp(p.base[1]*(1-2*p.team)*.75,-9,9):0;const d=Math.hypot(tx-p.x,tz-p.z);if(d>.8){this.move(p,tx,tz,1.9,dt);}else{p.speed=0;p.stride=(p.stride||0)+dt*1.8;rfTurnStep(p,direction((this.ball.x||0)-p.x,(this.ball.z||0)-p.z),dt*.12);}p.animTime=Math.max(0,(p.animTime||0)-dt);}}this.separate();if(c.left<=0)this.resumeAfterGoal();return;}if(this.setpiece){const r=this.setpiece;if(!r.p||r.p.rfRedUntil||!this.players.includes(r.p)){const alt=this.eligible().filter(q=>q.team===(r.p?.team??1)&&(r.label==="PHÁT BÓNG"?q.role===0:q.role)).sort((a,b)=>distance(a,this.ball)-distance(b,this.ball))[0]||this.eligible()[0];if(!alt){this.setpiece=null;return;}r.p=alt;this.owner=alt;}r.left-=dt;this.restartMovement(r,dt,input);if(r.p.holding){const h=gkHands(r.p);this.ball.x=(h[0][0]+h[1][0])/2;this.ball.z=(h[0][2]+h[1][2])/2;this.ball.y=(h[0][1]+h[1][1])/2-.20625;}if(r.left<=0||(!this.rfPvP&&r.p.team&&r.left<2.8)){r.p.fallLeft=0;r.p.fakeStun=0;r.p.delay=0;r.p.slide=0;if(this.owner!==r.p&&!this.pendingContact)this.owner=r.p;const doKick=()=>{if(r.label==="PENALTY")this.shoot(r.p,.52);else if(r.label==="ĐÁ PHẠT"&&r.p.team&&21-r.p.x*(1-r.p.team*2)<12)this.shoot(r.p,.62);else if(r.label==='THỦ MÔN PHÁT BÓNG'){let near=this.eligible().filter(q=>q.team===r.p.team&&q!==r.p).sort((a,b)=>distance(a,r.p)-distance(b,r.p))[0];let pressure=near?Math.min(...this.eligible().filter(q=>q.team!==r.p.team).map(q=>distance(q,near))):99;if(pressure<3)this.pass(r.p,true,null,.65,true);else this.nearestPass(r.p);}else if(r.label==="PHẠT GÓC")this.pass(r.p,false,[-(1-r.p.team*2)*.65,-Math.sign(r.p.z)*.76],.65,true);else this.nearestPass(r.p);};if(r.left<=-.35||(!this.rfPvP&&r.p.team&&r.left<1.8)){this.pendingContact=null;this.contactRelease=true;try{doKick();}finally{this.contactRelease=false;}if(this.setpiece===r)this.setpiece=null;}else doKick();}this.separate();return;}
    if(this.advantage){const a=this.advantage;if(this.owner&&this.owner.team!==a.team){this.awardFoul(a);return;}if(this.t>=a.until)this.advantage=null;}
    for(const p of this.eligible())if(p.attr){const v=p.speed||0,burst=Math.max(0,v-(p.fatigueSpeed??v));p.fatigueSpeed=v;const cost=.00035+.00020*v+.00034*Math.max(0,v-4)**2+.0012*(p.boost||0);{const _tps=this.rfTeamStyle(p.team);const _stM=_tps==='highpress'?1.22:_tps==='wingrotation'?1.07:_tps==='quickcounter'?.96:_tps==='possession'?.90:1;p.energy=Math.max(.12,p.energy-(dt*cost+burst*.00045)*clamp((120-p.attr.stamina)/45,.35,1.8)*_stM*(p.rfFormStaminaDrain||1));}}for(const p of this.eligible()){if((p.rfDodgeTime||0)>0){p.rfDodgeTime=Math.max(0,p.rfDodgeTime-dt);if(p.rfDodgeDir){const _ds=Math.sin(clamp(p.rfDodgeTime/(p.rfDodgeMax||.52),0,1)*Math.PI);p.x=clamp(p.x+p.rfDodgeDir[0]*dt*2.8*_ds,-20.55,20.55);p.z=clamp(p.z+p.rfDodgeDir[1]*dt*2.8*_ds,-11.55,11.55);}}}this.t+=dt;this.left=Math.max(0,this.left-dt/.74);this.guard=Math.max(0,this.guard-dt);
    if(!this.halfDone&&this.left<=150){this.left=150;this.periodPending=true;}if(this.halfDone&&this.left<=0)this.periodPending=true;
    if(this.skillActive!==this.active){if(this.skillActive){this.skillActive.knockCount=0;this.skillActive.knockLast=-100;this.skillActive.knockUntil=0;}this.skillActive=this.active;}
    const own=this.owner,b=this.ball;
    if(own&&!this.setpiece&&!this.celebration){this.stats.possTime??=[0,0];this.stats.possTime[own.team]+=dt;}
    // Shielding arm pose & wrong-foot detection for ball carrier vs nearby defenders
    for(const q of this.players){q.rfShieldArm=0;q.rfShielding=false;if(q.rfWrongFoot>0)q.rfWrongFoot=Math.max(0,q.rfWrongFoot-dt);}
    if(own&&!this.setpiece&&!this.celebration){
      const nearDef=this.eligible().filter(q=>q.team!==own.team&&q.role&&!q.fallLeft&&!q.fakeStun&&distance(q,own)<1.9).sort((a,c)=>distance(a,own)-distance(c,own))[0];
      if(nearDef){
        const dx=nearDef.x-own.x,dz=nearDef.z-own.z,d=Math.hypot(dx,dz)||1;
        const fwdDot=(dx*own.fx+dz*own.fz)/d;
        const sideCross=own.fx*dz-own.fz*dx;
        const _ownManualDrag=own===this.active&&!this.demo&&!this.autoPlayer&&Math.hypot(input?.x||0,input?.z||0)>.08;
        if((own.speed||0)<.55&&d<1.55&&!_ownManualDrag&&!(own.team===0&&this.rfAntiStall)){
          own.rfShielding=true;own.rfShieldArm=2;
          if(d>.35){const away=direction(own.x-nearDef.x,own.z-nearDef.z);if(Math.hypot(away[0],away[1])>.01&&rfTurnAngle([own.fx,own.fz],away)>.22)rfTurnStep(own,away,dt*.14);}
        }else if(fwdDot<-.2){own.rfShieldArm=2;}
        else{own.rfShieldArm=sideCross>=0?1:-1;}
      }
      // Track sharp direction changes to wrong-foot close chasers
      if(own.rfPrevFx!=null){
        const turnAng=Math.acos(clamp(own.fx*own.rfPrevFx+own.fz*own.rfPrevFz,-1,1));
        if(turnAng>1.0&&own.speed>2.2&&this.t-(own.rfAnkleCd||-9)>.9){
          const ctrl=(ability(own,"dribbling")+ability(own,"agility")+ability(own,"ball_control"))/300;
          for(const def of this.eligible()){
            if(def.team===own.team||!def.role||def.fallLeft||def.fakeStun||def.slide>0||distance(def,own)>2.25)continue;
            const dDot=def.fx*own.fx+def.fz*own.fz;
            if(dDot<.25){
              const defAware=(ability(def,"interceptions")+ability(def,"balance"))/200;
              def.rfWrongFoot=clamp(.26+.38*(ctrl-defAware+.5),.20,.65);
              def.speed*=.3;
              own.rfAnkleCd=this.t;
              this.event('fake');
            }
          }
        }
      }
      own.rfPrevFx=own.fx;own.rfPrevFz=own.fz;
    }
    // Resolve active foot-poke tackles ONLY when foot touches ball
    for(const p of this.eligible()){
      if(!p.rfPoke)continue;
      const pk=p.rfPoke;pk.left-=dt;
      if(p===this.active&&!this.demo&&!this.autoPlayer&&Math.hypot(input?.x||0,input?.z||0)>.12){p.rfPoke=null;continue;}
      const tb=direction(b.x-p.x,b.z-p.z);
      if(distance(p,b)>.22)rfTurnStep(p,tb,dt*.28);
      // Subtle forward lunge step during standing tackle (never locks joystick)
      if(pk.left>.18&&distance(p,b)>.42){const lunge=Math.min(1.6,(distance(p,b)-.42)*3.5);p.x=clamp(p.x+p.fx*dt*lunge,-20.55,20.55);p.z=clamp(p.z+p.fz*dt*lunge,-11.55,11.55);p.stride=(p.stride||0)+dt*6;}
      const footX=p.x+p.fx*.66,footZ=p.z+p.fz*.66;
      const footDist=Math.hypot(b.x-footX,b.z-footZ);
      const target=this.owner;
      // Only resolve steal when the lunging foot actually touches the ball
      if(!pk.hit&&pk.left<=pk.contactAt&&pk.left>=.03){
        const stallAtk=p.team&&this.rfAntiStall&&target?.team===0;
        const hitReach=(stallAtk?.52:.38)*rfSigReach(p);
        if(target&&target.team!==p.team&&b.y<.32&&footDist<hitReach){
          pk.hit=true;
          const defScore=.45*ability(p,"interceptions")+.35*ability(p,"defensive_awareness")+.20*ability(p,"strength");
          const ctrlScore=.40*ability(target,"ball_control")+.35*ability(target,"dribbling")+.25*ability(target,"balance");
          const shield=stallAtk?1:target.rfShielding?clamp(1.16+(ability(target,"strength")+ability(target,"balance")-130)*.0018,1.10,1.32):target.rfShieldArm===2?1.16:target.rfShieldArm?1.08:1;
          const baseProb=stallAtk?clamp(.72+(defScore-ctrlScore)/110,.55,.84):clamp(.52+(defScore-ctrlScore*shield)/95,.16,.88)*rfSigDuel(p,target);
          const winProb=stallAtk?baseProb:pk.support?baseProb*.78:pk.manual?baseProb:baseProb*(p.team?clamp(.65+.35*this.bot.skill,.5,1.1):.85);
          if(Math.random()<winProb){
            this.steal(p,target);
          }else if(Math.random()<.55){
            // Foot hits ball -> realistic deflection / loose bounce
            const nx=(b.x-footX)||0,nz=(b.z-footZ)||0,nd=Math.hypot(nx,nz)||1;
            const outX=(nx/nd*.55+(p.fx||0)*.45),outZ=(nz/nd*.55+(p.fz||0)*.45),od=Math.hypot(outX,outZ)||1;
            this.owner=null;this.receiver=null;this.last=p;this.lastKick=this.t;
            Object.assign(b,{vx:Number.isFinite(outX/od)?(outX/od)*4.6:2,vz:Number.isFinite(outZ/od)?(outZ/od)*4.6:0,vy:.55,shot:false,curve:0});
            this.event('touch',.8);
          }
        }
      }
      if(pk.left<=0)p.rfPoke=null;
    }
    const pool=this.eligible();
    // Anti-stall / anti-AFK detection when user holds ball in own half/corners or idles/circles
    if(own&&own.team===0&&!this.setpiece&&!this.celebration&&!this.demo){
      const st=this.rfStall||(this.rfStall={time:0,cornerTime:0,ax:own.x,az:own.z});
      const inOwnCorner=own.x<-12.5&&Math.abs(own.z)>6.5;
      const inOwnBack=own.x<-10.0;
      const idle=(own.speed||0)<0.7;
      const distAnchor=Math.hypot(own.x-st.ax,own.z-st.az);
      const circling=distAnchor<2.2;
      if(!circling||own.x>=-8){st.ax=own.x;st.az=own.z;}
      if(inOwnCorner)st.cornerTime=Math.min(5,st.cornerTime+dt);else st.cornerTime=Math.max(0,st.cornerTime-dt*2.0);
      if(inOwnCorner||(inOwnBack&&(idle||circling))||idle)st.time=Math.min(6,st.time+dt);else st.time=Math.max(0,st.time-dt*2.4);
      const isMaster=this.difficulty===3;
      this.rfAntiStall=st.cornerTime>=(isMaster?1.8:2.2)||st.time>=(isMaster?2.6:3.2);
    }else{if(this.rfStall){this.rfStall.time=0;this.rfStall.cornerTime=0;}this.rfAntiStall=false;this.rfStallHelper=null;}
    for(const p of pool)if(p.role)this.rfPressEligible(p,own,dt);
    const chasers=[0,1].map(team=>pool.filter(p=>p.team===team&&p.role&&(!own||own.team===team||(team===1&&this.rfAntiStall)||this.t>=(p.rfPursuit?.until||0))).sort((p,q)=>own?distance(p,own)+this.styleChasePenalty(p)-2*this.rfAggression(p)-distance(q,own)-this.styleChasePenalty(q)+2*this.rfAggression(q):this.chaseCost(p)-this.chaseCost(q))[0]);
    for(let i=0;i<2;i++)if(!chasers[i]){const fb=pool.filter(p=>p.team===i&&p.role).sort((a,b)=>(own?distance(a,own)-distance(b,own):this.chaseCost(a)-this.chaseCost(b)))[0];chasers[i]=fb||pool.find(p=>p.team===i)||this.players[i*5];}
    this.rfStallHelper=this.rfAntiStall&&own&&own.team===0?pool.filter(p=>p.team===1&&p.role&&p!==chasers[1]).sort((a,b)=>distance(a,own)-distance(b,own))[0]||null:null;this.rfHpHelpers=[null,null];if(own&&!this.setpiece&&!this.celebration){const _def=1-own.team;if(this.rfTeamStyle(_def)==='highpress'){this.rfHpHelpers[_def]=pool.filter(p=>p.team===_def&&p.role&&p!==chasers[_def]&&(this.demo||p!==this.active)).sort((a,b)=>distance(a,own)-distance(b,own))[0]||null;}}
    for(const p of pool)if(p.rfPursuit)p.rfPursuit.engaged=own&&own.team!==p.team&&p===chasers[p.team]&&(this.demo||p!==this.active);const loose=!own, rec=loose?this.receiver:null;
    if(own&&own.team===1&&this.t>=this.switchAt&&distance(this.active,own)>8&&chasers[0]&&distance(chasers[0],own)+3<distance(this.active,own)&&!(this.active.slide>0)){this.active=chasers[0];this.switchAt=this.t+2.5;}
    if(!own&&!rec&&this.t>=this.switchAt&&distance(this.active,b)>3.5&&distance(chasers[0],b)+1.2<distance(this.active,b)){this.active=chasers[0];this.switchAt=this.t+2.5;}
    const helper=input.support&&!this.demo?this.supportPlayer():null;
    if(own&&own.team===1&&(input.press||helper))chasers[0]=helper||this.active;const remoteHelper=this.rfPvP&&this.rfRemoteInput?.support?this.supportPlayer(1,this.rfRemoteActive):null;if(own&&own.team===0&&(this.rfRemoteInput?.press||remoteHelper)&&this.rfPvP)chasers[1]=remoteHelper||this.rfRemoteActive||chasers[1];
    if(!this.marks||this.rfMarkOwner!==own?.team||this.t>=(this.markAt||0)){this.rfMarkOwner=own?.team;this.assignMarks(chasers);this.markAt=this.t+.18;}
    for(const p of this.eligible()){const remote=this.rfPvP&&p===this.rfRemoteActive;const input=remote?this.rfRemoteInput:arguments[1];const manual=(p===this.active||remote)&&!this.demo&&!(p===this.active&&this.autoPlayer), direct=manual&&(Math.hypot(input.x,input.z)>.035||input.press||input.sprint);const boosting=manual&&(input.sprint||input.press);p.boost=clamp((p.boost||0)+(boosting?dt/1.05:-dt/.32),0,1);p.delay=Math.max(0,p.delay-dt);p.rfBumpTime=Math.max(0,(p.rfBumpTime||0)-dt);if((p.speed||0)<.2){p.rfTurnVel=(p.rfTurnVel||0)*Math.max(0,1-dt*12);p.rfAccel=(p.rfAccel||0)*Math.max(0,1-dt*12);}p.animTime=Math.max(0,(p.animTime||0)-dt*(p.role===0&&["dive","catch","throw","splitSave"].includes(p.anim)?gkAnimRate(p):1));if(p.role===0&&p.saveStartZ!=null){gkStep(p);if(p.animTime>0&&["dive","splitSave"].includes(p.anim))continue;p.saveStartZ=null;}if(p.rfBikeLanding&&p.anim!=="bicycle")p.rfBikeLanding=false;if(p.rfBikeLanding&&p.anim==="bicycle"&&!p.rfBikePrep&&p.animTime<=0){p.rfBikeLanding=false;p.anim="bikeRecover";p.animTime=p.rfBikeRecover;}if(p.rfBikePrep||["bicycle","bikeRecover","airCatch"].includes(p.anim)&&p.animTime>0){if(p.rfBikeFacing&&p.anim!=="airCatch"){[p.fx,p.fz]=p.rfBikeFacing;}p.speed=0;continue;}if(p.rfBikeFacing){p.rfBikeFacing=null;}if(this.pendingContact?.p===p){p.speed=0;continue;}if(p.fallLeft>0){p.fallLeft=Math.max(0,p.fallLeft-dt);p.speed=0;continue;}if((p.rfWrongFoot||0)>0){p.speed*=.45;if(!direct)continue;}if(p.fakeStun>0){if(p.fakeTurn){const q=p.fakeTurn,a=direction(q.x-p.x,q.z-p.z);rfTurnStep(p,a,dt*(.045+ability(p,"balance")*.002)*(rfSig(p.fakeTurn,"Trickster")?.90:1));if(rfTurnAngle([p.fx,p.fz],a)<.08){p.fakeStun=0;p.fakeTurn=null;}}else p.fakeStun=Math.max(0,p.fakeStun-dt);p.speed=0;continue;}if(!direct&&p.knockUntil>this.t&&!this.owner&&this.receiver===p){const q=this.intercept(p);this.move(p,q.x,q.z,12.8*(rfSkill(p,"Fineness Pace")?1.15:1),dt);continue;}if(p.retreat>0){p.retreat=Math.max(0,p.retreat-dt);if(direct||(!this.owner&&this.receiver===p))p.retreat=0;else{let q=this.owner;if(q&&q!==p){let f=direction(p.x-q.x,p.z-q.z);this.move(p,p.x+f[0]*3,p.z+f[1]*3,5,dt);continue;}}}if(p.escape&&p===this.active&&!this.demo&&Math.hypot(input.x,input.z)>.05)p.escape=null;if(p.escape&&p.escape.left>0&&this.owner===p&&!direct){p.escape.left-=dt;this.move(p,p.escape.x,p.escape.z,6,dt);continue;}if(p.rfCroqueta){const c=p.rfCroqueta;if(this.owner!==p){p.rfCroqueta=null;}else{c.left-=dt;const f=c.f,side=c.side;const u=clamp(1-c.left/c.duration,0,1),lat=side*(u<.58?c.width*(-.5+u/.58):c.width*.5*(1-(u-.58)/.42)),forward=.43+.30*Math.max(0,(u-.58)/.42);this.move(p,p.x+f[0]*2-f[1]*side*(.65+.65*c.dr),p.z+f[1]*2+f[0]*side*(.65+.65*c.dr),3+2*c.quality,dt);p.fx=f[0];p.fz=f[1];this.ball.x=p.x+f[0]*forward-f[1]*lat;this.ball.z=p.z+f[1]*forward+f[0]*lat;if(c.left<=0){p.rfCroqueta=null;p.knockAt=0;p.rfCroquetaEnd=true;this.knockOn(p,f);p.rfCroquetaEnd=false;this.ball.vx=f[0]*c.push*1.65;this.ball.vz=f[1]*c.push*1.65;p.knockRelease=this.t+.20;p.knockAt=this.t+1.1;}continue;}}if(p.slide>0){p.slide-=dt;let f=p.slideDir||[p.fx,p.fz];if(this.owner===p.rfSlideTarget&&this.t-p.rfSlideStart<.24&&this.owner){const k=clamp((ability(p,"sliding_tackle")-40)/90,0,1),a=rfSkill(p,"Strong Slide")?.75:.35*k,lead=clamp((distance(p,b)-.65)/10,0,.2),g=direction(b.x+this.owner.fx*this.owner.speed*lead-p.x,b.z+this.owner.fz*this.owner.speed*lead-p.z);f=direction(f[0]*(1-a)+g[0]*a,f[1]*(1-a)+g[1]*a);p.slideDir=f;}const old={x:p.x,z:p.z};this.move(p,p.x+f[0]*3,p.z+f[1]*3,(4+10*Math.max(0,p.slide))*(rfSkill(p,"Strong Slide")?1.25:1),dt);if(this.slideContact(p,old,b))return;continue;}
      if(!this.owner&&this.last&&p.team===this.last.team&&p!==this.last&&p!==this.receiver&&p.role&&!direct&&(b.shot||this.receiver)){const v=Math.hypot(b.vx,b.vz);if(v>3){let x=b.x,z=b.z,y=b.y,vx=b.vx,vz=b.vz,vy=b.vy,w=b.curve||0,hit=null;for(let i=0;i<24;i++){const h=.05;if(y>.02||b.rfGroundCurve){w*=Math.exp(-h*.28);const a=w*h,xx=vx;vx=xx*Math.cos(a)-vz*Math.sin(a);vz=xx*Math.sin(a)+vz*Math.cos(a);}x+=vx*h;z+=vz*h;y=Math.max(0,y+vy*h-4.9*h*h);vy-=9.8*h;const drag=Math.exp(-h*(y>.06?.32:.44));vx*=drag;vz*=drag;if(y<2.1&&Math.hypot(p.x-x,p.z-z)<(b.shot?2.3:1.6)){hit={x,z,vx,vz};break;}}if(hit){const [ux,uz]=direction(hit.vx,hit.vz),side=(p.x-hit.x)*(-uz)+(p.z-hit.z)*ux,k=(Math.sign(side)|| (p.id%2?1:-1))*(b.shot?3:2.1);this.move(p,clamp(hit.x-uz*k,-20.5,20.5),clamp(hit.z+ux*k,-11.5,11.5),b.shot?10.5:8.5,dt);continue;}}}
      if(!this.owner&&this.receiver===p&&!direct){p.plan=null;const q=this.intercept(p);this.move(p,q.x,q.z,b.through?8.2:8.2,dt);continue;}
      if(p===helper&&this.owner===own){this.move(p,b.x+own.fx*own.speed*.12,b.z+own.fz*own.speed*.12,9.2,dt);this.defend(p,false,false,true);continue;}
      if(manual&&p.role===0&&!direct&&this.owner!==p){this.ai(p,dt,chasers[p.team],this.owner?null:this.receiver);continue;}
      if(manual){let ix=input.x,iz=input.z,mag=Math.min(1,Math.hypot(ix,iz));
        if(!this.owner&&p===this.receiver&&mag<=.035&&!input.press&&!input.sprint){let q=this.intercept(p);this.move(p,q.x,q.z,b.through?8.2:8.2,dt);}
        else if(!this.owner&&(input.press||(!mag&&p===chasers[p.team]))){let q=this.intercept(p);if(input.press){let f=direction(q.x-p.x,q.z-p.z),v=direction(f[0]*(1-.65*mag)+ix*.95,f[1]*(1-.65*mag)+iz*.95);this.move(p,p.x+v[0]*3,p.z+v[1]*3,8.0+1.5*p.boost,dt);}else this.move(p,q.x,q.z,9.0,dt);}
        else if(input.press&&this.owner&&this.owner.team!==p.team){let q=this.owner;let f=direction(b.x+q.fx*q.speed*.12-p.x,b.z+q.fz*q.speed*.12-p.z);let v=direction(f[0]*(1-.65*mag)+ix*.95,f[1]*(1-.65*mag)+iz*.95);this.move(p,p.x+v[0]*3,p.z+v[1]*3,8.0+1.5*p.boost,dt);}
        else{const base=this.owner===p?5.55:6.15;const max=base+(8.2-base)*p.boost;p.ux=ix*max;p.uz=iz*max;this.move(p,p.x+p.ux*.45,p.z+p.uz*.45,Math.hypot(p.ux,p.uz),dt);}
      }else this.ai(p,dt,chasers[p.team],this.owner?null:this.receiver);if(manual&&input.press)this.defend(p,true);else if(manual&&!this.demo&&!this.autoPlayer&&this.owner&&this.owner.team!==p.team&&distance(p,this.owner)<1.02&&Math.hypot(input.x,input.z)<=.035)this.defend(p,false,false,true);
    }
    for(const p of this.eligible())if(p.role&&p!==this.owner&&p.speed<.55&&!p.fallLeft&&!p.fakeStun&&!p.slide&&!(p.animTime>0)){const a=direction(b.x-p.x,b.z-p.z);rfTurnStep(p,a,dt*.12);}this.separate();
    for(const g of this.eligible()){if(g.role!==0)continue;g.saveAim={x:b.x+b.vx*.035,y:Math.max(.15,b.y+.18+b.vy*.035),z:b.z+b.vz*.035};if(g!==this.owner&&g.speed<.45&&!(g.animTime>0)){const dx=b.x-g.x,dz=b.z-g.z;if(Math.hypot(dx,dz)>.1){const a=Math.atan2(g.fz,g.fx),target=Math.atan2(dz,dx),turn=Math.atan2(Math.sin(target-a),Math.cos(target-a)),next=a+clamp(turn,-dt*8,dt*8);g.fx=Math.cos(next);g.fz=Math.sin(next);}}}
    if(this.owner){let p=this.owner;const g=this.eligible().find(q=>!q.role&&q.team!==p.team&&q.x*(1-2*q.team)<-14&&Math.abs(q.z)<5&&distance(q,this.ball)<.85&&distance(q,p)<1.4&&!q.fakeStun&&!q.fallLeft&&!(q.animTime>0&&["dive","splitSave"].includes(q.anim)));if(g&&p.role&&!this.setpiece){this.give(g);g.holding=true;g.anim="catch";g.animTime=.55;this.setRestart(g,"THỦ MÔN PHÁT BÓNG");return;}const _dribPush=Math.max(0,Math.sin((p.stride||0)*2))*.09*clamp((p.speed||0)/6,0,1);const _dribLat=clamp(-(p.rfTurnVel||0)*.025,-.14,.14)*clamp((p.speed||0)/5,0,1);let reach=(.54+Math.max(0,p.speed-4)*.09/factor(p,"ball_control")+_dribPush)*(rfSig(p,"Close Control")?.84:rfSig(p,"Explosive Dribbler")&&p.speed>5?1.20:rfSig(p,"Physical Dribbler")?.92:1),tx=p.x+p.fx*reach-p.fz*_dribLat,tz=p.z+p.fz*reach+p.fx*_dribLat,k=1-Math.exp(-dt*18*factor(p,"balance"));if(!p.rfCroqueta){b.x+=(tx-b.x)*k;b.z+=(tz-b.z)*k;}b.y=.022*Math.abs(Math.sin(p.stride))+Math.max(0,Math.sin((p.stride||0)*2))*.012*clamp((p.speed||0)/6,0,1);const contact=this.eligible().find(q=>q.team!==p.team&&q.fakeStun>0&&!q.fakeTurn&&this.t>=(q.rfCroquetaFooledUntil||0)&&distance(q,b)<.72);if(contact){p.escape=null;contact.fakeStun=0;contact.delay=0;this.give(contact);return;}if(this.goalCross(b.x,b.z,b.y))return;if(Math.abs(b.z)>12){this.queueOut(1-p.team,p.x,Math.sign(b.z)*11.1);return;}if(Math.abs(b.x)>21){const side=b.x>0?0:1;this.queueOut(p.team===side?1-side:side,Math.sign(b.x)*(p.team===side?18.8:20.1),p.team===side?0:Math.sign(b.z||1)*11.1,p.team===side?"PHÁT BÓNG":"PHẠT GÓC");}return;}
    const oldX=b.x,oldZ=b.z,oldY=b.y;
    if(b.curve&&(b.y>.02||b.rfGroundCurve)){b.curve*=Math.exp(-dt*.28);let angle=b.curve*dt, vx=b.vx,vz=b.vz;b.vx=vx*Math.cos(angle)-vz*Math.sin(angle);b.vz=vx*Math.sin(angle)+vz*Math.cos(angle);}
    b.x+=b.vx*dt;b.z+=b.vz*dt;b.y+=b.vy*dt-4.9*dt*dt;b.vy-=9.8*dt;
    if(b.y<0){b.noSpin=false;b.y=0;if(b.vy<-.85){this.event('bounce',-b.vy);const _rest=clamp(.44-Math.abs(b.vy)*.008,.34,.48);b.vy=-b.vy*_rest;b.vx*=.88;b.vz*=.88;b.curve=(b.curve||0)*.58;}else b.vy=0;}
    if(b.y===0&&b.vy===0&&Math.hypot(b.vx,b.vz)<.18){b.vx=0;b.vz=0;}
    const friction=Math.exp(-dt*(b.y>.06?.32:.44));b.vx*=friction;b.vz*=friction;
    if(Math.abs(b.x)>=21&&Math.abs(oldX)<21){let k=(21*Math.sign(b.x)-oldX)/(b.x-oldX),z=oldZ+k*(b.z-oldZ),y=oldY+k*(b.y-oldY);const _hitPost=Math.abs(Math.abs(z)-2.0)<.25&&y<2.25,_hitBar=Math.abs(y-2.08)<.25&&Math.abs(z)<2.15;if(_hitPost||_hitBar){const impact=Math.hypot(b.vx,b.vz,b.vy);b.x=Math.sign(b.x)*20.72;if(_hitPost){b.vx*=-.44;b.vz=b.vz*.52+(Math.sign(b.z||1)*.45);b.vy=clamp(b.vy*.55,-2.5,2.8);}else{b.vx*=-.42;b.vz*=.58;b.vy=b.vy>0?-Math.max(.6,b.vy*.38):Math.max(-2.6,b.vy*.42);}b.curve=(b.curve||0)*.12;const _rs=Math.hypot(b.vx,b.vz,b.vy),_maxR=10.2;if(_rs>_maxR){const _sc=_maxR/_rs;b.vx*=_sc;b.vz*=_sc;b.vy*=_sc;}b.rfHeaderGoalSkill=null;this.event('post',impact);return;}}
    if(b.airPass&&!b.shot&&this.last){for(const g of this.eligible()){if(g.role||g.team===this.last.team||g.fallLeft||g.fakeStun||g.animTime>0||g.rfAirAttempt===this.lastKick||g.x*(1-2*g.team)>-14)continue;const j=clamp((ability(g,"jumping")-40)/90,0,1),pos=clamp((ability(g,"gk_positioning")-40)/90,0,1),t=.32,drag=(1-Math.exp(-.32*t))/.32,x=b.x+b.vx*drag,z=b.z+b.vz*drag,y=b.y+b.vy*t-4.9*t*t;if(y>1.15&&y<2.05+.75*j&&Math.hypot(x-g.x,z-g.z)<.65+.65*pos){g.rfAirAttempt=this.lastKick;const f=direction(x-g.x,z-g.z);g.fx=f[0];g.fz=f[1];g.anim="airCatch";g.animTime=.64;g.speed=0;}}}
    if(this.rfBikePrep){const c=this.rfBikePrep,p=c.p;if(rec!==p||!b.airPass||!p.header||p.fallLeft>0||p.fakeStun>0){p.rfBikePrep=null;this.rfBikePrep=null;p.rfBikeLanding=false;p.rfBikeFacing=null;if(p.anim==="bicycle"){p.anim=null;p.animTime=0;}}else{const u=clamp(1-p.animTime/c.duration,0,1),foot=rfBikeFoot(p,u),gap=Math.hypot(foot.x-b.x,foot.z-b.z,foot.y-(b.y+.20625));if(u>=.30&&u<=.70&&gap<=.42){p.rfBikeHit={x:b.x,z:b.z,y:b.y};p.rfBikePrep=null;this.rfBikePrep=null;try{this.head(p,p.header);}finally{p.rfBikeHit=null;}return;}if(u>.70){p.rfBikePrep=null;this.rfBikePrep=null;p.rfBikeLanding=false;p.rfBikeFacing=null;if(p.anim==="bicycle"){p.anim=null;p.animTime=0;}} }}
    if(!this.rfBikePrep&&rec&&rec.header?.shoot&&b.airPass&&rfSkill(rec,"Accurate Touch")&&!rec.fallLeft&&!rec.fakeStun){const p=rec,q=rfBikePlan(p,b);if(q&&q.t<=q.duration*.5+.035&&Math.hypot(q.x-p.x,q.z-p.z)<1.25&&Math.abs(q.x)<20.8&&Math.abs(q.z)<11.8){p.x=q.x;p.z=q.z;p.fx=q.f[0];p.fz=q.f[1];p.shotFoot=q.shotFoot;p.speed=0;p.rfBikeLanding=false;p.rfBikeDuration=q.duration;p.anim="bicycle";p.animTime=Math.min(q.duration,q.duration*.5+q.t);p.rfBikeFacing=[p.fx,p.fz];p.rfBikePrep={p,duration:q.duration};this.rfBikePrep=p.rfBikePrep;}}
    if(b.airPass&&!b.shot&&this.last&&!this.rfBikePrep&&!(rec?.header?.shoot&&rfSkill(rec,"Accurate Touch"))){
      let best=null;for(const p of this.eligible()){if(!p.role||p===this.last||p.fallLeft||p.fakeStun||p.header||p.animTime>0||p===this.active&&!this.demo)continue;
        const own=p.team===this.last.team,fixo=/fixo/i.test(p.rfRole||'')||(!p.rfRole&&p.role===1),nearBox=Math.abs(p.x)>13;
        if(own?!(p===rec||!fixo&&nearBox):!(fixo||nearBox))continue;
        const airAH=rfSkill(p,"Airline Heading"),airPick=rfAirPick(this,p),useAH=airAH&&(airPick==="Airline Heading"||!rfSkill(p,"Accurate Touch"));const j=clamp((ability(p,"jumping")-40)/90+(useAH?.16:0),0,1),h=clamp((ability(p,"heading_accuracy")-40)/90+(useAH?.14:0),0,1),quality=Math.sqrt(j*h),height=(1.35+.95*j)*(p.heightScale||1)*(useAH?1.15:1);
        if(p.rfAerialDecision!==this.lastKick){p.rfAerialDecision=this.lastKick;p.rfAerialWant=Math.random()<.03+.94*quality*quality;}
        if(!p.rfAerialWant)continue;
        for(let t=.08;t<=1.5;t+=.06){const k=(1-Math.exp(-.32*t))/.32,x=b.x+b.vx*k,z=b.z+b.vz*k,y=b.y+b.vy*t-4.9*t*t;if(b.vy-9.8*t>0||y<.85||y>height||Math.abs(x)>20.6||Math.abs(z)>11.6)continue;const d=Math.hypot(x-p.x,z-p.z);if(d>t*(3+ability(p,"sprint_speed")*.045)+.65)continue;const score=t+d*.12-quality*.3-(useAH?.28:0);if(!best||score<best.score)best={p,x,z,t,score,own,h,j};break;}}
      this.rfAerialTarget=best?{...best,kick:this.lastKick}:null;
      if(best&&best.t<.16){const _hs=best.p.heightScale||1,_headMid=(1.79+.25*best.j)*_hs;if(distance(best.p,b)<.54&&b.y>=1.28*_hs&&b.y<=(1.90+.52*best.j)*_hs&&Math.abs(b.y-_headMid)<.64&&b.vy<0){const p=best.p,goal=21*(1-2*p.team),shoot=best.own&&Math.abs(goal-p.x)<9,aim=best.own?direction(goal-p.x,-p.z):direction((1-2*p.team)*.8,(Math.sign(p.z)||1)*.9);this.rfAerialTarget=null;this.head(p,{shoot,through:false,aim,power:.55,rfAerial:true,clear:!best.own});return;}}
    }else this.rfAerialTarget=null;
    if(b.shot&&this.last){const _sd=direction(b.vx,b.vz);for(const _tm of this.eligible()){if(_tm.team!==this.last.team||!_tm.role||_tm===this.last||(_tm.rfDodgeTime||0)>0)continue;const _dx=_tm.x-b.x,_dz=_tm.z-b.z,_al=_dx*_sd[0]+_dz*_sd[1],_lat=-_dx*_sd[1]+_dz*_sd[0];if(_al>0.2&&_al<10.5&&Math.abs(_lat)<1.35){const _side=_lat>=0?1:-1;_tm.rfDodgeTime=0.46;_tm.rfDodgeMax=0.46;_tm.rfDodgeSide=_side;_tm.rfDodgeDir=[-_sd[1]*_side,_sd[0]*_side];}}}
    if(rec&&rec.header&&b.airPass&&!rec.rfBikePrep){const _rhs=rec.heightScale||1,_rws=rec.widthScale||1;if(rec.header.shoot&&b.y>=0.38&&b.y<1.26*_rhs&&distance(rec,b)<1.02*_rws&&!(rfAirPick(this,rec)==="Accurate Touch"&&b.y>.65)){this.head(rec,{...rec.header,volley:true});return;}if(!(rec.header.shoot&&rfAirPick(this,rec)==="Accurate Touch")&&distance(rec,b)<.58*(rec.header.shoot&&rfSkill(rec,"Accurate Touch")?Math.max(1,factor(rec,"ball_control"))*1.04:factor(rec,"heading_accuracy"))&&b.y>=1.28*_rhs&&b.y<2.28*_rhs*(.82+.18*factor(rec,"jumping"))&&b.vy<0){this.head(rec,rec.header);return;}}
    let caught=null,near=Infinity;
    for(const p of this.eligible()){
      if(p.fallLeft>0||p.fakeStun>0||p.rfBikePrep||p.animTime>0&&["bicycle","bikeRecover"].includes(p.anim))continue;
      const rebound=p.role===0&&this.last===p&&p.rfReboundAt===this.lastKick&&this.t-this.lastKick<2.0&&!b.shot;
      const lhReb=p.role===0&&rfSkill(p,"Long Handling")&&rfIsDefGK(p);const lhDef=lhReb&&this.last&&this.last.team!==p.team&&!b.shot&&b.x*(1-2*p.team)<=-13.7&&Math.abs(b.z)<=7.7;const lhJ=lhReb?clamp((ability(p,"jumping")-40)/90,0,1):0,lhH=lhReb?clamp((ability(p,"gk_handling")-40)/90,0,1):0;if(lhDef&&b.airPass&&b.rfCross&&b.y<2.55+.55*lhJ&&distance(p,b)<1.75+.45*lhH&&Math.random()<.55+.38*lhH){rfSkillFlash(p,"Long Handling");caught=p;near=0;break;}if(rebound&&b.y<(1.05+(lhReb?.45+.3*lhJ:0))&&distance(p,b)<.95+ability(p,"gk_handling")*.004+(lhReb?.32+.2*lhH:0)&&Math.hypot(b.vx,b.vz,b.vy)<9+ability(p,"gk_handling")*.06+(lhReb?2.5:0)){if(lhReb)rfSkillFlash(p,"Long Handling");caught=p;near=0;break;}
      if(this.t<(p.rfCroquetaFooledUntil||0))continue;
      if(p===this.last&&(this.t-this.lastKick<.20||(p===rec&&this.t<(p.knockRelease||0))))continue;
      const keeper=p.role===0;if(keeper)p.saveAim={x:b.x+b.vx*.035,y:Math.max(.15,b.y+.18+b.vy*.035),z:b.z+b.vz*.035};
      if(keeper){const dx=b.x-oldX,dy=b.y-oldY,dz=b.z-oldZ;const gd=clamp((ability(p,"gk_diving")-40)/70,0,1.2),gr=clamp((ability(p,"gk_reflexes")-40)/70,0,1.2),gh=clamp((ability(p,"gk_handling")-40)/70,0,1.2);let contact=false;for(const h of gkHands(p)){const k=clamp(((h[0]-oldX)*dx+(h[1]-.20625-oldY)*dy+(h[2]-oldZ)*dz)/(dx*dx+dy*dy+dz*dz||1),0,1);if(Math.hypot(h[0]-oldX-k*dx,h[1]-.20625-oldY-k*dy,h[2]-oldZ-k*dz)<.28+.06*gd+.04*gr+.02*gh){contact=true;break;}}const bodyContact=this.last?.team!==p.team&&gkBodyHit(p,oldX,oldY,oldZ,b.x,b.y,b.z);if(contact&&b.shot&&this.last?.team!==p.team){const speed=Math.hypot(b.vx,b.vz,b.vy),skill=.45*gr+.35*gh+.20*gd;const ready=clamp(.22-.105*gr,.095,.22);if(this.t-this.lastKick<ready||speed>26+22*skill)contact=false;}if(bodyContact&&!contact&&b.shot&&Math.hypot(b.vx,b.vz,b.vy)<=10+ability(p,"gk_handling")*.10&&b.y<1.8&&!p.fakeStun&&!p.fallLeft){caught=p;near=0;continue;}if(bodyContact&&!contact){const speed=Math.hypot(b.vx,b.vz,b.vy);if(b.shot){this.event("rfSave");this.stats.shotsOnTarget??=[0,0];this.stats.shotsOnTarget[1-p.team]++;}this.stats.saves[p.team]++;this.addPStat(p,'saves',1);if((this.left||0)<=60&&Math.abs((this.score[0]||0)-(this.score[1]||0))<=1)this.addPStat(p,'clutch',1.6);this.last=p;this.lastKick=this.t;p.rfReboundAt=this.t;p.saveAt=this.t;b.x=oldX;b.y=Math.max(0,oldY);b.z=oldZ;b.vx=(1-2*p.team)*Math.max(2,speed*.24);b.vz=(Math.sign(b.z-p.z)||1)*Math.max(1.5,Math.abs(b.vz)*.55);b.vy=Math.max(.5,Math.abs(b.vy)*.35);b.curve=0;b.shot=false;b.penalty=false;b.rfHeaderGoalSkill=null;return;}if(!b.shot&&this.last?.team===p.team&&this.last!==p){const k=clamp(((p.x-oldX)*dx+(p.z-oldZ)*dz)/(dx*dx+dz*dz||1),0,1);const gap=Math.hypot(p.x-oldX-k*dx,p.z-oldZ-k*dz);if(gap<.95&&oldY+k*dy<.65){caught=p;near=0;break;}}
      if(p.anim==='airCatch'&&b.airPass&&contact){if(p.rfAirContact===this.lastKick)continue;p.rfAirContact=this.lastKick;const speed=Math.hypot(b.vx,b.vz,b.vy),h=clamp((ability(p,"gk_handling")-40)/90,0,1),r=clamp((ability(p,"gk_reflexes")-40)/90,0,1);if(Math.random()>clamp(.28+.65*h+.12*r-Math.max(0,speed-7)*.045,.08,.97)){if(Math.random()<.5)continue;b.vx*=.35;b.vz*=.35;b.vy=-Math.abs(b.vy)*.35;b.curve=0;b.airPass=false;this.last=p;this.lastKick=this.t;p.rfReboundAt=this.t;return;}caught=p;near=0;continue;}if(!contact)continue;if(this.t-(p.saveAt??-99)<.18)continue;p.saveAt=this.t;const speed=Math.hypot(b.vx,b.vz,b.vy),handling=ability(p,'gk_handling'),reflex=ability(p,'gk_reflexes');if(speed>6+handling*.16+3*gh*gh){const strength=clamp((handling+reflex)/180,.45,1.2);if(b.shot){this.event("rfSave");this.stats.shotsOnTarget??=[0,0];this.stats.shotsOnTarget[1-p.team]++;}this.stats.saves[p.team]++;this.addPStat(p,'saves',1);if((this.left||0)<=60&&Math.abs((this.score[0]||0)-(this.score[1]||0))<=1)this.addPStat(p,'clutch',1.6);this.last=p;this.lastKick=this.t;p.rfReboundAt=this.t;b.vx=(1-2*p.team)*Math.max(2,speed*.35*strength);b.vz=(Math.sign(b.z-p.z)||1)*Math.max(3,Math.abs(b.vz)*.45);b.vy=1.8;b.curve=0;b.shot=false;b.penalty=false;b.rfHeaderGoalSkill=null;return;}caught=p;near=0;continue;}
      if(b.shot&&this.last&&p.team===this.last.team&&p!==this.last&&((p.rfDodgeTime||0)>0||p!==rec)){continue;}
      const _bSpd=Math.hypot(b.vx,b.vz,b.vy),_hs=p.heightScale||1,_ws=p.widthScale||1;
      const dx=b.x-oldX,dz=b.z-oldZ,k=clamp(((p.x-oldX)*dx+(p.z-oldZ)*dz)/(dx*dx+dz*dz||1),0,1),d=Math.hypot(p.x-oldX-k*dx,p.z-oldZ-k*dz),hitY=oldY+(b.y-oldY)*k;
      const _isFastOrAir=_bSpd>4.4||hitY>=0.48;
      if(_isFastOrAir&&!(p===this.last&&this.t-this.lastKick<.24)){const _headHit=hitY>=1.50*_hs&&hitY<=2.04*_hs&&d<0.28*_ws+0.20,_torsoHit=hitY>=0.78*_hs&&hitY<1.50*_hs&&d<0.36*_ws+0.20,_legHit=hitY>=0.12&&hitY<0.78*_hs&&d<0.30*_ws+0.20&&p!==rec;if(_headHit||_torsoHit||_legHit){const _nx0=b.x-p.x,_nz0=b.z-p.z,_nl=Math.hypot(_nx0,_nz0)||1,_nx=_nx0/_nl,_nz=_nz0/_nl,_vn=b.vx*_nx+b.vz*_nz;if(_vn<0&&!(b.shot&&p.team===this.last?.team)){const _e=_headHit?.50:_torsoHit?.42:.52,_push=(_headHit?0.28:_torsoHit?0.36:0.30)*_ws+0.22;b.x=p.x+_nx*_push;b.z=p.z+_nz*_push;b.vx=(b.vx-(1+_e)*_vn*_nx)*0.78;b.vz=(b.vz-(1+_e)*_vn*_nz)*0.78;b.vy=_headHit?Math.max(1.2,b.vy*.55+.9):clamp(b.vy*.58+.35,-2.0,3.2);b.curve=(b.curve||0)*.25;b.shot=false;b.airPass=false;b.rfHeaderGoalSkill=null;this.last=p;this.lastKick=this.t;p.rfBumpTime=0.28;p.rfBumpMax=0.28;p.rfBumpX=-_nx;p.rfBumpZ=-_nz;this.event('bounce',Math.min(18,Math.abs(_vn)*1.1));return;}}}
      const reach=p===rec?1.32*(.65+.35*factor(p,"ball_control")):1.02*factor(p,"interceptions")*rfSigReach(p);
      if(d<reach&&d<near&&hitY<(p===rec&&rfSig(p,"Acrobatic Finisher")?.86:.75)){
        near=d;caught=p;}
    }
    if(caught){if(caught.fakeStun>0){caught.fakeStun=0;caught.delay=0;}if(caught.role!==0&&caught===rec&&b.shot&&Math.hypot(b.vx,b.vz)>29&&Math.random()<.22){b.vx*=.27;b.vz*=.27;b.vy=.45;this.last=caught;this.lastKick=this.t;return;}if(caught.role!==0&&caught!==rec&&Math.hypot(b.vx,b.vz)>30){const f=direction(b.x-caught.x,b.z-caught.z);b.vx=f[0]*5;b.vz=f[1]*5;b.vy=1.1;b.curve=0;b.shot=false;this.last=caught;this.lastKick=this.t;return;}const recovered=caught.role===0&&this.last===caught&&caught.rfReboundAt===this.lastKick&&!b.shot;const backpass=caught.role===0&&this.last?.team===caught.team&&!b.shot&&!recovered; if(caught.role===0&&!backpass){if(!recovered){if(b.shot){this.event("rfSave");this.stats.shotsOnTarget??=[0,0];this.stats.shotsOnTarget[1-caught.team]++;}this.stats.saves[caught.team]++;this.addPStat(caught,'saves',1);if((this.left||0)<=60&&Math.abs((this.score[0]||0)-(this.score[1]||0))<=1)this.addPStat(caught,'clutch',1.6);}const _smother=recovered||(b.y<0.82&&caught.x*(1-2*caught.team)<-13.5);if(caught.saveStartZ==null){caught.anim=_smother?"gkSmother":"catch";caught.animTime=_smother?.68:.65;}}this.ball.rfHeaderGoalSkill=null;this.give(caught);if(this.owner!==caught)return;if(caught.role===0){caught.rfReboundAt=null;}if(caught.role===0&&!backpass){caught.holding=true;if(caught.saveStartZ==null){const _smother2=recovered||(b.y<0.82&&caught.x*(1-2*caught.team)<-13.5);caught.anim=_smother2?"gkSmother":"catch";caught.animTime=_smother2?.68:.65;}this.setRestart(caught,"THỦ MÔN PHÁT BÓNG");}return;}
    if(Math.abs(b.x)>21){const side=b.x>0?0:1;const k=(21*Math.sign(b.x)-oldX)/(b.x-oldX||1);
      if(Math.abs(oldZ+k*(b.z-oldZ))<2.0&&oldY+k*(b.y-oldY)<2.08){this.celebrate(side);return;}
      if(b.shot)this.event("rfMiss");const defending=1-side; if(this.last?.team===defending)this.queueOut(side,Math.sign(b.x)*20.1,Math.sign(b.z||1)*11.1,"PHẠT GÓC");else this.queueOut(defending,Math.sign(b.x)*18.8,0,"PHÁT BÓNG");return;}
    if(Math.abs(b.z)>12){this.queueOut(1-(this.last?.team??0),clamp(b.x,-19.8,19.8),Math.sign(b.z)*11.1);}
  }
}
