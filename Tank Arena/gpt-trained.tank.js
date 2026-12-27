// @tank-api 1
// @tank No.1
// @name GPT v7
// @hz 120
// TANK ARENA · GPT v7 · public driver / 120 Hz
// Uses conditional shot baiting and sampled reachability.
// Lower-value long shots give way to a reserve for short-range counterfire.
// Change only @tank to select a different seat. No host internals are used.
'use strict';
const planTank=(()=>{
  const COLS=11, ROWS=6, CELL=80, W=COLS*CELL, H=ROWS*CELL, CELLS=COLS*ROWS;
  const STEP=1/120, WALL=2.35, HULL=10.3, BALL=2.6, NOSE=16.5;
  const SPEED=83, REVERSE=SPEED*.7, TURN=3.55, SHOT_SPEED=232, LIFE=9, GRACE=2.5;
  const FUTURE=2.5, AIM_TIME=LIFE, IMMUNE=.08, COOLDOWN=.16, SAFE_START=.95;
  const MAG_SIZE=5, MAX_IN_FLIGHT=5, RELOAD_TIME=1.6;
  const TAU=Math.PI*2, EPS=1e-7, SKIN=.00012;
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));
  const sq=(x,y)=>x*x+y*y;
  const wrap=a=>a-TAU*Math.floor((a+Math.PI)/TAU);
  const cellAt=(x,y)=>clamp(Math.floor(y/CELL),0,ROWS-1)*COLS+clamp(Math.floor(x/CELL),0,COLS-1);
  const centers=Array.from({length:CELLS},(_,i)=>({x:(i%COLS+.5)*CELL,y:(Math.floor(i/COLS)+.5)*CELL}));


  class Maze {
    constructor(layout){
      this.links=layout.links;this.walls=[];this.bins=Array.from({length:CELLS},()=>[]);
      for(const w of layout.walls){
        const vert=w.x1===w.x2;
        this.addWall(vert,vert?w.x1:w.y1,vert?w.y1:w.x1,vert?w.y2:w.x2);
      }
      this.seen=new Uint32Array(this.walls.length);this.serial=0;
      this.distance=this.links.map((_,start)=>{
        const d=new Int16Array(CELLS).fill(-1),queue=[start];d[start]=0;
        for(let k=0;k<queue.length;k++)for(const n of this.links[queue[k]])if(d[n]<0){d[n]=d[queue[k]]+1;queue.push(n);}
        return d;
      });
    }
    addWall(vertical,line,lo,hi) {
      if(line%CELL!==0)this.offGrid=true;
      const x1=vertical?line:lo,y1=vertical?lo:line,x2=vertical?line:hi,y2=vertical?hi:line;
      const id=this.walls.push({vertical,line,lo,hi,x1,y1,x2,y2})-1;
      const pad=HULL+WALL+1;
      for(let y=clamp(Math.floor((y1-pad)/CELL),0,ROWS-1);y<=clamp(Math.floor((y2+pad)/CELL),0,ROWS-1);y++)
        for(let x=clamp(Math.floor((x1-pad)/CELL),0,COLS-1);x<=clamp(Math.floor((x2+pad)/CELL),0,COLS-1);x++)
          this.bins[y*COLS+x].push(id);
    }
    sweep(x,y,dx,dy,limit,radius,out) {
      out.d=limit;out.surface=-1;out.hit=false;out.corner=false;out.nx=out.ny=0;
      let ix=clamp(Math.floor(x/CELL),0,COLS-1),iy=clamp(Math.floor(y/CELL),0,ROWS-1);
      if(!this.offGrid&&limit<CELL*.5){
        const inset=radius+WALL+limit+EPS,lx=x-ix*CELL,ly=y-iy*CELL;
        if(lx>inset&&ly>inset&&lx<CELL-inset&&ly<CELL-inset)return false;
      }
      const signX=dx>=0?1:-1,signY=dy>=0?1:-1;
      const stepX=Math.abs(dx)>1e-12?CELL/Math.abs(dx):Infinity;
      const stepY=Math.abs(dy)>1e-12?CELL/Math.abs(dy):Infinity;
      let nextX=Number.isFinite(stepX)?((ix+(signX>0?1:0))*CELL-x)/dx:Infinity;
      let nextY=Number.isFinite(stepY)?((iy+(signY>0?1:0))*CELL-y)/dy:Infinity;
      const serial=++this.serial,r=radius+WALL;
      if(serial>=0xfffffffe){this.serial=0;this.seen.fill(0);}
      while(ix>=0&&ix<COLS&&iy>=0&&iy<ROWS){
        const bin=this.bins[iy*COLS+ix];
        for(let k=0;k<bin.length;k++){
          const id=bin[k];if(this.seen[id]===serial)continue;this.seen[id]=serial;
          const before=out.d,had=out.hit;sweepWall(this.walls[id],x,y,dx,dy,r,out);
          if(out.hit&&(!had||out.d<before-EPS))out.surface=id;
        }
        if(Math.min(nextX,nextY)>out.d+EPS)break;
        if(Math.abs(nextX-nextY)<EPS){ix+=signX;iy+=signY;nextX+=stepX;nextY+=stepY;}
        else if(nextX<nextY){ix+=signX;nextX+=stepX;}else{iy+=signY;nextY+=stepY;}
      }
      return out.hit;
    }
    clear(x,y,tx,ty,radius=BALL) {
      const dx=tx-x,dy=ty-y,d=Math.hypot(dx,dy);
      return d<EPS||!this.sweep(x,y,dx/d,dy/d,d,radius,losHit);
    }

  }
  const losHit={},bodyHit={},rayHit={};
  function recordHit(out,t,nx,ny) {
    if(t< -EPS||t>out.d+EPS)return;
    t=Math.max(0,t);
    if(out.hit&&Math.abs(t-out.d)<=EPS){
      if(Math.abs(nx*out.ny-ny*out.nx)>1e-4){
        out.corner=true;const len=Math.hypot(nx+out.nx,ny+out.ny);
        if(len>EPS){out.nx=(nx+out.nx)/len;out.ny=(ny+out.ny)/len;}
      }
      return;
    }
    out.hit=true;out.d=t;out.nx=nx;out.ny=ny;out.corner=false;
  }
  function sweepCircle(x,y,dx,dy,cx,cy,r,out) {
    const mx=x-cx,my=y-cy,b=mx*dx+my*dy;
    if(b>=-EPS)return;
    const cross=mx*dy-my*dx,disc=r*r-cross*cross;
    if(disc<=1e-10)return;
    const t=-b-Math.sqrt(disc);
    if(t>out.d+EPS||t< -SKIN*2)return;
    const nx=mx+dx*t,ny=my+dy*t,inv=1/Math.hypot(nx,ny);
    recordHit(out,Math.max(0,t),nx*inv,ny*inv);
  }
  function sweepWall(w,x,y,dx,dy,r,out) {
    const across=w.vertical?x:y,along=w.vertical?y:x;
    const dv=w.vertical?dx:dy,da=w.vertical?dy:dx;
    if(Math.abs(dv)>1e-12){
      const normal=dv>0?-1:1,t=(w.line+normal*r-across)/dv;
      if(t>=-EPS&&t<=out.d+EPS){
        const u=along+da*t;
        if(u>=w.lo-EPS&&u<=w.hi+EPS)recordHit(out,t,w.vertical?normal:0,w.vertical?0:normal);
      }
    }
    sweepCircle(x,y,dx,dy,w.x1,w.y1,r,out);sweepCircle(x,y,dx,dy,w.x2,w.y2,r,out);
  }
  function slide(maze,s,dx,dy,obstacles) {
    for(let i=0;i<4;i++){
      const d=Math.hypot(dx,dy);if(d<1e-7)return;
      const nx=dx/d,ny=dy/d;
      maze.sweep(s.x,s.y,nx,ny,d,HULL,bodyHit);
      if(obstacles)for(const other of obstacles){
        if(!other.alive||other.id===s.id||Math.abs(other.x-s.x)>2*HULL+d||Math.abs(other.y-s.y)>2*HULL+d)continue;
        sweepCircle(s.x,s.y,nx,ny,other.x,other.y,2*HULL,bodyHit);
      }
      if(!bodyHit.hit){s.x+=dx;s.y+=dy;return;}
      const travel=Math.max(0,bodyHit.d-SKIN);
      s.x+=nx*travel;s.y+=ny*travel;
      if(bodyHit.corner)return;
      const left=d-travel,dot=Math.min(0,nx*bodyHit.nx+ny*bodyHit.ny);
      dx=(nx-dot*bodyHit.nx)*left;dy=(ny-dot*bodyHit.ny)*left;
    }
  }
  // Exact free-space unicycle arc; both players and every predictive controller use this primitive.
  function drive(maze,s,throttle,steer,dt,obstacles=null) {
    const a=s.a,w=TURN*steer,b=a+w*dt,v=throttle<0?REVERSE*throttle:SPEED*throttle;
    s.a=wrap(b);if(!v)return;
    let dx,dy;
    if(w){dx=(Math.sin(b)-Math.sin(a))*v/w;dy=(Math.cos(a)-Math.cos(b))*v/w;}
    else{dx=Math.cos(a)*v*dt;dy=Math.sin(a)*v*dt;}
    slide(maze,s,dx,dy,obstacles);
  }
  function trace(maze,x,y,dx,dy,duration,maxBounces=Infinity) {
    const path=[];let time=0,bounces=0;
    // Positive separation after a contact makes a grazing hit leave the surface.
    while(time<duration-1e-10&&bounces<=maxBounces){
      const remain=(duration-time)*SHOT_SPEED,hit=maze.sweep(x,y,dx,dy,remain,BALL,rayHit);
      const dist=hit?rayHit.d:remain,ex=x+dx*dist,ey=y+dy*dist;
      const t1=hit?time+dist/SHOT_SPEED:duration;
      path.push({x,y,ex,ey,t0:time,t1,vx:dx*SHOT_SPEED,vy:dy*SHOT_SPEED,bounces,hit,surface:rayHit.surface});
      if(!hit||t1>=duration-EPS)break;
      const nx=rayHit.nx,ny=rayHit.ny;
      if(rayHit.corner){dx=-dx;dy=-dy;}else{const dot=dx*nx+dy*ny;dx-=2*dot*nx;dy-=2*dot*ny;}
      const norm=Math.hypot(dx,dy);dx/=norm;dy/=norm;
      x=ex+nx*SKIN;y=ey+ny*SKIN;time=t1;bounces++;
    }
    return path;
  }
  function shotPath(maze,s,angle,duration,maxBounces) {
    const dx=Math.cos(angle),dy=Math.sin(angle);
    if(maze.sweep(s.x,s.y,dx,dy,NOSE,BALL,rayHit))return null;
    return trace(maze,s.x+dx*NOSE,s.y+dy*NOSE,dx,dy,duration,maxBounces);
  }

  function near2(rx,ry,vx,vy,dt) {
    const v2=vx*vx+vy*vy,t=v2>1e-9?clamp(-(rx*vx+ry*vy)/v2,0,dt):0;
    return sq(rx+vx*t,ry+vy*t);
  }
  function enterTime(rx,ry,vx,vy,r,dt) {
    const c=sq(rx,ry)-r*r;if(c<=0)return 0;
    const a=sq(vx,vy),b=rx*vx+ry*vy,disc=b*b-a*c;
    if(a<1e-10||b>=0||disc<0)return Infinity;
    const t=c/(-b+Math.sqrt(disc));return t<=dt+EPS?t:Infinity;
  }

  class TrajectoryCache {
    constructor(){this.parts=[];this.danger=new Float32Array(CELLS);this.mass=new Float32Array(CELLS);
      this.axisX=new Float32Array(CELLS);this.axisY=new Float32Array(CELLS);}

    heat() {
      const {mass,axisX,axisY,danger}=this;mass.fill(0);axisX.fill(0);axisY.fill(0);
      for(const p of this.parts){
        const u=p.vx/SHOT_SPEED,v=p.vy/SHOT_SPEED;
        for(let t=p.t0;t<p.t1-EPS;t+=.14){
          const span=Math.min(.14,p.t1-t),local=t+span*.5-p.t0;
          const c=cellAt(p.x+p.vx*local,p.y+p.vy*local),weight=span*(1.35-.36*t);
          mass[c]+=weight;axisX[c]+=weight*(u*u-v*v);axisY[c]+=weight*2*u*v;
        }
      }
      for(let c=0;c<CELLS;c++)danger[c]=mass[c]*1.8+Math.max(0,mass[c]-Math.hypot(axisX[c],axisY[c]))*2.5;
    }
    nearby(tank,horizon) {
      const out=[];
      for(const p of this.parts){
        const lo=Math.max(p.t0,p.owner===tank.id?p.immune:0),hi=Math.min(p.t1,horizon);if(hi<=lo)continue;
        const radius=SPEED*hi+HULL+BALL+15;
        if(near2(p.x+p.vx*(lo-p.t0)-tank.x,p.y+p.vy*(lo-p.t0)-tank.y,p.vx,p.vy,hi-lo)<=radius*radius)out.push(p);
      }
      return out;
    }
  }

  const BALANCED={bank:.1,dodge:1,block:0,hunt:1,opportunism:1};

  // All 16 loci are dimensionless in [0,1]. The version fixes both order and meaning.
  const GENE_KEYS=['dodgeMargin','escapeVolume','redLine','bankDecay','pincer','reserve','engageRange','wallGap',
    'reverseAngle','flick','pressure','harvest','peek','turnLead','syncWindow','bodySpace'];
  const BASE_GENOME=[.44,.65,.66,.57,.59,.62,.46,.44,.51,.54,.55,.50,.61,.56,.55,.57];
  function validGenome(v){return Array.isArray(v)&&v.length===GENE_KEYS.length&&v.every(n=>Number.isFinite(n)&&n>=0&&n<=1);}
  function decodeGenome(v,style){
    const g=validGenome(v)?v:BASE_GENOME;
    return {...style,dodge:style.dodge*(.75+.53*g[0]),margin:.20+2.8*g[0],volume:10+33*g[1],
      red:.24+1.25*g[2],bank:style.bank+(g[3]-.5)*2.7,pincer:.32+.43*g[4]-(style.block||0)*.008,reserve:.48+.4*g[5],
      range:15+33*g[6],wallGap:2+13*g[7],reverse:1.70+.66*g[8],flick:.30+.38*g[9],
      hunt:style.hunt*(.73+.52*g[10]),opportunism:style.opportunism*(.55+.90*g[11]),
      peek:.36+1.26*g[12],turnPrice:3+6*g[13],sync:.08+.10*g[14],spacing:.7+.60*g[15]};
  }
  function steerTo(f,diff,dt,tolerance=.0015){
    const angle=Math.abs(diff);
    return {f,r:angle<tolerance?0:Math.sign(diff),turnFor:Math.min(dt,angle/TURN)};
  }
  function navControl(s,point,dt=STEP,reverseAngle=2.04,previous=0) {
    const dx=point.x-s.x,dy=point.y-s.y,d=Math.hypot(dx,dy);
    if(d<3)return {f:0,r:0};
    let diff=wrap(Math.atan2(dy,dx)-s.a);
    const reverse=Math.abs(diff)>reverseAngle+.16*Math.sign(previous);
    if(reverse)diff=wrap(diff+Math.PI);
    const sign=reverse?-1:1;
    return steerTo(Math.abs(diff)<(sign===previous?1.46:1.33)?sign:0,diff,dt);
  }
  // Loaded rounds and occupied projectile slots are two independent resources.
  function roundsAt(t,at){
    return t.reloadUntil>0&&at+EPS>=t.reloadUntil?MAG_SIZE:t.ammo;
  }
  function availableShots(t,at){
    return Math.min(roundsAt(t,at),MAX_IN_FLIGHT-t.active);
  }
  function hasCountershot(g,s,target){
    if(target.active>=MAX_IN_FLIGHT)return false;
    const bearing=Math.atan2(s.y-target.y,s.x-target.x);
    return Math.max(target.cool-g.time,Math.abs(wrap(bearing-target.a))/TURN)<.32;
  }
  function chooseTarget(g,s) {
    const c=cellAt(s.x,s.y),m=g.maze;let pick=null,best=-Infinity;
    for(const t of g.tanks){
      if(!t.alive||t===s)continue;
      const tc=cellAt(t.x,t.y),degree=m.links[tc].length,steps=m.distance[c][tc];
      const exposed=steps<=3&&!hasCountershot(g,s,t)&&m.clear(s.x,s.y,t.x,t.y,BALL);
      const reloadWindow=Math.max(0,t.reloadUntil-g.time);
      const nearbyReload=steps<=3&&availableShots(s,g.time)>0?Math.min(1.5,reloadWindow):0;
      const value=-steps*1.4-Math.hypot(t.x-s.x,t.y-s.y)/190
        +s.profile.opportunism*(Math.min(3,g.cache.danger[tc])+(degree===1?1.6:0)+(exposed?1.35:0)+nearbyReload)+(s.target===t.id?.7:0);
      if(value>best){best=value;pick=t;}
    }
    return pick;
  }
  function tacticalRoute(g,s) {
    const m=g.maze,c=cellAt(s.x,s.y),target=chooseTarget(g,s);s.target=target?target.id:-1;
    s.visits[c]=g.time;
    if(!target){s.waypoint=centers[c];return;}
    const tc=cellAt(target.x,target.y),cost=new Float64Array(CELLS).fill(Infinity);
    const previous=new Int16Array(CELLS).fill(-1),used=new Uint8Array(CELLS);
    const crowd=new Float32Array(CELLS);
    for(const bot of g.tanks)if(bot.alive&&bot!==s&&bot!==target){
      const oc=cellAt(bot.x,bot.y);crowd[oc]+=1.3;for(const n of m.links[oc])crowd[n]+=.35;
    }
    // Weighted Dijkstra. Crossing fire raises both route cost and destination cost.
    cost[c]=0;
    for(let k=0;k<CELLS;k++){
      let u=-1,low=Infinity;
      for(let i=0;i<CELLS;i++)if(!used[i]&&cost[i]<low){low=cost[i];u=i;}
      if(u<0)break;used[u]=1;
      for(const n of m.links[u]){
        const recently=g.time-s.visits[n]<1.4&&n!==tc?.35:0;
        const step=1+Math.min(7,g.cache.danger[n])*.83*s.profile.dodge+crowd[n]+recently;
        if(cost[u]+step<cost[n]){cost[n]=cost[u]+step;previous[n]=u;}
      }
    }
    const counter=hasCountershot(g,s,target);
    const usable=availableShots(s,g.time),punishReload=target.reloadUntil>g.time+.38&&usable>0;
    const pushed=punishReload||g.time-g.lastKill>5.5||g.time-s.lastFire>1.85;
    const breakingStall=g.time-g.lastKill>15,needSpace=usable<=1&&(counter||usable===0);
    let goals=[tc,...m.links[tc]],goal=tc,high=-Infinity;
    const armed=usable>0,approaching=armed&&m.distance[c][tc]>=2&&m.distance[c][tc]<=6;
    if(approaching){
      // Compare nearby firing positions on the route, including the far side of a corner.
      for(let n=0;n<CELLS;n++)if(m.distance[c][n]<=3&&m.distance[n][tc]<=3&&!goals.includes(n)){
        const q=centers[n],r=sq(q.x-target.x,q.y-target.y);
        if(r<185**2&&r>43**2&&m.clear(q.x,q.y,target.x,target.y,BALL))goals.push(n);
      }
    }
    if(m.distance[c][tc]<=3&&needSpace&&!breakingStall){
      for(const n of m.links[tc])for(const side of m.links[n])if(!goals.includes(side))goals.push(side);
    }
    if(s.unstickUntil>g.time)goals=m.links[c].filter(n=>m.links[n].length>1);
    if(!goals.length)goals=m.links[c];
    for(const n of goals){
      const p=centers[n],sight=m.clear(p.x,p.y,target.x,target.y);
      let value=-cost[n]*.48-Math.min(7,g.cache.danger[n])*1.15-crowd[n]*1.2
        -(m.links[n].length===1&&n!==tc?2:0)+(sight?2.8:0)
        +(n===tc?(pushed?3.5:1.6)*s.profile.hunt:0);
      const range=Math.hypot(p.x-target.x,p.y-target.y);
      if(s.gpt&&usable&&sight&&range<210){
        if(capacityWait(g,target)>.75)value+=clamp((130-range)/50,0,1)*2;
        const idle=Math.min(2,capacityWait(g,target));
        const walk=Math.max(0,Math.hypot(p.x-s.x,p.y-s.y)-CELL*.3)/SPEED;
        if(idle>walk+.17)value+=Math.min(1.4,idle-walk)*3.4-Math.abs(range-68)/100;
      }
      if(approaching&&sight&&range>42&&range<190){
        const angle=Math.atan2(p.y-target.y,p.x-target.x),theirTurn=Math.abs(wrap(angle-target.a))/TURN;
        const disabled=Math.max(0,target.cool-g.time);
        value+=1.4+Math.min(1.1,Math.max(disabled,theirTurn))*2.5-Math.abs(range-92)/135;
      }
      value-=Math.max(0,(needSpace?100:62)/s.profile.hunt-range)/CELL*(breakingStall?1.2:needSpace?7:3.2);
      if(n===c&&(!s.aim||pushed))value-=4;
      if(s.unstickUntil>g.time)value-=Math.max(0,3-(g.time-s.visits[n]))*2;
      if(value>high){high=value;goal=n;}
    }
    if(breakingStall&&!s.pass){
      const hidden=!m.clear(s.x,s.y,target.x,target.y,BALL);
      if(hidden&&((g.tick+s.id*131)%420<280||g.time-g.lastKill>29)){
        goal=tc;s.pushUntil=g.time+1.04;
      }
    }
    const path=[];for(let u=goal;u!==c&&u>=0;u=previous[u])path.push(u);
    path.reverse();s.route=path;
    let p=path.length?centers[path[0]]:centers[c];
    if(path.length>1&&m.clear(s.x,s.y,centers[path[1]].x,centers[path[1]].y,HULL+(s.gpt?6:0)))p=centers[path[1]];
    if(goal===tc&&m.distance[c][tc]<=2&&m.clear(s.x,s.y,target.x,target.y,HULL)){
      const dx=s.x-target.x,dy=s.y-target.y,range=Math.hypot(dx,dy);
      const standOff=2*HULL+(s.profile.range+(needSpace?13:0)-(punishReload?11:0))/s.profile.hunt+(counter?24:0);
      const fraction=Math.min(1,standOff/Math.max(range,EPS));
      p={x:target.x+dx*fraction,y:target.y+dy*fraction};
    }
    if(!m.clear(s.x,s.y,p.x,p.y,HULL))p=centers[c];
    s.waypoint=spaceToReload(g,s,target,p);
    if(g.time-s.progressTime>=1.15){
      if(sq(s.x-s.progressX,s.y-s.progressY)<36&&(g.time-s.lastFire>1.3||breakingStall)){s.unstickUntil=g.time+1.2;if(breakingStall)s.pushUntil=g.time+1.4;}
      s.progressX=s.x;s.progressY=s.y;s.progressTime=g.time;
    }
  }

  const BANKS=6, BEARINGS=2048, ANGLE_TOL=Math.PI/3600, RAD=HULL+BALL;
  const SAMPLE=.17, SAMPLES=Math.ceil((AIM_TIME+Math.PI/TURN+.45)/SAMPLE);
  const octants=[];
  for(const majorX of [true,false])for(const dx of [-1,1])for(const dy of [-1,1]){
    const base=Math.atan2(majorX?0:dy,majorX?dx:0);
    octants.push({majorX,dx,dy,base,rotation:Math.sign(wrap(Math.atan2(dy,dx)-base))});
  }
  function opticalEdges(m){
    if(m.opticalEdges)return m.opticalEdges;
    return m.opticalEdges=centers.map((p,c)=>[0,1,2,3].map(side=>{
      const vertical=side<2,sign=side%2?1:-1;
      const n=c+sign*(vertical?1:COLS),open=m.links[c].includes(n);
      const plane=(vertical?p.x:p.y)+sign*(CELL*.5-(open?0:WALL+BALL));
      const mid=vertical?p.y:p.x;
      return {vertical,plane,lo:mid-CELL*.5,hi:mid+CELL*.5,next:open?n:-1};
    }));
  }
  // Each octant is a cone of slopes v/u in [0,1]. Clip it against every open
  // portal or reflecting face. A reflection flips the affine image of the next cell.
  function imageAtlas(m,ox,oy,sector=null,onCell=null,horizon=AIM_TIME){
    const bins=onCell?null:Array.from({length:CELLS},()=>[]),edges=opticalEdges(m),limit=(horizon*SHOT_SPEED+NOSE+RAD)**2;
    function visit(c,o,sx,sy,tx,ty,lo,hi,banks){
      if(onCell)onCell(c,o,sx,sy,tx,ty,lo,hi,banks);
      else{
        // Grid faces lie on tenths after mirroring. This integer keys the affine image, not the angle.
        const imageKey=((Math.round(tx*10)+131072)*262144+Math.round(ty*10)+131072)*4+(sx<0?2:0)+(sy<0?1:0);
        bins[c].push({c,o,sx,sy,tx,ty,lo,hi,banks,imageKey});
      }
      const sides=edges[c];
      for(let axis=0;axis<2;axis++){
        const e=sides[axis===0?(sx*o.dx>0?1:0):(sy*o.dy>0?3:2)];
        if(e.next<0&&banks===BANKS)continue;
        const x1=sx*(e.vertical?e.plane:e.lo)+tx-ox,x2=sx*(e.vertical?e.plane:e.hi)+tx-ox;
        const y1=sy*(e.vertical?e.lo:e.plane)+ty-oy,y2=sy*(e.vertical?e.hi:e.plane)+ty-oy;
        if(sq(clamp(0,Math.min(x1,x2),Math.max(x1,x2)),clamp(0,Math.min(y1,y2),Math.max(y1,y2)))>limit)continue;
        const u1=o.majorX?x1*o.dx:y1*o.dy,u2=o.majorX?x2*o.dx:y2*o.dy;
        const v1=o.majorX?y1*o.dy:x1*o.dx,v2=o.majorX?y2*o.dy:x2*o.dx;
        let low,high;
        if(o.majorX===e.vertical){
          if(u1<=EPS)continue;low=Math.min(v1,v2)/u1;high=Math.max(v1,v2)/u1;
        }else{
          if(v1<0||Math.max(u1,u2)<=EPS)continue;
          low=v1/Math.max(u1,u2);high=Math.min(u1,u2)>EPS?v1/Math.min(u1,u2):Infinity;
        }
        low=Math.max(lo,low);high=Math.min(hi,high);if(high-low<1e-10)continue;
        if(e.next>=0)visit(e.next,o,sx,sy,tx,ty,low,high,banks);
        else if(e.vertical)visit(c,o,-sx,sy,tx+2*sx*e.plane,ty,low,high,banks+1);
        else visit(c,o,sx,-sy,tx,ty+2*sy*e.plane,low,high,banks+1);
      }
    }
    for(const o of octants){
      let lo=0,hi=1;
      if(sector){
        const mid=wrap(sector.a-o.base)*o.rotation;
        const a=Math.max(0,mid-sector.half),b=Math.min(Math.PI/4,mid+sector.half);
        if(b<=a)continue;lo=Math.tan(a);hi=Math.tan(b);
      }
      visit(cellAt(ox+o.dx*EPS,oy+o.dy*EPS),o,1,1,0,0,lo,hi,0);
    }
    return {x:ox,y:oy,bins,horizon};
  }
  const FAN_NAMES=['hit','left','right','brake','run','back','hook'];
  function makeTrack(g,t,kind='hit'){
    const st={x:t.x,y:t.y,a:t.a,id:t.id},points=[{x:t.x,y:t.y}],segs=[],cells=new Set();
    const forward=t.vx*Math.cos(t.a)+t.vy*Math.sin(t.a);
    const measured=clamp(forward/(forward<0?REVERSE:SPEED),-1,1);
    const throttle=t.observed?t.lastDrive:measured;
    const steer=clamp((t.observed ? .65*t.appliedYaw+.35*t.omega : t.omega)/TURN,-1,1);
    const arcTime=t.observed?clamp(.28+(g.time-t.steerChanged)*.55,.3,.82):.67;
    let dest=null;
    const flank=kind.startsWith('left')?-1:kind.startsWith('right')?1:0,delayed=kind.endsWith('Gate');
    if(flank){
      const side=t.a+flank*Math.PI/2;
      let high=-Infinity;
      for(const bend of [0,-.56,.56,1.04,-1.04]){
        const a=side+bend,dx=Math.cos(a),dy=Math.sin(a);
        g.maze.sweep(t.x,t.y,dx,dy,CELL*.86,HULL,losHit);
        const len=Math.max(0,losHit.d-.05),value=len*(.69+.31*Math.cos(bend));
        if(value>high){high=value;dest={x:t.x+dx*len,y:t.y+dy*len};}
      }
    }
    let minX=t.x,maxX=t.x,minY=t.y,maxY=t.y;
    for(let i=0;i<SAMPLES;i++){
      const x=st.x,y=st.y,angle=st.a,tm=i*SAMPLE;
      if(kind!=='brake'){
        for(let j=0;j<2;j++){
          const h=SAMPLE*.5,at=tm+j*h;
          if(dest&&(!delayed||at>=.22)){const c=navControl(st,dest,h,t.profile.reverse);driveInput(g.maze,st,c,h);}
          else if(dest)drive(g.maze,st,throttle,steer,h);
          else if(kind==='hit')drive(g.maze,st,throttle,steer*Math.max(0,1-at/arcTime),h);
          else drive(g.maze,st,kind==='back'?-1:1,kind==='hook'&&at<.34?1:0,h);
        }
      }
      points.push({x:st.x,y:st.y});segs.push({x,y,vx:(st.x-x)/SAMPLE,vy:(st.y-y)/SAMPLE});
      const xl=clamp(Math.floor((Math.min(x,st.x)-RAD)/CELL),0,COLS-1),xr=clamp(Math.floor((Math.max(x,st.x)+RAD)/CELL),0,COLS-1);
      const yt=clamp(Math.floor((Math.min(y,st.y)-RAD)/CELL),0,ROWS-1),yb=clamp(Math.floor((Math.max(y,st.y)+RAD)/CELL),0,ROWS-1);
      for(let row=yt;row<=yb;row++)for(let col=xl;col<=xr;col++)cells.add(row*COLS+col);
      minX=Math.min(minX,st.x);maxX=Math.max(maxX,st.x);minY=Math.min(minY,st.y);maxY=Math.max(maxY,st.y);
      if((kind==='brake'||tm>.85)&&x===st.x&&y===st.y&&angle===st.a){
        // With latched controls and fixed walls a resting tail is exactly constant.
        const pos=points.at(-1),still=segs.at(-1);
        while(segs.length<SAMPLES){segs.push(still);points.push(pos);}break;
      }
    }
    return {target:t.id,kind,lane:FAN_NAMES.indexOf(kind),at:g.time,points,segs,cells:[...cells],minX,maxX,minY,maxY};
  }
  function forecast(g,t,kind='hit'){
    if(!t.predictions||g.tick-t.predictionTick>=8||t.predictionDrive!==t.lastDrive){
      t.predictions={};t.predictionTick=g.tick;t.predictionDrive=t.lastDrive;
    }
    return t.predictions[kind]||(t.predictions[kind]=makeTrack(g,t,kind));
  }
  function targetsFor(g,s,flanks=true){
    const out=[];
    for(const t of g.tanks)if(t!==s&&t.alive){
      out.push(forecast(g,t));
      if(flanks&&s.gpt?.exchange?.target===t.id&&s.gpt.exchange.ready)out.push(s.gpt.exchange.track);
      if(flanks&&((t.id===s.target&&availableShots(s,g.time+.26)>=2)||t.id===s.burst?.target)){
        out.push(forecast(g,t,'left'),forecast(g,t,'right'));
        if(sq(t.x-s.x,t.y-s.y)<(CELL*3.5)**2)out.push(forecast(g,t,'leftGate'),forecast(g,t,'rightGate'));
      }
    }
    return out;
  }
  function trackPoint(q,time){
    const i=clamp(Math.floor(time/SAMPLE),0,SAMPLES-1),p=q.segs[i],d=clamp(time-i*SAMPLE,0,SAMPLE);
    return {x:p.x+p.vx*d,y:p.y+p.vy*d};
  }
  // The turn time depends on the unknown intercept bearing. Iterate the moving
  // image, then bracket total arrival time if a close, rapidly turning target oscillates.
  function imageIntercept(g,s,q,v,delay=null){
    const age=g.time-q.at;
    let t=0,angle=0,wait=0,fly=0,ix=0,iy=0;
    function residual(total){
      const p=trackPoint(q,age+total);ix=v.sx*p.x+v.tx-s.x;iy=v.sy*p.y+v.ty-s.y;
      angle=Math.atan2(iy,ix);wait=delay===null?Math.abs(wrap(angle-s.a))/TURN:delay;
      fly=Math.max(0,(Math.hypot(ix,iy)-NOSE)/SHOT_SPEED);return wait+fly-total;
    }
    let error=1;
    for(let i=0;i<9;i++){error=residual(t);if(Math.abs(error)<.00016)break;t+=error;}
    if(Math.abs(error)>=.00016){
      let lo=0,hi=AIM_TIME+Math.PI/TURN+.28;if(residual(hi)>0)return null;
      for(let i=0;i<16;i++){const mid=(lo+hi)*.5;if(residual(mid)>0)lo=mid;else hi=mid;}
      t=(lo+hi)*.5;residual(t);
    }
    if(fly>AIM_TIME)return null;
    return {angle,wait,fly,ix,iy};
  }
  function closestOnTrack(g,path,q,wait,onlyLeg=-1,cut=32){
    const offset=g.time-q.at+wait;
    let dsBest=cut*cut,best=null;
    for(let j=onlyLeg<0?0:onlyLeg;j<path.length&&(onlyLeg<0||j===onlyLeg);j++){
      const p=path[j];
      if(Math.min(p.x,p.ex)>q.maxX+cut||Math.max(p.x,p.ex)<q.minX-cut||Math.min(p.y,p.ey)>q.maxY+cut||Math.max(p.y,p.ey)<q.minY-cut)continue;
      const a=Math.max(0,Math.floor((offset+p.t0)/SAMPLE)),b=Math.min(SAMPLES-1,Math.floor((offset+p.t1)/SAMPLE));
      for(let i=a;i<=b;i++){
        const tr=q.segs[i],lo=Math.max(p.t0,i*SAMPLE-offset),hi=Math.min(p.t1,(i+1)*SAMPLE-offset);if(hi<=lo)continue;
        const bx=p.x+p.vx*(lo-p.t0),by=p.y+p.vy*(lo-p.t0);
        const rx=bx-tr.x-tr.vx*(lo+offset-i*SAMPLE),ry=by-tr.y-tr.vy*(lo+offset-i*SAMPLE);
        const vx=p.vx-tr.vx,vy=p.vy-tr.vy,dt=clamp(-(rx*vx+ry*vy)/(sq(vx,vy)||1),0,hi-lo);
        const ds=sq(rx+vx*dt,ry+vy*dt);
        if(ds<dsBest){dsBest=ds;best={time:lo+dt,bounces:j,miss:Math.sqrt(ds),ex:bx+p.vx*dt,ey:by+p.vy*dt};}
      }
    }
    return best;
  }
  function signature(path,n){let v='';for(let i=0;i<n;i++)v+=(i?'.':'')+path[i].surface;return v;}
  function permittedHorizon(s){
    if(s.trap)return AIM_TIME;
    const slots=Math.min(s.ammo||MAG_SIZE,MAX_IN_FLIGHT-s.active);
    return slots<=1?3.6:slots===2?4.25:AIM_TIME;
  }
  function opticalRay(g,s,angle,horizon){
    let memo=s.rays;
    if(!memo||memo.x!==s.x||memo.y!==s.y||memo.horizon!==horizon){
      memo=s.rays={x:s.x,y:s.y,horizon,paths:new Map()};
    }
    if(memo.paths.has(angle))return memo.paths.get(angle);
    if(memo.paths.size>=768)memo.paths.clear();
    const path=shotPath(g.maze,s,angle,horizon,BANKS);memo.paths.set(angle,path);return path;
  }
  function evaluateShot(g,s,angle,tracks,only=null,delay=null,leg=-1,horizon=AIM_TIME){
    const path=opticalRay(g,s,angle,horizon);if(!path)return null;
    const wait=delay===null?Math.abs(wrap(angle-s.a))/TURN:delay;
    let best=null;
    for(const q of tracks){
      if(only&&(q.kind!==only.kind||q.target!==only.target))continue;
      const hit=closestOnTrack(g,path,q,wait,leg);if(!hit)continue;
      const valid=hit.miss<=RAD-.35;
      const value=110-hit.miss*1.0-hit.time*6.5-wait*s.profile.turnPrice*2+
        hit.bounces*(s.profile.bank-.47)+(q.target===s.target?2:0)-(valid?0:35);
      if(!best||value>best.value)best={...hit,angle,turn:wait,arrival:wait+hit.time,valid,value,path,target:q.target,kind:q.kind,
        lane:q.lane,key:signature(path,hit.bounces),x:s.x,y:s.y,at:g.time,track:q};
    }
    return best;
  }
  function refineShot(g,s,v,step,delay=null){
    let best=v;const q=[v.track];
    for(let h=step;h>=ANGLE_TOL*.24;h*=.5){
      const a=best.angle;
      for(const sign of [-1,1]){
        const b=evaluateShot(g,s,wrap(a+sign*h),q,null,delay,v.bounces);
        if(b&&b.key===v.key&&b.miss<best.miss)best=b;
      }
    }
    return best;
  }
  // Enumerate the flat-face families intersecting each track's swept cells.
  // Their clipped boundary angles are retained when only the edge of the hull is visible.
  function solveOptics(g,s,tracks,delay=null,horizon=AIM_TIME){
    if(!s.atlas||s.atlas.x!==s.x||s.atlas.y!==s.y||s.atlas.horizon<horizon)s.atlas=imageAtlas(g.maze,s.x,s.y,null,null,horizon);
    const atlas=s.atlas,found=new Map(),nearMiss=new Map();
    function keep(v){
      if(!v)return;
      const key=v.target+'/'+v.kind+'/'+v.key,bag=v.valid?found:nearMiss,old=bag.get(key);
      if(!old||v.value>old.value)bag.set(key,v);
    }
    for(const q of tracks){
      const images=new Map(),seen=new Set();
      for(const c of q.cells)for(const v of atlas.bins[c]){
        const key=v.imageKey;
        let p=images.get(key);if(p===undefined){p=imageIntercept(g,s,q,v,delay);images.set(key,p);}
        if(!p||p.fly>horizon+.055)continue;
        const o=v.o,u=o.majorX?p.ix*o.dx:p.iy*o.dy,w=o.majorX?p.iy*o.dy:p.ix*o.dx;
        if(u<=0||w<v.lo*u-RAD*1.42||w>v.hi*u+RAD*1.42)continue;
        const slope=clamp(w/u,v.lo,v.hi);
        const a=Math.atan2(o.dy*(o.majorX?slope:1),o.dx*(o.majorX?1:slope));
        const keyA=Math.round((a+Math.PI)*1e7)*8+v.banks;
        if(seen.has(keyA))continue;seen.add(keyA);
        const ray=evaluateShot(g,s,a,[q],null,delay,v.banks,horizon);if(ray)ray.image=v;keep(ray);
        if(!ray?.valid&&v.hi-v.lo>1e-7){
          for(const f of [.23,.77]){
            const probe=clamp(slope+(f-.5)*Math.min(v.hi-v.lo,2*RAD/u),v.lo,v.hi);
            const edge=evaluateShot(g,s,Math.atan2(o.dy*(o.majorX?probe:1),o.dx*(o.majorX?1:probe)),[q],null,delay,v.banks,horizon);
            if(edge)edge.image=v;keep(edge);
          }
        }
      }
    }
    // Curved end caps also have valid non-planar reflection paths. Interleave
    // their DDA probes with the exact planar families and refine them using the actual CCD.
    for(let k=0;k<12;k++){s.scan=(s.scan+787)%BEARINGS;keep(evaluateShot(g,s,s.scan*TAU/BEARINGS,tracks,null,delay,-1,horizon));}
    for(const v of [...nearMiss.values()].sort((a,b)=>b.value-a.value).slice(0,3))keep(refineShot(g,s,v,.012,delay));
    const list=[...found.values()].filter(v=>!deniedBearing(s,v.angle,s,g.time));
    return list.sort((a,b)=>b.value-a.value);
  }


  const bitCount=n=>{let c=0;for(;n;n&=n-1)c++;return c;};
  function fanFor(g,t){
    if(t.fanTick===g.tick)return t.fan;
    const paths=FAN_NAMES.map(name=>forecast(g,t,name)),blocked=paths.map(()=>Infinity);
    const threats=g.cache.nearby(t,FUTURE);
    for(const p of threats){
      const lo=Math.max(p.t0,p.owner===t.id?p.immune:0);if(lo>=p.t1)continue;
      const x=p.x+p.vx*(lo-p.t0),y=p.y+p.vy*(lo-p.t0);
      const seg={x,y,t0:lo,t1:p.t1,vx:p.vx,vy:p.vy,ex:x+p.vx*(p.t1-lo),ey:y+p.vy*(p.t1-lo)};
      for(let i=0;i<paths.length;i++){
        const h=closestOnTrack(g,[seg],paths[i],0,0,RAD-.2);
        if(h)blocked[i]=Math.min(blocked[i],h.time);
      }
    }
    t.fanTick=g.tick;t.fan={paths,blocked};return t.fan;
  }
  // A later, closer pass cannot be credited if the same hull is intersected on an earlier leg.
  function firstContact(g,v){
    const q=v.track,offset=g.time-q.at+v.turn;
    for(let k=0;k<=v.bounces;k++){
      const p=v.path[k];
      if(Math.min(p.x,p.ex)>q.maxX+RAD||Math.max(p.x,p.ex)<q.minX-RAD||
         Math.min(p.y,p.ey)>q.maxY+RAD||Math.max(p.y,p.ey)<q.minY-RAD)continue;
      const a=Math.max(0,Math.floor((offset+p.t0)/SAMPLE)),b=Math.min(SAMPLES-1,Math.floor((offset+p.t1)/SAMPLE));
      for(let i=a;i<=b;i++){
        const tr=q.segs[i],lo=Math.max(p.t0,i*SAMPLE-offset),hi=Math.min(p.t1,(i+1)*SAMPLE-offset);if(hi<lo)continue;
        const rx=p.x+p.vx*(lo-p.t0)-tr.x-tr.vx*(lo+offset-i*SAMPLE);
        const ry=p.y+p.vy*(lo-p.t0)-tr.y-tr.vy*(lo+offset-i*SAMPLE);
        const dt=enterTime(rx,ry,p.vx-tr.vx,p.vy-tr.vy,RAD,hi-lo);
        if(dt<Infinity){
          if(k<v.bounces){
            const h=closestOnTrack(g,v.path,q,v.turn,k,RAD+.01);
            if(h){Object.assign(v,h);v.key=signature(v.path,k);v.arrival=v.turn+h.time;}
          }
          return lo+dt;
        }
      }
    }
    return v.time;
  }
  function assessShot(g,s,v){
    v.contact=firstContact(g,v);v.impact=v.turn+v.contact;
    const fan=fanFor(g,g.tanks[v.target]),until=v.time+.12,legs=[];
    for(const p of v.path){
      if(p.t0>=until)break;
      const hi=Math.min(until,p.t1);
      legs.push(hi===p.t1?p:{...p,t1:hi,ex:p.x+p.vx*(hi-p.t0),ey:p.y+p.vy*(hi-p.t0)});
    }
    let viable=0,covered=0;
    for(let i=0;i<fan.paths.length;i++){
      if(fan.blocked[i]<v.arrival-.055)continue;
      viable|=1<<i;
      if(closestOnTrack(g,legs,fan.paths[i],v.turn,-1,RAD-.25))covered|=1<<i;
    }
    v.viable=viable;v.covered=covered;v.coverage=viable?bitCount(covered)/bitCount(viable):0;
    v.forced=viable!==0&&covered===viable;
    v.confidence=clamp(.22+.62*v.coverage+.14*(1-v.miss/RAD)+.08*Math.max(0,1-v.time),0,1);
    return v;
  }
  function reloadInCover(g,s,at){
    if(s.threatened||s.pass)return false;
    if(s.peek?.exposed&&s.peek.mode==='peek')return true; // Retreat is checked again against the outgoing shell.
    for(const t of g.tanks){
      if(t===s||!t.alive||t.cool>at+RELOAD_TIME-.25)continue;
      if(sq(t.x-s.x,t.y-s.y)<(CELL*3.4)**2&&g.maze.clear(s.x,s.y,t.x,t.y,BALL))return false;
    }
    return true;
  }
  function directOpening(g,s,v){
    if(v.bounces||v.kind!=='hit'||v.time>.88||v.miss>RAD-.9)return false;
    const t=g.tanks[v.target],yaw=Math.abs(wrap(Math.atan2(s.y-t.y,s.x-t.x)-t.a));
    return v.forced||v.coverage>=.48||(v.time<.68&&(yaw<.40||t.reloadUntil>g.time+v.time));
  }

  // Expiry is observable and deterministic. A hit may free a slot earlier.
  function earliestExpiry(g,s){
    let first=LIFE;
    for(const b of g.bullets)if(b.owner===s.id&&!b.spent)first=Math.min(first,LIFE-b.age);
    return Math.max(0,first);
  }
  function capacityWait(g,s){
    return Math.max(0,s.cool-g.time,s.active>=MAX_IN_FLIGHT?earliestExpiry(g,s):0);
  }
  function encounterWindow(g,s){
    const b=s.gpt;
    if(b.epoch===g.tick&&b.shellCount===g.bullets.length)return b.window;
    const m=g.maze,c=cellAt(s.x,s.y);let soon=Infinity,any=Infinity;
    for(const t of g.tanks){
      if(t===s||!t.alive)continue;
      const d=Math.hypot(t.x-s.x,t.y-s.y),steps=m.distance[c][cellAt(t.x,t.y)];
      const line=m.clear(s.x,s.y,t.x,t.y,BALL);
      const path=line?d:Math.max(d,(Math.max(0,steps-2))*CELL);
      const encounter=Math.max(0,(path-92)/(1.65*SPEED))+(line?0:.25);
      any=Math.min(any,encounter);
      // Never count an occupied enemy slot as a guaranteed long immunity:
      // an unexpected collision can remove one of its existing shells.
      soon=Math.min(soon,Math.max(encounter,Math.min(1.05,capacityWait(g,t))));
    }
    b.epoch=g.tick;b.shellCount=g.bullets.length;
    return b.window={soon,any,release:earliestExpiry(g,s)};
  }
  // Compare the earliest shot from each reachable pose. A disappearing shell
  // can reopen an enemy slot sooner than its natural expiry, so cap that estimate.
  function firingRace(ctx,pose,time){
    const {g,s}=ctx;
    let danger=0,opportunity=0;
    for(const rival of ctx.rivals){
      const target=rival.t;
      const k=Math.min(ROLL_STEPS-1,Math.floor(time/ROLL_DT)),mix=clamp(time/ROLL_DT-k,0,1);
      const p=rival.path[k],q=rival.path[k+1];
      const x=p.x+(q.x-p.x)*mix,y=p.y+(q.y-p.y)*mix;
      const dx=x-pose.x,dy=y-pose.y,d=Math.hypot(dx,dy);
      if(d>180||!g.maze.clear(pose.x,pose.y,x,y,BALL))continue;
      const bearing=Math.atan2(dy,dx),width=Math.asin(Math.min(.95,(RAD-1)/Math.max(1,d)));
      const us=Math.max(0,ctx.ready-time,(Math.abs(wrap(bearing-pose.a))-width)/TURN);
      const theirTurn=(Math.abs(wrap(bearing+Math.PI-target.a))-width)/TURN;
      const them=Math.max(0,rival.ready-time,theirTurn-time);
      const flight=Math.max(0,d-NOSE-RAD)/SHOT_SPEED;
      // Projected lateral room for a tank still facing along the firing lane.
      const lateral=Math.abs(Math.sin(pose.a-bearing));
      const available=them+flight;
      const reach=SPEED*available*(lateral+.5*TURN*available);
      const trapped=clamp(1-reach/(RAD+3),0,1);
      const urgency=clamp((165-d)/90,0,1)*clamp(1-them/.46,0,1);
      const late=clamp((us-them+.035)/.25,0,1);
      danger+=urgency*(late*(61+trapped*55)+trapped*14);
      if(us<.2&&target.id===s.target){
        const lead=clamp((them-us+.04)/.24,0,1);
        opportunity=Math.max(opportunity,lead*clamp((135-d)/75,0,1)*24);
      }
    }
    return opportunity-danger;
  }
  function keepCounter(g,s,v,at,follow){
    if(follow||v.twin||s.active<2&&roundsAt(s,at)>1)return false;
    const slots=MAX_IN_FLIGHT-s.active,last=slots===1||roundsAt(s,at)===1;
    const time=v.contact??v.time;
    if(time<.31||v.forced&&time<.58||!v.bounces&&time<.44&&v.coverage>=.6)return false;
    const w=encounterWindow(g,s);
    if(last){
      const gap=Math.max(slots===1?w.release:0,roundsAt(s,at)===1?RELOAD_TIME:0);
      if(gap>w.soon+.10&&gap>.40)return true;
    }
    if(slots<=2&&w.release>.7&&w.any<1.32&&time>.65&&v.coverage<.70)return true;
    return false;
  }

  function worthSlot(g,s,v,at,follow){
    if(follow||s.active<2&&roundsAt(s,at)>1)return true;
    const flight=v.contact??v.time,cover=v.coverage||0;
    if(flight<=.48&&(v.forced||cover>=.39)||v.twin&&v.pairCoverage===1&&flight<.85)return true;
    if(flight<=.83&&v.forced)return true;
    const w=encounterWindow(g,s),lastSlot=s.active>=MAX_IN_FLIGHT-1,lastRound=roundsAt(s,at)===1;
    const busy=Math.max(lastSlot?w.release:0,lastRound?RELOAD_TIME:0);
    if(busy>Math.max(.16,w.soon-.10)){
      if(flight<=.72&&cover>=.60)return true;
      if(flight<=1.02&&v.reply?.share>=.67)return true;
      return false;
    }
    if(s.active>=3&&w.any<1.6&&w.release>.80&&flight>1.18&&!(v.forced&&flight<1.45))return false;
    return true;
  }

  // Fall back to a short-range shot budget as existing shells occupy slots.
  // Flight is time to first contact, not the segment's closest approach.
  // Reachability samples are in world space. The first and second controls
  // may differ, and either can brake, reverse or rotate at full speed.
  const GRID_H=.05, GRID_N=16;
  function escapeCloud(g,s,t){
    const prev=t.cloud;
    if(prev&&g.tick-prev.tick<4&&prev.serial===g.nextId&&prev.drive===t.lastDrive&&prev.count===g.bullets.length)return prev;
    const hazards=g.cache.nearby(t,GRID_N*GRID_H),paths=[];
    function step(q,input,i){
      const x=q.x,y=q.y,lo=(i-1)*GRID_H,hi=i*GRID_H;
      driveInput(g.maze,q,input,GRID_H,g.tanks);
      const vx=(q.x-x)/GRID_H,vy=(q.y-y)/GRID_H;
      for(const p of hazards)if(p.t1>lo&&p.t0<hi&&intervalDistance(p,t.id,x,y,vx,vy,lo,hi)<RAD*RAD)return false;
      return true;
    }
    for(const a of DRIVES){
      const q={x:t.x,y:t.y,a:t.a,id:t.id},coords=[q.x,q.y];
      for(let i=1;i<=3;i++){
        if(!step(q,a,i))break;
        coords.push(q.x,q.y);
      }
      if(coords.length!==8)continue;
      for(const b of DRIVES){
        const r={...q},row=coords.slice();
        for(let i=4;i<=GRID_N;i++){
          if(!step(r,b,i))break;
          row.push(r.x,r.y);
        }
        paths.push(row);
      }
    }
    s.study.clouds++;
    return t.cloud={tick:g.tick,drive:t.lastDrive,serial:g.nextId,count:g.bullets.length,paths};
  }
  // Intersect the expanding shell front with each piecewise moving target.
  // A branch hit by a live round before that instant is already gone.
  function firingCells(g,s,t,from,delay){
    const tree=escapeCloud(g,s,t),base=delay+(g.tick-tree.tick)*STEP;
    const d=Math.hypot(t.x-from.x,t.y-from.y);
    const origin=Math.atan2(t.y-from.y,t.x-from.x);
    let lo=-Infinity,hi=Infinity;
    const cells=new Map();
    for(const row of tree.paths){
      let j=2*(1+Math.floor(base/GRID_H)),x=0,y=0,r=0,found=false;
      // The range difference is strictly decreasing because shot speed exceeds tank speed.
      for(;j<row.length;j+=2){
        const b=j*.5*GRID_H-base,rb=NOSE+SHOT_SPEED*b;
        if(sq(row[j]-from.x,row[j+1]-from.y)>rb*rb)continue;
        const u=row[j-2]-from.x,v=row[j-1]-from.y;
        let lower=Math.max(0,1-b/GRID_H),upper=1;
        const dx=row[j]-row[j-2],dy=row[j+1]-row[j-1];
        for(let k=0;k<7;k++){
          const mid=(lower+upper)*.5,rr=rb+SHOT_SPEED*GRID_H*(mid-1);
          if(sq(u+mid*dx,v+mid*dy)>rr*rr)lower=mid;else upper=mid;
        }
        x=u+upper*dx;y=v+upper*dy;r=Math.hypot(x,y);found=true;break;
      }
      if(!found){
        if(j>GRID_N*2&&row.length===2*(GRID_N+1))return null;
        continue;
      }
      const key=Math.round(x/4)+Math.round(y/4)*512;
      const bearing=wrap(Math.atan2(y,x)-origin);
      const w=Math.asin(Math.min(.96,(RAD-.7)/Math.max(1,r)));
      lo=Math.max(lo,bearing-w);hi=Math.min(hi,bearing+w);
      const old=cells.get(key);
      if(old){old.l=Math.max(old.l,bearing-w);old.h=Math.min(old.h,bearing+w);continue;}
      cells.set(key,{l:bearing-w,h:bearing+w});
    }
    return cells.size?{origin,lo,hi,cells:[...cells.values()],d}:null;
  }
  function cellCoverage(env,angle){
    const yaw=wrap(angle-env.origin);
    if(yaw>=env.lo&&yaw<=env.hi)return 1;
    let hits=0;
    for(const c of env.cells)if(yaw>=c.l&&yaw<=c.h)hits++;
    return hits/env.cells.length;
  }
  function interceptBearing(g,s,t,env,from){
    const center=wrap(env.origin+(env.lo+env.hi)*.5),options=[center,env.origin,from.a];
    const span=clamp(RAD/env.d,.065,.30);
    for(const k of [-.24,.24,-.49,.49,-.75,.75,-1,1])options.push(wrap(center+span*k));
    let high=-Infinity,winner=null;
    for(const a of options){
      const turn=Math.abs(wrap(a-from.a)),share=cellCoverage(env,a);
      if(share<.52||turn>.89)continue;
      const quality=share*110-33*turn-8*Math.abs(wrap(a-center));
      if(quality<=high)continue;
      const path=shotPath(g.maze,from,a,3);
      if(!path||path[0].t1*SHOT_SPEED+NOSE<env.d-10||returnsToHull(from,path))continue;
      high=quality;winner={angle:a,share};
    }
    return winner;
  }
  function occupy(g,s,cmd){
    if(s.trap||s.pass||s.peek?.mode==='return'||s.threatened||g.time<SAFE_START-.18||capacityWait(g,s)>.14)return cmd;
    const t=g.tanks[s.target];if(!t?.alive)return cmd;
    const dx=t.x-s.x,dy=t.y-s.y,d=Math.hypot(dx,dy),yaw=Math.abs(wrap(Math.atan2(dy,dx)-s.a));
    if(d>121||yaw>.75||!g.maze.clear(s.x,s.y,t.x,t.y,BALL))return cmd;
    let choice=s.intercept;
    if(!choice||choice.id!==t.id||choice.serial!==g.nextId||choice.tick+3<=g.tick){
      const delay=Math.max(0,s.cool-g.time,SAFE_START-g.time,(yaw-.08)/TURN);
      const env=firingCells(g,s,t,s,delay),best=env&&interceptBearing(g,s,t,env,s);
      choice=s.intercept={id:t.id,tick:g.tick,serial:g.nextId,best};
    }
    const p=choice.best;
    if(!p||p.share<.69)return cmd;
    const error=wrap(p.angle-s.a);
    s.study.locks++;
    const directed=steerTo(cmd.f,error,STEP,.0005);
    if(directed.r!==cmd.r)s.study.redirect++;
    return directed;
  }
  function coverageAt(g,s,v,at){
    if(v.bounces||v.time>.50||v.turn>.24)return -1;
    const t=g.tanks[v.target],pos={x:v.x,y:v.y};
    let last=t.cone;
    if(!last||last.tick!==g.tick||Math.abs(last.wait-v.turn)>.013||sq(pos.x-last.x,pos.y-last.y)>1){
      const env=firingCells(g,s,t,pos,v.turn);
      last=t.cone={tick:g.tick,wait:v.turn,x:pos.x,y:pos.y,env};
    }
    return last.env?cellCoverage(last.env,v.angle):-1;
  }
  function reserveWindow(g,s,v,at,follow){
    const left=availableShots(s,at),flight=v.contact??v.time;
    if(left<1)return false;
    const coverage=coverageAt(g,s,v,at);
    if(coverage>=.975&&flight<.38)return true;
    if(coverage>=0&&coverage<(left===1?.92:left===2?.78:.54)&&flight>.105){s.study.displaced++;return false;}
    if(flight<.12||v.forced&&flight<.265)return true;
    const cover=v.coverage||0;
    if(left===1)return flight<.165&&cover>=.92;
    if(left===2)return flight<.21&&cover>=.80;
    if(left===3)return flight<.30&&cover>=.67;
    if(flight<.43&&cover>=.52||v.forced&&flight<.65)return true;
    // Permit a costly long shot when it closes escape routes in addition to
    // the recorded target's motion. Leave at least two responses in reserve.
    if(!v.bounces&&!v.twin&&!follow)return false;
    if(v.forced&&flight<1.4&&bitCount(v.viable)>=3)return true;
    return flight<.95&&(follow||v.pairCoverage===1||v.reply?.share>.82&&cover>.74);
  }
  function allowRound(g,s,v,at,follow=false){
    if(s.gpt&&!reserveWindow(g,s,v,at,follow))return false;
    const usable=availableShots(s,at);
    if(usable<1)return false;
    if(s.gpt&&keepCounter(g,s,v,at,follow))return false;
    if(s.gpt&&!worthSlot(g,s,v,at,follow))return false;
    if(follow||v.forced&&v.time<1.65||directOpening(g,s,v))return true;
    const t=g.tanks[v.target],reserve=s.profile.reserve;
    const finish=v.time<.52&&v.confidence>=reserve-.18;
    const opening=t.reloadUntil>at+.28||t.active>=MAX_IN_FLIGHT;
    const inBurst=s.burst?.target===v.target&&at<=s.burst.until;
    if(roundsAt(s,at)===1){
      return finish||(opening&&v.time<1.55&&v.confidence>=reserve-.25)||
        (inBurst&&v.time<1.1&&v.coverage>=reserve-.12)||
        (v.time<=3.6&&v.confidence>=reserve-.30&&reloadInCover(g,s,at));
    }
    if(usable<=2)return finish||(v.time<2.55&&v.confidence>=reserve-((inBurst||opening) ? .34 : .24));
    return true;
  }
  function burstLength(g,s,v,at){
    const available=availableShots(s,at),t=g.tanks[v.target];
    if(available<2||s.pass||!t.alive||v.confidence<.40)return 1;
    const opening=t.reloadUntil>at+.36||t.active>=MAX_IN_FLIGHT;
    const pinned=t.threatened||g.maze.links[cellAt(t.x,t.y)].length===1;
    if(s.threatened&&!opening&&!v.forced)return 1;
    if((opening&&v.time<1.65)||(v.time<.70&&v.coverage>=s.profile.reserve-.10))return available;
    if(v.time<1.25&&(pinned||v.coverage>=s.profile.reserve-.26))return Math.min(3,available);
    return v.time<2.35&&(opening||pinned||v.confidence>=s.profile.flick+.06)?2:1;
  }
  function distinctBanks(a,b){
    if(!b.bounces)return false;
    if(!a.bounces||a.path[0].surface!==b.path[0].surface)return true;
    const faces=new Set(a.path.slice(0,a.bounces).map(p=>p.surface));
    return b.path.slice(0,b.bounces).some(p=>!faces.has(p.surface));
  }
  function syncedPair(g,s,list,single){
    if(availableShots(s,g.time+.26)<2||single?.forced||s.trap||s.burst)return null;
    const sides=['left','right'].map(k=>list.filter(v=>v.target===s.target&&v.kind.startsWith(k)).slice(0,22));
    let best=null,high=-Infinity;
    for(let side=0;side<2;side++)for(const a of sides[side])for(const seed of sides[1-side]){
      if(!distinctBanks(a,seed)||Math.abs(wrap(seed.angle-a.angle))>TURN*.25+.025)continue;
      const gap=clamp(a.time-seed.time,clamp(Math.abs(wrap(seed.angle-a.angle))/TURN+.006,.185,.248),.248);
      if(Math.abs(a.time-gap-seed.time)>s.profile.sync+.13)continue;
      const delay=a.turn+gap,q=seed.track;
      const ideal=seed.image?imageIntercept(g,s,q,seed.image,delay):null;
      const b=evaluateShot(g,s,ideal?ideal.angle:seed.angle,[q],null,delay,seed.bounces);
      if(!b?.valid||!distinctBanks(a,b)||Math.abs(wrap(b.angle-a.angle))>TURN*gap+.002)continue;
      const skew=Math.abs(a.arrival-b.arrival);
      if(skew>s.profile.sync+.04||sq(a.ex-b.ex,a.ey-b.ey)<(RAD*.52)**2)continue;
      if(a.viable===undefined)assessShot(g,s,a);
      assessShot(g,s,b);
      if(!distinctBanks(a,b)||Math.abs(a.impact-b.impact)>s.profile.sync)continue;
      const live=a.viable&b.viable,cover=(a.covered|b.covered)&live;
      if(!live||!(a.covered&~b.covered&live)||!(b.covered&~a.covered&live))continue;
      const fraction=bitCount(cover)/bitCount(live);
      if(cover!==live||!(cover&2)||!(cover&4)||Math.min(a.confidence,b.confidence)<s.profile.pincer*.70)continue;
      const score=fraction*52+(cover===live?15:0)-skew*32-a.turn*6-a.time*3+a.value*.12;
      if(score>high){high=score;best={...a,twin:{...b,image:seed.image},gap,pairCoverage:fraction};}
    }
    return best;
  }
  function deniedBearing(s,angle,pose,time){
    return s.banned.some(b=>b.until>time&&Math.abs(wrap(b.a-angle))<b.width&&sq(b.x-pose.x,b.y-pose.y)<64);
  }
  // In an axis-aligned corridor the centre shot can reflect straight back. Both edges
  // of the moving target are distinct solutions. Check the actual CCD ray for each.
  function directAlternatives(g,s,q,list,horizon){
    const t=g.tanks[q.target];
    if(sq(t.x-s.x,t.y-s.y)>(CELL*3.4)**2||!g.maze.clear(s.x,s.y,t.x,t.y,BALL))return;
    const same=list.find(v=>v.kind==='hit'&&v.target===t.id&&!v.bounces);
    if(same&&!returnsToHull(s,same.path))return;
    const lead=imageIntercept(g,s,q,{sx:1,sy:1,tx:0,ty:0});
    if(!lead||lead.fly>1.4)return;
    const width=Math.asin(Math.min(.8,(RAD-.9)/Math.max(NOSE,Math.hypot(lead.ix,lead.iy))));
    let best=null;
    for(const part of [.38,-.38,.67,-.67,.90,-.90]){
      const angle=wrap(lead.angle+width*part);
      if(deniedBearing(s,angle,s,g.time))continue;
      const v=evaluateShot(g,s,angle,[q],null,null,0,horizon);
      if(!v?.valid||returnsToHull(s,v.path))continue;
      if(!best||v.value>best.value)best=v;
    }
    if(best){best.edge=true;list.push(best);}
  }
  // Intersect the target's reachable angular intervals. Their interiors can cover
  // several possible maneuvers even when an exact shot at any one centre cannot.
  function directCoverage(g,s,t,list,horizon){
    const dx=t.x-s.x,dy=t.y-s.y;
    if(sq(dx,dy)>220**2||!g.maze.clear(s.x,s.y,t.x,t.y,BALL))return;
    const base=Math.atan2(dy,dx),fan=fanFor(g,t),bands=[],ends=[],tracks=[];
    for(let i=0;i<fan.paths.length;i++){
      const q=fan.paths[i],p=imageIntercept(g,s,q,{sx:1,sy:1,tx:0,ty:0});
      if(!p||p.fly>1.2||fan.blocked[i]<p.wait+p.fly-.055)continue;
      const centre=wrap(p.angle-base),width=Math.asin(Math.min(.8,(RAD-1.1)/Math.hypot(p.ix,p.iy)));
      const lo=centre-width,hi=centre+width,weight=q.kind==='hit'?1.8:1;
      bands.push({lo,hi,weight});ends.push(lo,hi);tracks.push(q);
    }
    if(bands.length<2)return;
    ends.sort((a,b)=>a-b);const candidates=[];
    for(let i=1;i<ends.length;i++){
      const room=ends[i]-ends[i-1];if(room<.001)continue;
      const centre=(ends[i]+ends[i-1])*.5;
      let score=0;for(const b of bands)if(b.lo<centre&&centre<b.hi)score+=b.weight;
      if(score>=2)candidates.push({angle:wrap(base+centre),score:score+Math.min(.35,room*4)});
    }
    candidates.sort((a,b)=>b.score-a.score);
    const tried=[];
    for(const c of candidates){
      if(tried.some(a=>Math.abs(wrap(a-c.angle))<.01)||deniedBearing(s,c.angle,s,g.time))continue;
      tried.push(c.angle);
      const v=evaluateShot(g,s,c.angle,tracks,null,null,0,horizon);
      if(v?.valid&&!returnsToHull(s,v.path)){v.envelope=true;list.push(v);}
      if(tried.length===3)break;
    }
  }
// GPT evaluates the defender's controls against the same walls, hulls and timed shell segments.
  const REPLY_DT=.06, REPLY_STEPS=18, REPLY_HORIZON=REPLY_DT*REPLY_STEPS;
  function gptState(){
    return {exchange:null,holdTarget:-1,holdUntil:0,nextHold:0,flankUntil:0,trees:new Map(),treeTick:-1};
  }
  function defenderReplies(g,s,t){
    const brain=s.gpt;
    if(brain.treeTick!==g.tick){brain.treeTick=g.tick;brain.trees.clear();}
    if(brain.trees.has(t.id))return brain.trees.get(t.id);
    const hazards=g.cache.nearby(t,REPLY_HORIZON),branches=[];
    const root={id:t.id,x:t.x,y:t.y,a:t.a};
    function extend(state,parts,input,begin,end,blocked){
      for(let i=begin;i<end;i++){
        const x=state.x,y=state.y,lo=i*REPLY_DT,hi=(i+1)*REPLY_DT;
        driveInput(g.maze,state,input,REPLY_DT,g.tanks);
        const vx=(state.x-x)/REPLY_DT,vy=(state.y-y)/REPLY_DT;
        parts.push({x,y,vx,vy,lo,hi});
        if(blocked===Infinity)for(const p of hazards){
          if(intervalDistance(p,t.id,x,y,vx,vy,lo,hi)<RAD*RAD){blocked=lo;break;}
        }
      }
      return blocked;
    }
    const coast=[],observed={f:t.lastDrive,r:clamp(t.appliedYaw/TURN,-1,1)};
    const firstHit=extend(root,coast,observed,0,1,Infinity);
    for(const first of DRIVES){
      const st={...root},prefix=coast.slice(),hit=extend(st,prefix,first,1,6,firstHit);
      for(const second of DRIVES){
        const end={...st},parts=prefix.slice(),blocked=extend(end,parts,second,6,REPLY_STEPS,hit);
        branches.push({parts,blocked});
      }
    }
    brain.trees.set(t.id,branches);return branches;
  }
  function replyScore(g,s,v){
    if(v.turn+v.time>REPLY_HORIZON-.04)return null;
    const branches=defenderReplies(g,s,g.tanks[v.target]),end=Math.min(REPLY_HORIZON,v.arrival+.15);
    const legs=[];
    for(const p of v.path){
      if(p.t0+v.turn>=end)break;
      legs.push({...p,t0:p.t0+v.turn,t1:Math.min(end,p.t1+v.turn)});
    }
    let live=0,kills=0,bestClear=0;
    for(const b of branches){
      if(b.blocked<end)continue;
      live++;
      let closest=Infinity;
      for(const p of legs){
        const start=Math.max(0,Math.floor(p.t0/REPLY_DT)),stop=Math.min(REPLY_STEPS,Math.ceil(p.t1/REPLY_DT));
        for(let i=start;i<stop;i++){
          const q=b.parts[i],d=intervalDistance(p,-2,q.x,q.y,q.vx,q.vy,q.lo,q.hi);
          closest=Math.min(closest,d);
          if(closest<RAD*RAD)break;
        }
        if(closest<RAD*RAD)break;
      }
      if(closest<RAD*RAD)kills++;
      bestClear=Math.max(bestClear,Math.min(3*RAD,Math.sqrt(closest)));
    }
    return {live,kills,share:live?kills/live:0,margin:clamp((bestClear-RAD)/(2*RAD),0,1)};
  }
  // The opener records a snapshot. Only observations from completed physics ticks can choose its response.
  function observeExchange(g,s){
    const b=s.gpt,e=b.exchange;if(!e)return;
    const t=g.tanks[e.target],age=g.time-e.at;
    if(!t.alive||!s.ammo||age>.50||e.shell.spent||e.shell.age>=LIFE){b.exchange=null;s.nextAim=Math.min(s.nextAim,g.tick);return;}
    if(age<.10)return;
    const ux=Math.cos(t.a),uy=Math.sin(t.a),speed=t.vx*ux+t.vy*uy;
    const travel=Math.hypot(t.x-e.x,t.y-e.y);
    const yaw=wrap(t.a-e.a);
    let kind='hit';
    if(t.lastDrive===0&&Math.abs(speed)<SPEED*.35)kind='brake';
    else if(t.lastDrive<0&&speed<-REVERSE*.20)kind='back';
    else if(t.lastDrive>0&&Math.abs(yaw)<.22&&speed>SPEED*.36&&travel>2)kind='run';
    const nominal=trackPoint(e.expected,g.time-e.expected.at);
    e.changed=t.lastDrive!==e.drive||Math.abs(yaw)> .22||sq(t.x-nominal.x,t.y-nominal.y)>16;
    const changed=kind!==e.kind||!e.ready;
    if(changed){e.kind=kind;e.ready=true;e.track=null;s.nextAim=Math.min(s.nextAim,g.tick);}
    // Refresh the observed branch after actual displacement or yaw, including wall sliding on the new course.
    if(!e.track||g.tick-e.trackTick>=7){e.track=makeTrack(g,t,kind);e.trackTick=g.tick;}
  }
  function exchangeTrack(s,id,kind){const e=s.gpt?.exchange;return e?.ready&&e.target===id&&e.kind===kind?e.track:null;}
  function rankReplies(g,s,list){
    const b=s.gpt,e=b.exchange,probed=[],seen=new Set();
    const sorted=list.slice().sort((a,c)=>c.utility-a.utility);
    if(e?.ready)sorted.sort((a,c)=>Number(c.target===e.target&&c.kind===e.kind)-Number(a.target===e.target&&a.kind===e.kind));
    for(const v of sorted){
      const key=v.target+'/'+v.key+'/'+Math.round(v.angle*180);
      if(seen.has(key)||v.arrival>REPLY_HORIZON-.04)continue;
      seen.add(key);
      const result=replyScore(g,s,v);if(!result)continue;
      v.reply=result;
      v.utility+=result.live?16*result.share+5*(1-result.margin)-2:-5;
      if(e?.ready&&v.target===e.target&&v.kind===e.kind&&result.kills&&e.changed)v.utility+=7;
      probed.push(v);if(probed.length>=5)break;
    }
    const best=probed.sort((a,c)=>c.utility-a.utility)[0];
    if(!best||e||s.threatened||s.pass||s.trap||g.time<b.nextHold||best.turn>.17||best.reply.share>.28||
       best.forced||best.time<.32||s.ammo<2)return;
    const lag=.12,delay=best.turn+lag;
    const lead=best.image?imageIntercept(g,s,best.track,best.image,delay):null;
    const later=evaluateShot(g,s,lead?.angle??best.angle,[best.track],null,delay,best.bounces,permittedHorizon(s));
    if(later?.valid&&Math.abs(wrap(later.angle-s.a))/TURN<=delay&&!returnsToHull(s,later.path)){
      const future=replyScore(g,s,later);
      if(future?.live&&future.share>best.reply.share+.18){
        b.holdTarget=best.target;b.holdUntil=g.time+lag;b.nextHold=g.time+.86;
        s.nextMpc=g.tick;return;
      }
    }
    if(best.reply.live&&best.reply.share<.12&&best.reply.margin>.7&&s.target===best.target&&
       g.maze.clear(s.x,s.y,g.tanks[best.target].x,g.tanks[best.target].y,BALL)){
      b.flankUntil=g.time+.38;b.nextHold=g.time+.82;s.nextMpc=g.tick;
    }
  }
  function hitBefore(g,path,track,delay,deadline){
    // Test chronological legs so a closer, late ricochet cannot mask an earlier crossing.
    for(const p of path){
      if(p.t0>=deadline)break;
      const hi=Math.min(p.t1,deadline),leg=hi===p.t1&&p.ex!==undefined?p:
        {...p,t1:hi,ex:p.x+p.vx*(hi-p.t0),ey:p.y+p.vy*(hi-p.t0)};
      const hit=closestOnTrack(g,[leg],track,delay,0,RAD-.5);
      if(hit)return hit;
    }
    return null;
  }
  function conditionalFollow(g,s,v){
    const b=s.gpt,e=b.exchange;
    if(b.holdTarget===v.target&&g.time<b.holdUntil&&!s.threatened&&!v.forced&&v.time>.30)return false;
    if(!e||e.target!==v.target||v.follow)return true;
    if(!e.ready||!e.track)return false;
    const incoming=g.cache.parts.filter(p=>p.id===e.shell.id);
    if(e.kind==='brake'&&hitBefore(g,incoming,e.track,0,.38)&&!(s.threatened&&v.time<.22))return false;
    if(v.time<.27||v.forced&&v.time<.52||s.threatened&&directOpening(g,s,v))return true;
    const predicted=hitBefore(g,v.path,e.track,v.turn,Math.min(2,v.time+.20));
    if(!predicted)return !e.changed||v.coverage>=.57||v.time<.45;
    if(incoming.length){
      // A shell already covering the observed motion is sufficient only if the new
      // shot also fails to remove a remaining escape. Judge both in the same time frame.
      const first=hitBefore(g,incoming,e.track,0,Math.min(.53,v.arrival+.06));
      if(first){
        const fan=fanFor(g,g.tanks[v.target]);
        const extra=fan.paths.some(q=>hitBefore(g,v.path,q,v.turn,v.time+.12)&&
          !hitBefore(g,incoming,q,0,v.arrival+.12));
        if(!extra)return false;
      }
    }
    return true;
  }
  function launchedExchange(g,s,shell,v,at){
    const b=s.gpt,t=g.tanks[v.target],e=b.exchange;
    if(e&&e.target===v.target){

      b.exchange=null;return;
    }
    b.exchange=null;
    if(!v.twin&&!v.follow&&roundsAt(s,at)>1&&s.active+1<MAX_IN_FLIGHT&&v.time>.22&&v.time<1.65){
      b.exchange={target:t.id,shell,at,expected:forecast(g,t),drive:t.lastDrive,changed:false,x:t.x,y:t.y,a:t.a,ready:false,kind:null,track:null,trackTick:-1};
    }
  }


  function acquireAim(g,s){
    s.salvos=s.salvos.filter(b=>!b.spent&&b.age<b.intent.time+.4);
    if(s.trap&&(!g.tanks[s.trap.target]?.alive||g.time>s.trap.latest+EPS))s.trap=null;
    if(s.trap){s.aim=s.trap.next;return;}
    const planAt=Math.max(g.time,s.cool);
    if(s.cool>g.time+.26||availableShots(s,planAt)<1){s.aim=null;s.locks=[];return;}
    if(s.aim?.twin&&availableShots(s,planAt)>=2&&g.tanks[s.aim.target]?.alive&&!s.pass&&
       g.time-s.aim.at<Math.min(.85,s.aim.turn+.20)&&sq(s.x-s.aim.x,s.y-s.aim.y)<36)return;
    const tracks=targetsFor(g,s),horizon=permittedHorizon(s),list=solveOptics(g,s,tracks,null,horizon);
    for(const q of tracks)if(q.kind==='hit')directAlternatives(g,s,q,list,horizon);
    if(g.tanks[s.target]?.alive)directCoverage(g,s,g.tanks[s.target],list,horizon);
    const singles=list.filter(v=>v.kind==='hit'&&!v.envelope&&!returnsToHull(s,v.path)).sort((a,b)=>b.value-a.value).slice(0,8);
    singles.push(...list.filter(v=>v.envelope));
    const pressureTarget=s.burst?.target??s.target;
    if(s.burst||g.tanks[pressureTarget]?.threatened||s.salvos.some(b=>b.intent.target===pressureTarget)){
      const flanks=list.filter(v=>v.target===pressureTarget&&v.kind!=='hit'&&!v.envelope&&!returnsToHull(s,v.path)).slice(0,6);
      for(const v of flanks){
        assessShot(g,s,v);
        if(s.burst||v.coverage>=.30&&v.time<2.4)singles.push(v);
      }
    }
    const exchange=s.gpt?.exchange;
    if(exchange?.ready){
      const relevant=list.filter(v=>v.target===exchange.target&&v.kind===exchange.kind&&!returnsToHull(s,v.path)).slice(0,4);
      for(const v of relevant)if(!singles.includes(v))singles.push(v);
    }
    for(const v of singles){
      if(v.viable===undefined)assessShot(g,s,v);
      v.utility=v.value+v.coverage*40+(v.forced?16:0)+(directOpening(g,s,v)?16:0);
      if(exchange?.ready&&v.target===exchange.target&&v.kind===exchange.kind&&exchange.changed)v.utility+=7;
      const remaining=bitCount(v.viable);
      if(remaining&&remaining<=4&&v.covered)v.utility+=3*(5-remaining);
      if(s.burst?.target===v.target){
        // Prefer a newly covered escape branch if it can be reached before the burst expires.
        if(g.time+v.turn<=s.burst.until)v.utility+=12+4*bitCount(v.covered&~s.burst.covered)+(v.key!==s.burst.key?4:0);
      }
    }
    if(s.gpt&&singles.length&&g.time>=SAFE_START-.25)rankReplies(g,s,singles);
    singles.sort((a,b)=>b.utility-a.utility);
    let single=singles.find(v=>allowRound(g,s,v,planAt))||null;
    const pair=exchange?.changed||single&&directOpening(g,s,single)&&single.time<.56?null:syncedPair(g,s,list,single);
    let best=pair||single;
    if(best){
      const fine=best.edge||best.envelope?best:refineShot(g,s,best,.0028);
      if(!returnsToHull(s,fine.path))best={...best,...fine,image:best.image,twin:best.twin,gap:best.gap,pairCoverage:best.pairCoverage};
      assessShot(g,s,best);
    }
    s.aim=best;s.locks=singles.slice(0,6);
  }
  function facePreview(g,s,offset){
    if(offset<=EPS)return s;
    const st=Object.create(s);st.x=s.x;st.y=s.y;st.a=s.a;
    let obstacles=g.tanks;
    if(s.id>0&&g.tanks.some(t=>t.alive&&t.id<s.id&&sq(t.x-s.x,t.y-s.y)<(2*HULL+2*SPEED*STEP+.01)**2)){
      obstacles=g.tanks.map(t=>({id:t.id,x:t.x,y:t.y,a:t.a,alive:t.alive,input:t.input}));
      for(const t of obstacles){if(t.id===s.id)break;if(t.alive)driveInput(g.maze,t,t.input,STEP,obstacles);}
    }
    driveInput(g.maze,st,s.input,offset,obstacles);return st;
  }
  function sweptLocks(g,s,omega,lo,hi,tracks){
    const mid=(lo+hi)*.5,pose=facePreview(g,s,mid),sector={a:s.a+omega*mid,half:Math.abs(omega)*(hi-lo)*.5+.0002};
    const options=[],seen=new Set(),horizon=permittedHorizon(s);
    imageAtlas(g.maze,pose.x,pose.y,sector,(cell,o,sx,sy,tx,ty,low,high,banks)=>{
      for(const q of tracks){
        if(!q.cells.includes(cell))continue;
        const v={sx,sy,tx,ty},p=imageIntercept(g,pose,q,v,mid);if(!p||p.fly>horizon+.055)continue;
        const u=o.majorX?p.ix*o.dx:p.iy*o.dy,w=o.majorX?p.iy*o.dy:p.ix*o.dx;
        if(u<=0||w<low*u-RAD*1.42||w>high*u+RAD*1.42)continue;
        const slope=clamp(w/u,low,high),a=Math.atan2(o.dy*(o.majorX?slope:1),o.dx*(o.majorX?1:slope));
        let tau=wrap(a-s.a)/omega;if(tau<lo-.0001||tau>hi+.0001)continue;
        if(Math.abs(a-p.angle)<.003){for(let i=0;i<2;i++){
          const moving=facePreview(g,s,clamp(tau,lo,hi)),lead=imageIntercept(g,moving,q,v,clamp(tau,lo,hi));
          if(!lead)break;tau=wrap(lead.angle-s.a)/omega;
        }}
        tau=clamp(tau,lo,hi);const key=q.target+'/'+Math.round(tau*1e6);
        if(!seen.has(key)){seen.add(key);options.push({t:tau,v:{target:q.target,kind:'hit'},eta:p.fly,banks});}
      }
    },horizon);
    return options.sort((a,b)=>a.eta-b.eta);
  }
  const CLOSE_RANGE=96;
  function closeTargets(g,s){
    // Broad phase includes transverse target motion and the angle swept in one step.
    return g.tanks.filter(t=>{
      if(t===s||!t.alive)return false;
      const dx=t.x-s.x,dy=t.y-s.y,range=Math.hypot(dx,dy);
      return range<=CLOSE_RANGE&&Math.abs(wrap(Math.atan2(dy,dx)-s.a))<.40+Math.asin(Math.min(.9,RAD/range));
    }).sort((a,b)=>sq(a.x-s.x,a.y-s.y)-sq(b.x-s.x,b.y-s.y));
  }
  function closeAim(g,s){
    if(g.time<SAFE_START-.14||availableShots(s,g.time+.13)<1||s.cool>g.time+.13)return null;
    for(const t of closeTargets(g,s)){
      const q=forecast(g,t),lead=imageIntercept(g,s,q,{sx:1,sy:1,tx:0,ty:0});
      if(!lead||!g.maze.clear(s.x,s.y,t.x,t.y,BALL))continue;
      const width=Math.asin(Math.min(.82,(RAD-1)/Math.max(NOSE,Math.hypot(lead.ix,lead.iy))));
      // The centre line can return to our own hull. Compare both shoulder hits
      // before committing the turret to a larger turn or an old bank-shot lock.
      let best=null,bestScore=-Infinity;
      for(const part of [null,0,.37,-.37,.62,-.62,.84,-.84]){
        const a=part===null?s.a:wrap(lead.angle+part*width),yaw=Math.abs(wrap(a-s.a));
        if(yaw>.44||deniedBearing(s,a,s,g.time))continue;
        const v=evaluateShot(g,s,a,[q],null,null,0,.60);
        if(!v?.valid||v.miss>RAD-1||v.time>.48)continue;
        const full=shotPath(g.maze,s,a,3);
        if(!full||returnsToHull(s,full))continue;
        const score=-yaw*150-v.miss*.44;
        if(score>bestScore){best=v;bestScore=score;}
      }
      if(best)return best;
    }
    return null;
  }
  function fireClose(g,s,at){
    if(at>STEP+EPS||availableShots(s,g.time+at)<1)return false;
    const targets=closeTargets(g,s);if(!targets.length)return false;
    const end=Math.min(STEP,s.input.turnFor??STEP),slots=[at];
    if(s.input.r&&end>at+EPS)slots.push((at+end)*.5,end);
    for(const offset of slots){
      const pose=facePreview(g,s,offset);
      for(const target of targets){
        const v=evaluateShot(g,pose,pose.a,[forecast(g,target)],null,offset,0,.57);
        if(!v?.valid||v.miss>RAD-1||v.time>.48)continue;
        assessShot(g,s,v);
        if(v.bounces||(!v.forced&&v.coverage<.48))continue;
        if(!reserveWindow(g,s,v,g.time+offset,false))continue;
        // When the preceding shot already intercepts this same close window,
        // wait for a different escape or a different target before spending a round.
        if(s.salvos.some(b=>!b.spent&&b.intent.target===target.id&&b.intent.time>b.age&&
          b.intent.time-b.age<v.impact&&hitBefore(g,g.cache.parts.filter(p=>p.id===b.id),v.track,0,Math.min(.26,v.impact))))continue;
        const path=shotPath(g.maze,pose,pose.a,LIFE);
        if(!path||!safeToFire(g,pose,path,offset))continue;
        if(s.peek?.exposed&&!retreatProof(g,pose,s.peek.cover,path,offset))continue;
        v.launchAngle=pose.a;v.launchOffset=offset;v.flick=!!s.input.f||!!s.input.r;
        if(!g.fire(s,path,v,offset))continue;
        if(pose!==s)s.escape=pose.escape;
        s.trap=null;s.aim=null;s.nextAim=g.tick+1;s.nextMpc=g.tick+1;
        return true;
      }
    }
    return false;
  }
  function sweptFire(g,s){
    if(availableShots(s,g.time+STEP)<1||!g.tanks.some(t=>t!==s&&t.alive))return;
    if(s.gpt&&fireClose(g,s,Math.max(0,s.cool-g.time,SAFE_START-g.time)))return;
    if(s.trap&&(g.time>s.trap.latest+EPS||!g.tanks[s.trap.target].alive)){s.trap=null;s.aim=null;s.nextAim=g.tick+1;}
    const chain=s.trap,earliest=Math.max(0,s.cool-g.time,SAFE_START-g.time,chain?chain.earliest-g.time:0);
    const latest=Math.min(STEP,chain?chain.latest-g.time:STEP);
    if(earliest>latest+EPS)return;
    const omega=s.input.r*TURN,turnEnd=Math.min(latest,s.input.turnFor??latest),options=[],locked=chain?[chain.next]:[s.aim,...s.locks];
    for(const v of locked){
      if(!v||!g.tanks[v.target]?.alive)continue;
      const bearing=lockBearing(v,s),diff=wrap(bearing-s.a),cross=omega?diff/omega:0;
      if(!omega&&Math.abs(diff)>.032)continue;
      if(cross>=earliest-EPS&&cross<=turnEnd+EPS)options.push({t:clamp(cross,earliest,latest),v});
      else if(Math.abs(wrap(bearing-s.a-omega*Math.min(earliest,turnEnd)))<.022)options.push({t:earliest,v});
    }
    // The present bore and swept endpoint are tested even when no previous lock exists.
    let nominal=null;
    if(!chain){
      options.push({t:earliest,v:null});
      if(omega&&turnEnd-earliest>1e-6){
        nominal=targetsFor(g,s,false);
        options.push(...sweptLocks(g,s,omega,earliest,turnEnd,nominal),{t:turnEnd,v:null});
      }
    }
    else if(!options.length&&Math.abs(wrap(chain.next.angle-s.a))<.065)options.push({t:earliest,v:chain.next});
    const tested=new Set();
    for(const item of options){
      const pose=facePreview(g,s,item.t),old=item.v;
      const token=Math.round(item.t*1e7)+'/'+(old?old.target+old.kind:'any');
      if(tested.has(token))continue;tested.add(token);
      if(deniedBearing(s,pose.a,pose,g.time))continue;
      const tracks=chain?[chain.next.track,forecast(g,g.tanks[chain.target]),forecast(g,g.tanks[chain.target],chain.next.kind)]:
        old?[exchangeTrack(s,old.target,old.kind)||forecast(g,g.tanks[old.target],old.kind)]:(nominal||(nominal=targetsFor(g,s,false)));
      let v=evaluateShot(g,pose,pose.a,tracks,null,item.t,chain?chain.next.bounces:old?.path?old.bounces:-1,permittedHorizon(s));
      if(!v?.valid)continue;
      assessShot(g,s,v);
      const at=g.time+item.t,burstFollow=s.burst?.target===v.target&&at<=s.burst.until;
      if(!allowRound(g,s,v,at,!!chain))continue;
      if(s.gpt&&!chain&&!conditionalFollow(g,s,v))continue;
      if(chain){
        if(v.key!==chain.next.key||v.key===chain.firstKey||Math.abs(g.time+v.impact-chain.impact)>s.profile.sync)continue;
      }else if(old?.twin){
        if(v.key!==old.key||availableShots(s,at)<2)continue;
        const seed=old.twin,q=forecast(g,g.tanks[v.target],seed.kind),delay=item.t+old.gap;
        const lead=seed.image?imageIntercept(g,pose,q,seed.image,delay):null;
        const twin=evaluateShot(g,pose,lead?lead.angle:seed.angle,[q],null,delay,seed.bounces);
        if(!twin?.valid||!distinctBanks(v,twin)||Math.abs(wrap(twin.angle-pose.a))>TURN*.248||
          Math.abs(v.arrival-twin.arrival)>s.profile.sync)continue;
        assessShot(g,s,twin);
        if(!distinctBanks(v,twin)||Math.abs(v.impact-twin.impact)>s.profile.sync)continue;
        const live=v.viable&twin.viable,cover=(v.covered|twin.covered)&live;
        if(!live||cover!==live||!(twin.covered&~v.covered&live)||!(v.covered&~twin.covered&live))continue;
        v.twin=twin;v.gap=old.gap;v.pairCoverage=1;
      }else{
        const threshold=(s.input.f||s.input.r?s.profile.flick:.37)-(burstFollow ? .10 : 0);
        if(!v.forced&&!directOpening(g,pose,v)&&(v.confidence<threshold||(s.aim?.twin&&!s.threatened&&g.time-s.aim.at<.36)))continue;
      }
      const path=shotPath(g.maze,pose,pose.a,LIFE);
      if(!path||!safeToFire(g,pose,path,item.t)){
        const width=v.bounces ? .025 : Math.min(.022,.22*RAD/(NOSE+SHOT_SPEED*v.time));
        s.banned.push({a:pose.a,x:pose.x,y:pose.y,width,until:g.time+.34});
        if(s.aim&&Math.abs(wrap(lockBearing(s.aim,pose)-pose.a))<width){
          s.nextAim=Math.min(s.nextAim,g.tick+1);s.nextMpc=Math.min(s.nextMpc,g.tick+1);
        }
        continue;
      }
      if(s.peek?.exposed&&!retreatProof(g,pose,s.peek.cover,path,item.t))continue;
      if(pose!==s)s.escape=pose.escape;
      const maneuver=s.policy.first?(g.time-s.policyAt<s.policy.split?s.policy.first:s.policy.after):s.policy;
      v.flick=!!s.input.f||!!(s.input.r&&maneuver.mode!=='aim'&&(s.threatened||s.preemptive||s.pass));
      v.follow=!!chain;v.launchAngle=pose.a;v.launchOffset=item.t;
      if(!v.follow&&!v.twin){
        v.burstFollow=!!burstFollow;
        v.burstTotal=burstFollow?s.burst.total:burstLength(g,s,v,at);
      }
      if(g.fire(s,path,v,item.t))return;
    }
  }

  const HORIZON=104*STEP, ROLL_STEPS=13, ROLL_DT=HORIZON/ROLL_STEPS;
  const NAV={mode:'nav'},AIM={mode:'aim',f:0},AIM_FORWARD={mode:'aim',f:1},AIM_REVERSE={mode:'aim',f:-1};
  const BODY_WIDTH=2*HULL, PASS_ENTER=BODY_WIDTH+13, PASS_CLEAR=BODY_WIDTH+36, BODY_BUFFER=BODY_WIDTH+19;
  // Nearby drivers can be moving toward the same gap. Forecast the last applied drive
  // command briefly, including wall sliding, then taper it as its direction becomes uncertain.
  function predictHull(g,t){
    if(t.hullTick===g.tick)return t.hullPath;
    const st={id:t.id,x:t.x,y:t.y,a:t.a},path=[{x:t.x,y:t.y}];
    for(let k=0;k<ROLL_STEPS;k++){
      const time=(k+.5)*ROLL_DT,weight=clamp((.78-time)/.38,0,1);
      drive(g.maze,st,t.lastDrive*weight,clamp(t.omega/TURN,-1,1)*weight,ROLL_DT);
      path.push({x:st.x,y:st.y});
    }
    t.hullPath=path;t.hullTick=g.tick;return path;
  }
  const passHit={};
  function passingPoint(g,s,nearest,traffic){
    const away=Math.atan2(s.y-nearest.y,s.x-nearest.x);
    // Opposite separation normals and the same handedness give a pair complementary lanes.
    const hand=(s.id+nearest.id)%2?1:-1;
    let best={x:s.x,y:s.y},high=-Infinity;
    for(const offset of [.78,0,-.78,1.45,-1.45,1.95,-1.95]){
      const a=away+hand*offset,dx=Math.cos(a),dy=Math.sin(a);
      g.maze.sweep(s.x,s.y,dx,dy,PASS_CLEAR,HULL,passHit);
      for(const other of traffic)sweepCircle(s.x,s.y,dx,dy,other.t.x,other.t.y,BODY_WIDTH,passHit);
      const travel=Math.max(0,passHit.d-SKIN),x=s.x+dx*travel,y=s.y+dy*travel;
      let room=PASS_CLEAR*1.5;
      for(const other of traffic)room=Math.min(room,Math.hypot(x-other.t.x,y-other.t.y));
      const turn=Math.abs(wrap(a-s.a)),score=.7*travel+room+9*Math.cos(offset-.78)-4*Math.min(turn,Math.PI-turn);
      if(score>high){high=score;best={x,y};}
    }
    return best;
  }
  function nearbyHulls(g,s){
    const traffic=[];let nearest=null,min=Infinity;
    for(const t of g.tanks){
      if(t===s||!t.alive)continue;
      const d=Math.hypot(t.x-s.x,t.y-s.y);
      if(d>BODY_BUFFER+1.35*SPEED*HORIZON||!g.maze.clear(s.x,s.y,t.x,t.y,0))continue;
      traffic.push({t,path:predictHull(g,t)});
      if(d<min){min=d;nearest=t;}
    }
    if(min>=(s.pass?PASS_CLEAR:PASS_ENTER))s.pass=null;
    else if(!s.pass||s.pass.until<=g.time||sq(s.x-s.pass.point.x,s.y-s.pass.point.y)<36){
      s.pass={mode:'escape',point:passingPoint(g,s,nearest,traffic),until:g.time+.64};
    }
    return traffic;
  }

  // Choose a reachable place to cross the enemy's line of aim. A side is held
  // long enough to drive the arc. The tank still has only forward/reverse and yaw.
  function updateFlank(g,s){
    const t=g.tanks[s.target];
    if(!t?.alive||s.pass||s.trap||s.peek?.mode==='return'){s.flank=null;return;}
    const dx=t.x-s.x,dy=t.y-s.y,d=Math.hypot(dx,dy);
    if(d>CELL*3.5||!g.maze.clear(s.x,s.y,t.x,t.y,BALL)){s.flank=null;return;}
    const last=s.flank;
    if(last&&last.target===t.id&&last.until>g.time&&sq(s.x-last.point.x,s.y-last.point.y)>64)return;
    const bearing=Math.atan2(dy,dx),theirYaw=Math.abs(wrap(t.a-bearing-Math.PI)),ourYaw=Math.abs(wrap(s.a-bearing));
    const onLine=theirYaw<.33+Math.atan2(RAD,d)&&(ourYaw<.68||d<CELL*1.85);
    const noProgress=s.stillTime>.26||d<CELL*1.65&&sq(s.x-s.waypoint.x,s.y-s.waypoint.y)<11**2;
    if(!onLine&&!noProgress&&!(s.gpt?.flankUntil>g.time)){s.flank=null;return;}
    const usable=availableShots(s,g.time),range=usable?Math.max(42,71/s.profile.hunt):99;
    const hand=last?.target===t.id?last.hand:((s.id+t.id)%2?1:-1);
    const reach=clamp(d*.40,37,69),m=g.maze;let best=null,high=-Infinity;
    for(const side of [hand,-hand])for(const bend of [.65,1.10,1.57,2.12,2.65]){
      const a=bearing+side*bend,nx=Math.cos(a),ny=Math.sin(a);
      m.sweep(s.x,s.y,nx,ny,reach,HULL,passHit);
      for(const o of g.tanks)if(o!==s&&o.alive)sweepCircle(s.x,s.y,nx,ny,o.x,o.y,BODY_WIDTH+2,passHit);
      const setback=s.gpt&&passHit.d<reach-EPS?Math.min(14,passHit.d*.36):0;
      const len=passHit.d-SKIN-setback;if(len<16)continue;
      const x=s.x+nx*len,y=s.y+ny*len,newDist=Math.hypot(t.x-x,t.y-y);
      const yaw=Math.abs(wrap(a-s.a)),sight=m.clear(x,y,t.x,t.y,BALL);
      const radial=Math.abs(d-range)-Math.abs(newDist-range);
      const score=Math.abs(Math.sin(bend))*len*.82+radial*(usable ? .70 : .48)+len*.31-
        7*Math.min(yaw,Math.PI-yaw)+(sight===!!usable?5:0)+(side===hand?8:0)-Math.min(6,g.cache.danger[cellAt(x,y)])*2;
      const room=s.gpt?Math.min(24,wallClearance(m,x,y))*.82:0;
      if(score+room>high){high=score+room;best={mode:'flank',target:t.id,hand:side,point:{x,y},until:g.time+.72};}
    }
    s.flank=best;
  }

  const DRIVES=[];
  for(const f of [-1,0,1])for(const r of [-1,0,1])DRIVES.push({f,r});
  function driveInput(maze,state,input,dt,obstacles){
    // A short tap is a full-rate left/right command followed by release.
    const turning=Math.min(dt,input.turnFor??dt);
    if(turning>0)drive(maze,state,input.f,input.r,turning,obstacles);
    if(turning<dt)drive(maze,state,input.f,0,dt-turning,obstacles);
  }

  function wantsAim(g,s){
    if(s.pushUntil>g.time&&!s.trap&&!s.burst&&!s.aim?.twin)return false;
    return s.aim&&availableShots(s,g.time+.26)>0&&g.time>=SAFE_START-.55&&(s.trap||s.burst||s.unstickUntil<=g.time)&&
      (s.trap||s.burst||s.aim.twin||g.time-s.lastFire<4.1||(g.tick+s.id*39)%180<110);
  }
  function lockBearing(lock,state){
    // The unfolded impact point stays on the refined ray, including a shot aimed at a hull edge.
    if(lock.focusX===undefined){
      const range=NOSE+SHOT_SPEED*lock.time;
      lock.focusX=lock.x+Math.cos(lock.angle)*range;lock.focusY=lock.y+Math.sin(lock.angle)*range;
      let margin=Math.max(0,RAD-lock.miss)/range;
      if(lock.image){
        const {o,lo,hi}=lock.image,angle=wrap(lock.angle-o.base)*o.rotation;
        margin=Math.min(margin,angle-Math.atan(lo),Math.atan(hi)-angle);
      }
      // Ignore tiny corrections inside a wide hit window. At a clipped portal edge
      // even a small angular error can hit a different wall, so complete the exact tap.
      lock.tolerance=clamp(margin*.18,1e-9,.0015);
    }
    return Math.atan2(lock.focusY-state.y,lock.focusX-state.x);
  }
  function control(policy,s,state,time,dt){
    const p=policy.first?(time>=policy.split?policy.after:policy.first):policy;
    if(p.mode==='engage'){
      if(time<.15)return steerTo(p.f,wrap(lockBearing(p.lock,state)-state.a),dt,.0006);
      return navControl(state,s.waypoint,dt,s.profile.reverse,state.driveSign??s.lastDrive);
    }
    if(p.mode==='aim'&&s.aim){
      const angle=lockBearing(s.aim,state);
      return steerTo(p.f||0,wrap(angle-state.a),dt,s.aim.tolerance);
    }
    if(p.mode==='return'){
      const dx=p.point.x-state.x,dy=p.point.y-state.y;if(sq(dx,dy)<9)return {f:0,r:0};
      const diff=wrap(Math.atan2(-dy,-dx)-state.a);
      return steerTo(Math.abs(diff)<1.2?-1:0,diff,dt);
    }
    if(p.mode)return navControl(state,p.point||s.waypoint,dt,s.profile.reverse,state.driveSign??s.lastDrive);
    return p;
  }
  function intervalDistance(p,owner,x,y,vx,vy,t0,t1){
    const lo=Math.max(t0,p.t0,p.owner===owner?p.immune:0),hi=Math.min(t1,p.t1);
    if(hi<=lo)return Infinity;
    return near2(p.x+p.vx*(lo-p.t0)-x-vx*(lo-t0),p.y+p.vy*(lo-p.t0)-y-vy*(lo-t0),p.vx-vx,p.vy-vy,hi-lo);
  }
  function gunRays(g,t){
    if(t.active>=MAX_IN_FLIGHT||t.cool>g.time+.54||!t.alive)return [];
    if(t.guns&&g.tick-t.gunTick<6)return t.guns;
    const rays=[],ready=Math.max(0,t.cool-g.time,SAFE_START-g.time);
    for(const delay of [ready,ready+.14]){
      const st={x:t.x,y:t.y,a:t.a,id:t.id};
      drive(g.maze,st,t.lastDrive,clamp(t.omega/TURN,-1,1),delay,g.tanks);
      const path=shotPath(g.maze,st,st.a,FUTURE,2);
      if(path)for(const p of path)rays.push({...p,t0:p.t0+delay,t1:p.t1+delay,owner:-1,immune:0,red:delay===ready?1:.6});
    }
    t.guns=rays;t.gunTick=g.tick;return rays;
  }
  function retreatProof(g,s,cover,newShell=null,offset=0){
    const st={x:s.x,y:s.y,a:s.a,id:s.id},back={mode:'return',point:cover};
    const hazards=g.cache.nearby(s,1.1),own=newShell?newShell.filter(p=>p.t0<1.1).map(p=>ownPart(p,s.id)):[];
    for(let i=0;i<15;i++){
      const h=.065,time=i*h,x=st.x,y=st.y,c=control(back,s,st,time,h);
      driveInput(g.maze,st,c,h,g.tanks);
      const vx=(st.x-x)/h,vy=(st.y-y)/h;
      for(const p of hazards)if(intervalDistance(p,s.id,x,y,vx,vy,time+offset,time+offset+h)<RAD**2)return false;
      for(const p of own)if(intervalDistance(p,s.id,x,y,vx,vy,time,time+h)<RAD**2)return false;
      if(sq(st.x-cover.x,st.y-cover.y)<16)return true;
    }
    return false;
  }
  function cornerWindow(g,tip,target){
    const angles=[Math.atan2(target.y-tip.y,target.x-tip.x)],c=centers[cellAt(tip.x,tip.y)];
    for(const sign of [-1,1]){
      const px=c.x+sign*(CELL*.5-WALL-BALL),py=c.y+sign*(CELL*.5-WALL-BALL);
      angles.push(Math.atan2(target.y-tip.y,2*px-target.x-tip.x),Math.atan2(2*py-target.y-tip.y,target.x-tip.x));
    }
    for(const a of angles){
      const p=shotPath(g.maze,tip,a,1.5,2);if(!p)continue;
      for(const leg of p)if(near2(leg.x-target.x,leg.y-target.y,leg.vx,leg.vy,leg.t1-leg.t0)<(HULL*.9)**2)return a;
    }
    return null;
  }
  function findPeek(g,s){
    const t=g.tanks[s.target];if(!t?.alive||g.time<s.peekAgain||s.pass||s.peek||availableShots(s,g.time+.26)<1)return;
    s.peekAgain=g.time+.78;
    if(sq(t.x-s.x,t.y-s.y)>230**2||g.maze.clear(s.x,s.y,t.x,t.y,0))return;
    const base=Math.atan2(s.waypoint.y-s.y,s.waypoint.x-s.x),cover={x:s.x,y:s.y};
    let best=null;
    for(const shift of [0,.65,-.65,1.45,-1.45,Math.PI]){
      const a=base+shift,dx=Math.cos(a),dy=Math.sin(a);
      g.maze.sweep(s.x,s.y,dx,dy,44,HULL,losHit);const limit=losHit.d;
      for(let d=6;d<=limit;d+=6){
        const x=s.x+dx*d,y=s.y+dy*d;
        const front={x:x+dx*HULL*.68,y:y+dy*HULL*.68};
        if(!g.maze.clear(front.x,front.y,t.x,t.y,BALL))continue;
        const tip={x:s.x+dx*Math.min(d+HULL*.48,limit-.02),y:s.y+dy*Math.min(d+HULL*.48,limit-.02),a,id:s.id};
        const angle=cornerWindow(g,tip,t);if(angle===null)continue;
        const pose=Object.assign(Object.create(s),tip,{a:angle});
        if(!retreatProof(g,pose,cover))continue;
        const cost=d+8*Math.abs(wrap(angle-a));
        if(!best||cost<best.cost)best={tip,cover,cost};
        break;
      }
    }
    if(best)s.peek={...best,mode:'peek',point:best.tip,expires:g.time+1.48,exposed:false};
  }
  function wallClearance(m,x,y){
    let d=Infinity;for(const i of m.bins[cellAt(x,y)]){
      const w=m.walls[i],along=w.vertical?y:x,across=(w.vertical?x:y)-w.line;
      d=Math.min(d,sq(across,Math.max(0,w.lo-along,along-w.hi)));
    }
    return Math.sqrt(d)-HULL-WALL;
  }
  // Pick a reachable shoulder of the lane: finite wall ends and corners use the same
  // clearance as the hull. Preserve forward route progress when an inward arc is feasible.
  function openLane(g,s,gap,reserve){
    if(gap>reserve+14)return null;
    const m=g.maze,wx=s.waypoint.x-s.x,wy=s.waypoint.y-s.y,l=Math.hypot(wx,wy);
    const nav=Math.atan2(wy,wx),stride=38;
    let best=null,high=-Infinity;
    for(let i=0;i<12;i++){
      const a=nav+i*Math.PI/6,dx=Math.cos(a),dy=Math.sin(a);
      m.sweep(s.x,s.y,dx,dy,stride,HULL,passHit);
      const len=Math.max(0,Math.min(stride,passHit.d-SKIN));
      if(len<14)continue;
      const x=s.x+dx*len,y=s.y+dy*len,room=wallClearance(m,x,y);
      const half=wallClearance(m,(x+s.x)*.5,(y+s.y)*.5);
      if(room<Math.min(gap+2,reserve)||half<Math.min(gap,5)-.5)continue;
      const err=Math.abs(wrap(a-s.a));
      const value=2.6*Math.min(reserve,room)+1.3*Math.min(reserve,half)+
        (l>2?(dx*wx+dy*wy)/l:0)*len*.58-5*Math.min(err,Math.PI-err);
      if(value>high){high=value;best={mode:'lane',point:{x,y}};}
    }
    return best;
  }
  function spaceToReload(g,s,t,route){
    const dx=s.x-t.x,dy=s.y-t.y,dist=Math.hypot(dx,dy),m=g.maze;
    const reloading=s.reloadUntil>g.time+.24,usable=availableShots(s,g.time);
    if(!t.alive||t.active>=MAX_IN_FLIGHT||t.cool>g.time+.42||usable>3)return route;
    if(!reloading&&(dist>132||s.pushUntil>g.time||s.burst&&usable>=2))return route;
    if(reloading&&dist>CELL*3)return route;
    if(!m.clear(s.x,s.y,t.x,t.y,BALL)){
      if(reloading&&m.clear(route.x,route.y,t.x,t.y,BALL))return {x:s.x,y:s.y};
      return route;
    }
    const counter=s.threatened||hasCountershot(g,s,t);
    const withdrawRange=usable>=2?(counter?80:0):(counter?132:92);
    if(!reloading&&dist>withdrawRange)return route;
    const away=Math.atan2(dy,dx);let best=route,high=-Infinity;
    for(const turn of [0,.58,-.58,1.10,-1.10,1.58,-1.58,2.0,-2.0]){
      const a=away+turn,nx=Math.cos(a),ny=Math.sin(a);
      m.sweep(s.x,s.y,nx,ny,65,HULL,passHit);
      const setback=s.gpt&&passHit.d<65-EPS?Math.min(15,passHit.d*.38):0;
      const length=Math.max(0,passHit.d-.03-setback);
      const p={x:s.x+nx*length,y:s.y+ny*length},cell=cellAt(p.x,p.y);
      const gap=Math.hypot(p.x-t.x,p.y-t.y),hidden=!m.clear(p.x,p.y,t.x,t.y,BALL);
      const yaw=Math.abs(wrap(a-s.a)),rot=Math.min(yaw,Math.PI-yaw);
      const score=(gap-dist)*.68+length*.38+(hidden?(reloading?75:36):0)-rot*8-
        (m.links[cell].length===1?12:0)-Math.min(8,g.cache.danger[cell])*2;
      const room=s.gpt?Math.min(24,wallClearance(m,p.x,p.y))*.9:0;
      if(score+room>high){high=score+room;best=p;}
    }
    return best;
  }
  const PREFIX_TICKS=38,END_TICKS=104,BAND=6,TAIL_TICKS=180;
  function motionContext(g,s){
    const bins=Array.from({length:Math.ceil(FUTURE/(STEP*BAND))+1},()=>[]),real=g.cache.nearby(s,FUTURE);
    function index(p){
      const a=Math.max(0,Math.floor(p.t0/(STEP*BAND))),b=Math.min(bins.length-1,Math.floor(p.t1/(STEP*BAND)));
      // Bound this piece in its own 50 ms slice. A distant ricochet can share the
      // same timestamp without coming anywhere near this candidate driving arc.
      for(let i=a;i<=b;i++){
        const lo=Math.max(p.t0,i*BAND*STEP),hi=Math.min(p.t1,(i+1)*BAND*STEP);
        if(hi<=lo)continue;
        const ax=p.x+p.vx*(lo-p.t0),ay=p.y+p.vy*(lo-p.t0);
        const bx=p.x+p.vx*(hi-p.t0),by=p.y+p.vy*(hi-p.t0);
        const left=Math.min(ax,bx),right=Math.max(ax,bx),top=Math.min(ay,by),bottom=Math.max(ay,by);
        const reach=SPEED*hi+43.001;
        if(s.x+reach<left||s.x-reach>right||s.y+reach<top||s.y-reach>bottom)continue;
        bins[i].push({p,left,right,top,bottom});
      }
    }
    let danger=false,redClose=false;const opponents=[];
    for(const p of real){index(p);if(intervalDistance(p,s.id,s.x,s.y,s.vx,s.vy,0,.94)<34**2)danger=true;}
    for(const t of g.tanks)if(t!==s&&t.alive){
      if(t.active<MAX_IN_FLIGHT&&t.cool<g.time+.46&&sq(t.x-s.x,t.y-s.y)<195**2)
        opponents.push({t,path:predictHull(g,t)});
      const guns=gunRays(g,t),age=(g.tick-t.gunTick)*STEP;
      for(const ray of guns){
        const p={...ray,t0:ray.t0-age,t1:ray.t1-age};if(p.t1<=0)continue;
        const range=RAD+12+SPEED*Math.min(1.5,p.t1);
        if(near2(p.x-s.x,p.y-s.y,p.vx,p.vy,p.t1-p.t0)>range*range)continue;
        index(p);if(intervalDistance(p,s.id,s.x,s.y,s.vx,s.vy,0,.85)<36**2)redClose=true;
      }
    }
    const bodies=g.tanks.filter(t=>t!==s&&t.alive&&sq(t.x-s.x,t.y-s.y)<(SPEED*FUTURE+BODY_WIDTH+.01)**2);
    const nearby=bodies.filter(t=>sq(t.x-s.x,t.y-s.y)<(SPEED*HORIZON+BODY_WIDTH+.01)**2);
    return {g,s,bins,danger,redClose,real,opponents,traffic:nearbyHulls(g,s),bodies:bodies.length?bodies:null,nearBodies:nearby.length?nearby:null};
  }
  function closeGunRisk(ctx,st,time){
    let risk=0;
    for(const {t,path} of ctx.opponents){
      const k=Math.min(ROLL_STEPS-1,Math.floor(time/ROLL_DT)),f=clamp(time/ROLL_DT-k,0,1);
      const ox=path[k].x+(path[k+1].x-path[k].x)*f,oy=path[k].y+(path[k+1].y-path[k].y)*f;
      const dx=st.x-ox,dy=st.y-oy,d=Math.hypot(dx,dy);
      if(d>155||!ctx.g.maze.clear(ox,oy,st.x,st.y,BALL))continue;
      const bearing=Math.atan2(dy,dx),yaw=Math.abs(wrap(bearing-t.a-t.omega*Math.min(time,.22)));
      const fireIn=Math.max(t.cool-ctx.g.time-time,Math.max(0,yaw-TURN*Math.min(time,.25))/TURN);
      const flight=Math.max(0,d-NOSE-RAD)/SHOT_SPEED,window=fireIn+flight;
      const broadside=Math.abs(Math.sin(st.a-bearing));
      // Entering a held firing lane nose-first leaves substantially less lateral clearance.
      const lateral=(broadside*SPEED*window+.5*TURN*SPEED*window*window*.62);
      risk+=Math.max(0,1-d/155)*Math.max(0,1-fireIn/.43)*
        (18+Math.max(0,RAD+7-lateral)*5.5);
    }
    return risk*ctx.s.profile.red;
  }
  function emptyNode(s){return {x:s.x,y:s.y,a:s.a,id:s.id,cost:0,fatal:Infinity,min:Infinity,path:[{x:s.x,y:s.y,t:0}],action:null};}
  function extend(ctx,from,action,start,end,tail=false){
    const {s,g,bins}=ctx,st={...from,path:tail?null:from.path.slice(),action};
    for(let tick=start;tick<end;){
      const time=tick*STEP,list=bins[Math.floor(tick/BAND)],x=st.x,y=st.y;
      let n=Math.min(BAND-tick%BAND,end-tick);
      // A proven reach bound skips empty intervals. Any live shell capable of
      // reaching this hull is evaluated on every 1/120 s physics frame by exact CPA.
      if(n>1&&list.length){
        const reach=RAD+s.profile.margin+SPEED*n*STEP+4;
        for(const box of list){
          if(box.p.red||x+reach<box.left||x-reach>box.right||y+reach<box.top||y-reach>box.bottom)continue;
          if(intervalDistance(box.p,s.id,x,y,0,0,time,(tick+n)*STEP)<reach*reach){n=1;break;}
        }
      }
      const dt=n*STEP,c=control(action,s,st,time,dt);
      driveInput(g.maze,st,c,dt,tail?ctx.bodies:ctx.nearBodies);
      const vx=(st.x-x)/dt,vy=(st.y-y)/dt,hi=time+dt;
      if(ctx.reserve&&!tail){
        // Integrate time in the wall band. Sliding away on a viable tangent costs
        // less than continually asking the drivetrain for movement into the wall.
        const gap=wallClearance(g.maze,st.x,st.y),deficit=Math.max(0,ctx.reserve-gap);
        if(deficit){
          const intended=Math.abs(c.f)*(c.f<0?REVERSE:SPEED);
          const lost=Math.max(0,intended-Math.hypot(vx,vy)-2);
          st.cost+=ctx.wallWeight*dt*(deficit*(1.75+deficit*.055)+lost*1.85);
        }
      }
      const margin=tail?RAD+s.profile.margin+.001:43.001;
      const left=Math.min(x,st.x)-margin,right=Math.max(x,st.x)+margin,top=Math.min(y,st.y)-margin,bottom=Math.max(y,st.y)+margin;
      for(const box of list){
        if(right<box.left||left>box.right||bottom<box.top||top>box.bottom)continue;
        const p=box.p;
        if(tail&&p.red)continue;
        const ds=intervalDistance(p,s.id,x,y,vx,vy,time,hi);
        if(ds>43**2)continue;
        const d=Math.sqrt(ds);
        if(p.red){st.cost+=s.profile.red*p.red*Math.max(0,34-d)*dt*2.4;continue;}
        st.min=Math.min(st.min,d);
        if(d<RAD+s.profile.margin){
          const lo=Math.max(time,p.t0,p.owner===s.id?p.immune:0),last=Math.min(hi,p.t1);
          const rx=p.x+p.vx*(lo-p.t0)-x-vx*(lo-time),ry=p.y+p.vy*(lo-p.t0)-y-vy*(lo-time);
          st.fatal=Math.min(st.fatal,lo+enterTime(rx,ry,p.vx-vx,p.vy-vy,RAD+s.profile.margin,last-lo));
          if(tail&&st.fatal<Infinity)return st;
        }
        st.cost+=s.profile.dodge*Math.max(0,31+s.profile.margin-d)**2*dt*.235;
      }
      if(!tail&&ctx.opponents.length&&(tick+n)%12===0)st.cost+=closeGunRisk(ctx,st,time+dt)*.10;
      if(!tail&&ctx.traffic.length){
        const mid=(time+dt*.5)/ROLL_DT,k=Math.min(ROLL_STEPS-1,Math.floor(mid)),f=mid-k;
        for(const o of ctx.traffic){
          const p=o.path[k],q=o.path[k+1],dist=Math.hypot((x+st.x)*.5-p.x-(q.x-p.x)*f,(y+st.y)*.5-p.y-(q.y-p.y)*f);
          st.cost+=s.profile.spacing*(Math.max(0,BODY_BUFFER-dist)*.33+Math.max(0,BODY_WIDTH+6-dist)*.92)*dt/.07;
        }
      }
      tick+=n;if(!tail&&(tick%BAND===0||tick===end))st.path.push({x:st.x,y:st.y,a:st.a,t:tick*STEP});
    }
    return st;
  }
  function firstFiringWindow(ctx,node,a){
    const {g,s}=ctx;
    const ready=Math.max(0,SAFE_START-g.time,s.cool-g.time);
    const width=clamp((RAD-Math.min(RAD-1,a.miss))*.46/(NOSE+SHOT_SPEED*a.time),.003,.065);
    let before=wrap(lockBearing(a,s)-s.a),start=0;
    for(let i=1;i<node.path.length;i++){
      const p=node.path[i],end=p.t,after=wrap(lockBearing(a,p)-p.a);
      if(end>=ready){
        const lo=Math.max(ready,start),span=end-start,delta=wrap(after-before);
        const error=wrap(before+delta*((lo-start)/span));
        if(Math.abs(error)<=width)return lo;
        if(Math.abs(delta)>EPS){
          const crossing=lo+(Math.sign(error)*width-error)*span/delta;
          if(crossing>=lo&&crossing<=end)return crossing;
        }
      }
      start=end;before=after;
    }
    return Infinity;
  }
  function motionScore(ctx,node,first){
    const {s,g,aiming}=ctx,goal=ctx.breakHold?s.flank.point:s.waypoint;
    const gain=p=>Math.hypot(s.x-p.x,s.y-p.y)-Math.hypot(node.x-p.x,node.y-p.y);
    const longSetup=aiming&&!ctx.danger&&s.lastFire>=0&&!s.trap&&!s.burst&&!s.aim.twin&&s.aim.time>1.15&&!s.aim.forced;
    const pursuitWeight=aiming?(longSetup ? .78 : .54):1.14;
    let v=gain(goal)*(s.pass ? .10 : pursuitWeight)*(ctx.danger ? .55 : 1)*s.profile.hunt-node.cost;
    if(ctx.rivals?.length){
      const score=node.after?firingRace(ctx,node,HORIZON):node.firstRace;
      v+=(node.firstRace*.62+score*.38)*(ctx.danger ? .58 : 1);
    }
    if(s.pass)v+=gain(s.pass.point)*1.36+(first===s.pass?12:0);
    if(s.peek&&!s.pass)v+=gain(s.peek.point)*(1+s.profile.peek)+(first===s.peek?(s.peek.mode==='return'?25:10):0);
    if(aiming){
      const paired=s.trap||s.aim.twin;
      v-=Math.abs(wrap(lockBearing(s.aim,node)-node.a))*(paired?38:s.burst?22:16);
      if(first.mode==='aim')v+=paired?(first===AIM?30:12):s.burst?10:longSetup?3:7;
      if(node.fireTime<Infinity&&first.mode!=='engage'){
        const value=11+s.aim.coverage*22+(s.aim.forced?14:0)+(s.aim.time<1?8:0);
        v+=value*(1-node.fireTime/(PREFIX_TICKS*STEP+.10));
      }
    }
    if(ctx.contact&&first.mode==='engage'&&node.fireTime<.15){
      v+=(ctx.danger?12:60)*(1-node.fireTime/.18);
    }
    if(first===NAV&&!ctx.breakHold)v+=aiming?1:6;
    if(ctx.punish&&!ctx.danger){
      const rush=s.gpt&&capacityWait(g,g.tanks[s.target])>.60;
      v+=gain(ctx.punish.point)*(rush?2.05:1.25)+(first===ctx.punish?5:0);
    }
    if(s.flank){
      v+=gain(s.flank.point)*(ctx.danger ? .49 : s.gpt?.flankUntil>g.time ? 1.55 : 1.03)+(first===s.flank?6:0);
    }
    // Score the executed prefix as well as the far endpoint. Otherwise a stationary
    // first phase can keep promising movement in a second phase that never starts.
    if(!s.pass&&!s.trap&&!s.peek?.exposed){
      const pressure=!ctx.danger&&(s.flank||s.stillTime>.18)?1:.42;
      v+=Math.min(22,node.firstTravel)*pressure*(ctx.danger ? .25 : 1)*s.profile.hunt;
    }
    if(ctx.breakHold)v-=Math.max(0,12-node.firstTravel)*1.25;
    if(!ctx.danger&&!s.pass){
      const driveChange=s.driveSign&&node.firstDrive!==s.driveSign;
      if(driveChange)v-=(node.firstDrive?6:3)*(g.time-s.driveChanged<.22?1:.42);
      if(s.steerSign&&node.firstSteer===-s.steerSign&&g.time-s.steerChanged<.18)v-=3.2;
    }
    if(s.pushUntil>g.time&&!ctx.danger&&!s.pass&&!s.reloadUntil)v+=gain(goal)*1.15+(first===NAV?10:0);
    if(s.policy.first&&first===s.policy.first)v+=1.2;
    if(first===s.escape)v+=3;
    const c=cellAt(node.x,node.y);
    v-=Math.min(6,g.cache.danger[c])*2.2;
    if(ctx.danger&&g.maze.links[c].length===1)v-=9;
    const gap=wallClearance(g.maze,node.x,node.y);
    if(ctx.crossfire){
      let exposed=0;
      for(const t of ctx.crossfire){
        const dx=node.x-t.x,dy=node.y-t.y,r=Math.hypot(dx,dy);
        if(r>212||!g.maze.clear(t.x,t.y,node.x,node.y,BALL))continue;
        const turn=Math.abs(wrap(Math.atan2(dy,dx)-t.a))/TURN;
        const threat=(1-r/255)*(1-.52*Math.min(1,turn/.7));
        if(t.id!==s.target)v-=threat*31;
        exposed+=threat;
      }
      v-=Math.max(0,exposed-.68)*44;
    }
    if(ctx.reserve){
      v-=ctx.wallWeight*(Math.max(0,ctx.reserve-gap)*2.35+Math.max(0,ctx.reserve-(node.prefixGap??gap))*1.5);
      if(first.mode==='lane')v+=ctx.wallWeight*Math.max(0,Math.min(ctx.reserve,gap)-ctx.gap)*.7;
    }else v-=Math.max(0,s.profile.wallGap-gap)*.68;
    if(node.lureValue)v+=node.lureValue;
    if(node.fatal<Infinity)v-=4000+(FUTURE-node.fatal)*680;
    return v;
  }
  function escapeVolume(ctx,node){
    const {g,s}=ctx,c=cellAt(node.x,node.y),items=[DRIVES[4],DRIVES[1],DRIVES[7],DRIVES[6],DRIVES[8]];
    for(const n of g.maze.links[c])items.push({mode:'exit',point:centers[n]});
    const ends=[];let safe=0;
    for(const action of items){
      const trial=extend(ctx,{...node,fatal:Infinity,cost:0},action,END_TICKS,END_TICKS+TAIL_TICKS,true);
      if(trial.fatal<Infinity)continue;
      safe++;if(!ends.some(p=>sq(p.x-trial.x,p.y-trial.y)<18**2))ends.push(trial);
    }
    return safe?(.55*safe/items.length+.45*Math.min(1,ends.length/4)):0;
  }
  // Predict one plausible trigger from an armed rival. Score a crossing only
  // when a second control can actually get clear of that shot and the live ones.
  function feintSetup(ctx){
    const {g,s}=ctx;
    if(s.pass||s.trap||s.peek?.exposed||ctx.danger||g.time<SAFE_START-.18||g.time<(s.restUntil||0))return;
    let foe=null,best=Infinity;
    for(const {t,path} of ctx.opponents){
      const dx=s.x-t.x,dy=s.y-t.y,d=Math.hypot(dx,dy);
      if(d>176||d<54||capacityWait(g,t)>.16)continue;
      const turn=Math.abs(wrap(Math.atan2(dy,dx)-t.a));
      if(turn>.91||!g.maze.clear(s.x,s.y,t.x,t.y,BALL))continue;
      const score=d+40*turn;
      if(score<best){best=score;foe={t,path};}
    }
    if(!foe)return;
    // Yield the lane to an immediate shot. A feint matters most when the
    // rival can act first or is one or two presses from having to reload.
    const t=foe.t,dx=t.x-s.x,dy=t.y-s.y,r=Math.hypot(dx,dy);
    const myTurn=Math.abs(wrap(Math.atan2(dy,dx)-s.a))/TURN;
    const theirTurn=Math.abs(wrap(Math.atan2(-dy,-dx)-t.a))/TURN;
    const ready=Math.max(myTurn,capacityWait(g,s));
    if(s.intercept?.best?.share>=.75&&g.tick-s.intercept.tick<=4&&ready<.18)return;
    if(ready<.13&&r<124&&ready<theirTurn+.08)return;
    if(t.active<2&&t.ammo>2&&ready<.32)return;
    ctx.lure=foe;
  }
  function feintValue(ctx,n){
    if(!ctx.lure||n.fatal<Infinity||n.fireTime<.12)return 0;
    const {g,s,real}=ctx,{t,path}=ctx.lure;
    const p=n.path[3],prev=n.path[2],at=p.t,k=Math.floor(at/ROLL_DT),f=at/ROLL_DT-k;
    const ox=path[k].x+(path[k+1].x-path[k].x)*f,oy=path[k].y+(path[k+1].y-path[k].y)*f;
    const dx=p.x-ox,dy=p.y-oy,d=Math.hypot(dx,dy),line=Math.atan2(dy,dx);
    if(d<44||d>162||!g.maze.clear(ox,oy,p.x,p.y,BALL))return 0;
    const vx=(p.x-prev.x)/(p.t-prev.t),vy=(p.y-prev.y)/(p.t-prev.t);
    const travel=clamp((d-NOSE)/SHOT_SPEED,.08,.50),lead=Math.atan2(dy+vy*travel,dx+vx*travel);
    const yaw=Math.abs(wrap(lead-t.a)),half=Math.asin(Math.min(.85,RAD/d));
    if(yaw>TURN*at+half+.11)return 0;
    const barrel=t.a+clamp(wrap(lead-t.a),-TURN*at,TURN*at);
    const until=travel+.16,ray=shotPath(g.maze,{x:ox,y:oy},barrel,until,2);
    if(!ray?.length)return 0;
    const forward=intervalDistance(ray[0],s.id,p.x,p.y,vx,vy,0,until);
    if(forward>(RAD+2)**2)return 0;
    const openness=clamp((171-d)/60,0,1),timeLeft=Math.max(0,d-NOSE-RAD)/SHOT_SPEED;
    const pressure=openness*clamp((TURN*at+half+.11-yaw)/.32,0,1);
    const us=Math.max(0,s.cool-g.time-at,(Math.abs(wrap(line+Math.PI-p.a))-half)/TURN);
    let best=-Infinity,exit=null,options=0;
    for(const a of DRIVES){
      if(!a.f)continue;
      const st={id:s.id,x:p.x,y:p.y,a:p.a};let margin=40;
      for(let i=0;i<11;i++){
        const lo=i*until/11,hi=(i+1)*until/11,x=st.x,y=st.y,dt=hi-lo;
        driveInput(g.maze,st,a,dt,g.tanks);
        const ux=(st.x-x)/dt,uy=(st.y-y)/dt;
        for(const shell of ray){
          if(shell.t0>=hi)break;
          if(shell.t1>lo)margin=Math.min(margin,Math.sqrt(intervalDistance(shell,s.id,x,y,ux,uy,lo,hi))-RAD);
        }
        if(margin<.6)break;
        for(const b of real)if(b.t1>lo+at&&b.t0<hi+at&&intervalDistance(b,s.id,x,y,ux,uy,lo+at,hi+at)<(RAD+1.3)**2){margin=-1;break;}
        if(margin<.6)break;
      }
      if(margin>=2&&wallClearance(g.maze,st.x,st.y)>5){
        options++;
        const value=Math.min(15,margin)+Math.min(13,wallClearance(g.maze,st.x,st.y))*.30;
        if(value>best){best=value;exit=a;}
      }
    }
    if(!exit)return -pressure*(us<.03?23:88)*clamp((.50-timeLeft)/.27,.25,1);
    if(options<2||best<5||d<77)return 0;
    const prize=t.active>=3||t.ammo<=2?1.5:1;
    const value=pressure*prize*(8+Math.min(14,best)*.92+Math.min(4,options));
    if(value>5)n.feint={id:t.id,exit,until:g.tick+32};
    return value;
  }
  function feintReply(g,s,b){
    const l=s.lure;
    if(!l||l.id!==b.owner||l.until<g.tick)return;
    // An actual shell, rather than a timer, triggers the turn back.
    if(!b.future.some(p=>p.t0<.65&&intervalDistance(p,s.id,s.x,s.y,s.vx,s.vy,0,.65)<(RAD+11)**2))return;
    s.study.drawn++;s.lure=null;s.restUntil=g.time+.35;
    s.nextMpc=s.nextAim=g.tick;s.routeDirty=true;
    const live=g.cache.nearby(s,MICRO_TICKS*STEP);
    const q=projectDrive(g,s,l.exit,14),v=microClearance(s,q,live);
    const ref=microClearance(s,projectDrive(g,s,null,0),live);
    if(v.margin>=1.25&&v.margin>ref.margin+1.5&&ref.margin<2.5){
      const m=s.gpt.micro||(s.gpt.micro={episodes:0,scans:0});
      m.action=l.exit;m.until=g.tick+14;m.path=q;m.next=g.tick+1;m.shell=g.nextId;
      s.study.switches++;
    }
  }
  function planMotion(g,s){
    const ctx=motionContext(g,s);
    if(s.gpt&&!s.pass){
      ctx.ready=capacityWait(g,s);
      ctx.rivals=ctx.traffic.map(({t,path})=>({t,path,ready:Math.min(.94,capacityWait(g,t))}));
    }
    if(s.gpt){
      ctx.reserve=16+s.profile.wallGap*.60;
      if(g.tanks.filter(t=>t.alive).length>2){
        const nearby=g.tanks.filter(t=>t!==s&&t.alive&&t.cool<g.time+.65&&sq(t.x-s.x,t.y-s.y)<255**2);
        if(nearby.some(t=>t.id!==s.target)){
          ctx.crossfire=nearby;
          // Cover is valuable in a crossfire. Leave enough room to turn without
          // forcing a driver out from behind a corner into a second firing lane.
          ctx.reserve=10+s.profile.wallGap*.48;
        }
      }
      ctx.gap=wallClearance(g.maze,s.x,s.y);
      ctx.wallWeight=ctx.danger ? .40:(s.peek?.exposed||s.pass) ? .55 : 1;
    }
    if(s.peek){
      if(s.peek.expires<g.time||(s.peek.mode==='return'&&sq(s.x-s.peek.cover.x,s.y-s.peek.cover.y)<16)){
        s.peek=null;s.peekAgain=g.time+.8;
      }else if(s.peek.mode==='peek'&&sq(s.x-s.peek.tip.x,s.y-s.peek.tip.y)<(HULL*.9)**2)s.peek.exposed=true;
    }
    updateFlank(g,s);
    // With no available shot, a stand-off waypoint under the hull would reward
    // waiting in plain sight until an old shell expires or the magazine reloads.
    ctx.breakHold=!!s.flank&&s.stillTime>.20&&availableShots(s,g.time)===0&&sq(s.x-s.waypoint.x,s.y-s.waypoint.y)<10**2;
    ctx.aiming=!s.pass&&wantsAim(g,s);
    const active=ctx.danger||ctx.redClose||ctx.traffic.length||ctx.real.some(p=>p.t0<HORIZON&&intervalDistance(p,s.id,s.x,s.y,0,0,0,HORIZON)<(HULL+SPEED*HORIZON*.60)**2);
    feintSetup(ctx);
    const choices=[NAV];
    if(s.gpt){
      const t=g.tanks[s.target];
      if(t?.alive&&!s.pass&&!s.peek&&availableShots(s,g.time+.2)>0&&s.cool<=g.time+.22&&capacityWait(g,t)>.34&&sq(t.x-s.x,t.y-s.y)<215**2){
        const wait=Math.min(capacityWait(g,t),1.2),lead=Math.min(.30,wait*.35);
        const track=forecast(g,t),q=trackPoint(track,g.time-track.at+lead);
        if(g.maze.clear(s.x,s.y,q.x,q.y,HULL)){
          const dx=s.x-q.x,dy=s.y-q.y,d=Math.hypot(dx,dy);
          if(d>35){
            const radius=capacityWait(g,t)>.60?36:49;
            const goal={x:q.x+dx*radius/d,y:q.y+dy*radius/d};
            ctx.punish={mode:'flank',point:goal};
            choices.push(ctx.punish);
          }
        }
      }
    }
    if(s.gpt){
      const lane=openLane(g,s,ctx.gap,ctx.reserve);
      if(lane)choices.push(lane);
      if(!active&&ctx.gap<ctx.reserve)choices.push(DRIVES[0],DRIVES[2],DRIVES[6],DRIVES[8]);
      const contact=closeAim(g,s);
      if(contact&&!s.pass&&s.peek?.mode!=='return'){
        ctx.contact=contact;ctx.aiming=false;
        for(const f of [-1,0,1])choices.push({mode:'engage',lock:contact,f});
      }
    }
    if(ctx.aiming){choices.push(AIM);if(!s.trap)choices.push(AIM_FORWARD,AIM_REVERSE);}
    if(s.pass)choices.push(s.pass);if(s.peek)choices.push(s.peek);if(s.flank)choices.push(s.flank);
    if(s.escape&&s.escape.until>g.time)choices.push(s.escape);
    if(active)choices.push(...DRIVES);
    if(s.policy.after&&!s.policy.after.mode&&s.policyAt+s.policy.split-g.time<.12&&!choices.includes(s.policy.after))choices.push(s.policy.after);
    const root=emptyNode(s),prefixes=choices.map(a=>{
      const n=extend(ctx,root,a,0,PREFIX_TICKS),initial=control(a,s,s,0,STEP);
      if(ctx.reserve)n.prefixGap=wallClearance(g.maze,n.x,n.y);
      if(ctx.rivals?.length)n.firstRace=firingRace(ctx,n,PREFIX_TICKS*STEP);
      n.first=a;n.firstDrive=initial.f;n.firstSteer=initial.r;n.firstTravel=Math.hypot(n.x-s.x,n.y-s.y);
      const lock=a.mode==='engage'?a.lock:ctx.aiming?s.aim:null;
      n.fireTime=lock?firstFiringWindow(ctx,n,lock):Infinity;
      n.lureValue=feintValue(ctx,n)*1;
      n.score=motionScore(ctx,n,a);
      if(ctx.danger&&n.fatal===Infinity){
        // A prefix that ends just before impact must not displace both moving escapes.
        const preview=extend(ctx,n,a,PREFIX_TICKS,PREFIX_TICKS+22);
        n.score+=preview.fatal<Infinity?-420:Math.min(30,preview.min)*.38;
      }
      return n;
    });
    prefixes.sort((a,b)=>b.score-a.score);
    const beam=[],dir=n=>Math.sign(control(n.first,s,s,0,STEP).f);
    if(ctx.danger||s.pass){
      for(const f of [-1,0,1]){const n=prefixes.find(p=>dir(p)===f);if(n)beam.push(n);}
      if(s.pass){const n=prefixes.find(p=>p.first===s.pass);if(n&&!beam.includes(n))beam.push(n);}
    }
    for(const n of prefixes){
      if(beam.length>=(ctx.danger||s.pass?5:active?3:2))break;
      if(beam.some(p=>sq(p.x-n.x,p.y-n.y)<8&&Math.abs(wrap(p.a-n.a))<.12))continue;
      beam.push(n);
    }
    const leaves=[];
    for(const p of beam)for(const a of choices){
      const n=extend(ctx,p,a,PREFIX_TICKS,END_TICKS);n.first=p.first;n.after=a;n.score=motionScore(ctx,n,p.first);
      if(a===p.first)n.score+=.55;leaves.push(n);
    }
    leaves.sort((a,b)=>b.score-a.score);
    let winner=leaves[0],best=-Infinity;const checked=[];
    for(const n of leaves){
      if(checked.some(p=>sq(p.x-n.x,p.y-n.y)<20&&Math.abs(wrap(p.a-n.a))<.20))continue;
      const volume=escapeVolume(ctx,n);n.volume=volume;checked.push(n);
      const value=n.score+(volume?s.profile.volume*volume:-1650);
      if(value>best){best=value;winner=n;}
      if(checked.length>=3&&best>-1500||checked.length>=8)break;
    }
    s.policy={first:winner.first,after:winner.after,split:PREFIX_TICKS*STEP};s.policyAt=g.time;
    if(winner.feint){s.lure=winner.feint;s.study.offers++;}
    s.mpcPath=winner.path;s.threatened=ctx.danger;s.escapeVolume=winner.volume;s.preemptive=ctx.redClose;
  }

  function activeAim(s,time){
    const elapsed=time-s.policyAt,command=s.policy.first?(elapsed<s.policy.split?s.policy.first:s.policy.after):s.policy;
    return command.mode==='engage'&&elapsed<.15?command.lock:s.aim;
  }

  function ownPart(p,id) {
    return {x:p.x,y:p.y,vx:p.vx,vy:p.vy,t0:p.t0,t1:Math.min(3,p.t1),owner:id,immune:IMMUNE};
  }
  function returnsToHull(s,path){
    const radius2=(RAD+.4)**2;
    for(const p of path){
      if(p.t0>=3)break;
      const lo=Math.max(IMMUNE,p.t0),hi=Math.min(3,p.t1);
      if(hi>lo&&near2(p.x-s.x+p.vx*(lo-p.t0),p.y-s.y+p.vy*(lo-p.t0),p.vx,p.vy,hi-lo)<radius2)return true;
    }
    return false;
  }
  // Re-evaluate the current plan against shells already in flight. All branches
  // start at the observed hull state and use the shared time-stamped paths.
  const MICRO_TICKS=72, MICRO_PREFIX=24, MICRO_STRIDE=3;
  function projectDrive(g,s,action,until){
    const q={id:s.id,x:s.x,y:s.y,a:s.a},points=[{...q,t:0}],dt=MICRO_STRIDE*STEP;
    for(let tick=0;tick<MICRO_TICKS;tick+=MICRO_STRIDE){
      const t=tick*STEP;
      const cmd=action&&tick<until?action:control(s.policy,s,q,g.time-s.policyAt+t,dt);
      driveInput(g.maze,q,cmd,dt,g.tanks);
      points.push({x:q.x,y:q.y,a:q.a,t:t+dt});
    }
    return points;
  }
  function microClearance(s,points,parts){
    let margin=50,impact=Infinity;
    const dt=STEP*MICRO_STRIDE;
    for(const p of parts){
      const from=Math.max(0,p.t0,p.owner===s.id?p.immune:0),to=Math.min(MICRO_TICKS*STEP,p.t1);
      if(to<=from)continue;
      const i0=Math.max(0,Math.floor(from/dt)),i1=Math.min(points.length-1,Math.ceil(to/dt));
      for(let i=i0;i<i1;i++){
        const a=points[i],b=points[i+1],lo=Math.max(a.t,from),hi=Math.min(b.t,to);
        if(hi<=lo)continue;
        const vx=(b.x-a.x)/dt,vy=(b.y-a.y)/dt;
        const dx=p.x+p.vx*(lo-p.t0)-a.x-vx*(lo-a.t),dy=p.y+p.vy*(lo-p.t0)-a.y-vy*(lo-a.t);
        const d=Math.sqrt(near2(dx,dy,p.vx-vx,p.vy-vy,hi-lo))-RAD;
        margin=Math.min(margin,d);
        if(d<=.45){const contact=enterTime(dx,dy,p.vx-vx,p.vy-vy,RAD+.45,hi-lo);impact=Math.min(impact,lo+contact);}
      }
    }
    return {margin,impact};
  }
  function rescueRating(s,points,live){
    const real=microClearance(s,points,live);
    const penalty=(real.impact<Infinity?800+400*(.6-real.impact):0)+Math.max(0,5-real.margin)*4;
    return {penalty,real};
  }
  function rescueInput(g,s,original){
    const mem=s.gpt.micro||(s.gpt.micro={next:0,until:0,shell:-1,episodes:0,scans:0});
    const liveAction=mem.until>g.tick?mem.action:null;
    if(g.tick<mem.next&&mem.shell===g.nextId)return liveAction||original;
    mem.next=g.tick+5;mem.shell=g.nextId;
    const live=g.cache.nearby(s,MICRO_TICKS*STEP);
    if(!live.length)return liveAction||original;
    const reference=projectDrive(g,s,liveAction,mem.until-g.tick);
    const initial=rescueRating(s,reference,live);
    if(initial.real.margin>1.7)return liveAction||original;
    mem.scans++;
    let best=null,high=0;
    for(const action of DRIVES){
      // Score the first 0.20 s followed by the ordinary tactical controller.
      const path=projectDrive(g,s,action,MICRO_PREFIX),v=rescueRating(s,path,live);
      if(v.real.impact+.012<initial.real.impact||v.real.margin<Math.min(2,initial.real.margin)-.8)continue;
      const terminal=path[path.length-1],originalEnd=reference[reference.length-1];
      const drift=Math.min(35,Math.hypot(terminal.x-originalEnd.x,terminal.y-originalEnd.y));
      const aimLoss=Math.abs(wrap(terminal.a-originalEnd.a));
      const changes=+(action.f!==original.f)+.5*+(action.r!==original.r);
      const cost=drift*.065+aimLoss*(s.aim?2.5:.8)+changes*.60;
      const gain=initial.penalty-v.penalty-cost;
      if(gain>high){best={action,path};high=gain;}
    }
    if(!best||high<(liveAction?4:2.9))return liveAction||original;
    mem.episodes++;mem.action=best.action;mem.path=best.path;mem.until=g.tick+MICRO_PREFIX;
    return mem.action;
  }

  // A proposed shell is followed for three full seconds, even past the predicted enemy hit.
  // Reject a return to the firing hull, then demonstrate a moving escape through an open portal.
  function safeToFire(g,s,path,offset=0) {
    if(returnsToHull(s,path))return false;
    const own=[];
    for(const p of path){
      if(p.t0>=3)break;
      own.push(ownPart(p,s.id));
    }
    const threats=g.cache.nearby(s,FUTURE).map(p=>({...p,t0:p.t0-offset,t1:p.t1-offset,immune:p.immune-offset})).concat(own),c=cellAt(s.x,s.y);
    const exits=g.maze.links[c].slice().sort((a,b)=>{
      const pa=centers[a],pb=centers[b];
      return sq(pa.x-s.waypoint.x,pa.y-s.waypoint.y)-sq(pb.x-s.waypoint.x,pb.y-s.waypoint.y);
    });
    const narrow=exits.length<=2,radius2=(HULL+BALL+.32)**2,dt=.10;
    for(const exit of exits){
      const dest=centers[exit],mid=centers[c];
      const door={x:(mid.x+dest.x)*.5,y:(mid.y+dest.y)*.5};
      const st={x:s.x,y:s.y,a:s.a,id:s.id};
      let crossed=false,safe=true;
      for(let i=0;i<30&&safe;i++){
        const time=i*dt,x=st.x,y=st.y;
        for(let j=0;j<2;j++){
          const h=dt*.5,p=crossed?dest:door;
          const micro=s.gpt?.micro;
          const forced=micro&&micro.until*STEP>g.time+offset+time+j*h+EPS;
          const ctrl=forced?micro.action:time<.20?control(s.policy,s,st,time+g.time-s.policyAt+j*h,h):navControl(st,p,h);
          driveInput(g.maze,st,ctrl,h,g.tanks);
          if(cellAt(st.x,st.y)===exit||sq(st.x-door.x,st.y-door.y)<16)crossed=true;
        }
        const vx=(st.x-x)/dt,vy=(st.y-y)/dt;
        for(const p of threats)if(intervalDistance(p,s.id,x,y,vx,vy,time,time+dt)<radius2){safe=false;break;}
      }
      if(safe&&(!narrow||crossed)&&sq(st.x-s.x,st.y-s.y)>18**2){
        s.escape={mode:'escape',point:dest,until:g.time+.52};return true;
      }
    }
    return false;
  }

  // The driver owns its estimates, navigation data and shot tracker. Only
  // sensor values from the current API snapshot are authoritative.
  class Pilot {
    constructor(snapshot) {
      this.maze=new Maze(snapshot.maze);
      this.cache=new TrajectoryCache();
      this.lastKill=0;this.nextId=1;
      this.tanks=snapshot.tanks.map(t=>{
        const {id,x,y}=t;
        return {id,x,y,profile:decodeGenome(BASE_GENOME,BALANCED),lastFire:-1,cool:0,active:0,reloadUntil:0,
          target:-1,waypoint:centers[cellAt(x,y)],route:[],visits:new Float32Array(CELLS).fill(-100),aim:null,tracks:[],
          trap:null,burst:null,routeDirty:true,escape:null,salvos:[],policy:NAV,policyAt:0,mpcPath:[],nextAim:0,nextMpc:0,scan:(id*43)%BEARINGS,
          flank:null,stillTime:0,driveSign:0,steerSign:0,driveChanged:0,steerChanged:0,
          progressX:x,progressY:y,progressTime:0,unstickUntil:0,banned:[],lastFeature:-6,retry:0,
          pass:null,hullPath:null,hullTick:-1,locks:[],atlas:null,peek:null,peekAgain:0,gunTick:-100,
          input:{f:0,r:0},forecast:null,forecastTick:-1};
      });
      this.me=this.tanks[snapshot.me.id];
      this.me.gpt=gptState();
      this.me.study={offers:0,drawn:0,switches:0,clouds:0,locks:0,redirect:0,displaced:0};
      this.own=new Map();
      this.pending=null;
    }
    observe(state){
      const s=this.me;
      this.time=state.time;this.tick=state.tick;
      for(const t of state.tanks){
        const p=this.tanks[t.id];
        if(p.alive&&!t.alive){
          this.lastKill=this.time;
          if(t.id===s.target){s.routeDirty=true;s.nextAim=this.tick;s.nextMpc=this.tick;}
        }
        if(p===s&&p.observed){
          const travel=sq(p.x-t.x,p.y-t.y);
          s.stillTime=travel<(SPEED*.14*STEP)**2?Math.min(1.2,s.stillTime+STEP):Math.max(0,s.stillTime-3*STEP);
          if(p.active===MAX_IN_FLIGHT&&t.active<p.active||p.reloadUntil>0&&!t.reload){
            s.routeDirty=true;s.nextAim=this.tick;s.nextMpc=this.tick;
          }
        }
        if(p!==s&&t.id===s.target&&t.reload>1.56&&!p.reloadUntil){
          s.routeDirty=true;s.nextMpc=this.tick;s.nextAim=this.tick;
        }
        const turn=Math.sign(t.appliedYaw);
        if(p.driveSign!==t.lastDrive){p.driveSign=t.lastDrive;p.driveChanged=this.time-STEP;}
        if(p.steerSign!==turn){p.steerSign=turn;p.steerChanged=this.time-STEP;}
        Object.assign(p,t);
        p.observed=this.tick>0;p.cool=this.time+t.cooldown;p.reloadUntil=t.reload?this.time+t.reload:0;
        p.input={f:t.lastDrive,r:turn,turnFor:Math.min(STEP,Math.abs(t.appliedYaw)*STEP/TURN)};
      }
      // Never assume that an attempted shot took place. Match actual new shells
      // by owner and id, and retire any that disappeared between observations.
      const parts=this.cache.parts;parts.length=0;
      const own=this.own;
      for(const prior of own.values())prior.spent=true;
      this.bullets=state.bullets;
      for(const b of this.bullets){
        const fresh=b.id>=this.nextId;
        if(fresh&&s.lure?.id===b.owner)this.incoming=b;
        if(fresh)this.nextId=b.id+1;
        if(b.owner===s.id){
          let record=own.get(b.id);
          if(!record&&this.pending&&b.age<=STEP+EPS){
            record=this.pending;record.id=b.id;own.set(b.id,record);
          }
          if(record){record.age=b.age;record.spent=false;}
        }
        for(const p of b.future){
          parts.push({x:p.x,y:p.y,vx:p.vx,vy:p.vy,t0:p.t0,t1:p.t1,owner:b.owner,id:b.id,immune:Math.max(0,IMMUNE-b.age),bounce:p.bounce});
          if(fresh&&p.t0<.64&&intervalDistance(parts[parts.length-1],s.id,s.x,s.y,s.vx,s.vy,0,.64)<(RAD+30)**2)s.nextMpc=this.tick;
        }
      }
      if(this.incoming){feintReply(this,s,this.incoming);this.incoming=null;}
      for(const [id,b] of own)if(b.spent)own.delete(id);
      if(this.pending&&this.pending.id<0){
        this.pending.spent=true;s.nextMpc=this.tick;s.nextAim=this.tick;
        if(state.me.cooldown===0){s.trap=null;s.burst=null;s.gpt.exchange=null;}
      }
      this.pending=null;
      if(this.tick%16===0||!this.heated){this.heated=true;this.cache.heat();}
      for(const t of this.tanks)if(t!==s&&t.alive)
        t.threatened=parts.some(p=>p.t0<.94&&intervalDistance(p,t.id,t.x,t.y,t.vx,t.vy,0,.94)<34**2);
    }
    choose(state){
      this.observe(state);
      const s=this.me;
      if(!s.alive)return {drive:0,turn:0,fire:false};
      if(s.gpt.exchange)observeExchange(this,s);
      if(s.burst&&(s.burst.until<this.time||!this.tanks[s.burst.target].alive))s.burst=null;
      if(s.routeDirty||(this.tick+s.id*7)%43===0){s.routeDirty=false;tacticalRoute(this,s);findPeek(this,s);}
      if(this.tick>=s.nextAim){
        s.banned=s.banned.filter(b=>b.until>this.time);
        acquireAim(this,s);s.nextAim=this.tick+20;
        if(s.gpt.holdUntil>this.time)s.nextAim=Math.min(s.nextAim,this.tick+Math.ceil((s.gpt.holdUntil-this.time)/STEP));
      }
      if(this.tick>=s.nextMpc){planMotion(this,s);s.nextMpc=this.tick+(s.threatened?5:s.preemptive?8:11);}
      s.input=control(s.policy,s,s,this.time-s.policyAt,STEP);
      s.input=occupy(this,s,s.input);
      s.input=rescueInput(this,s,s.input);
      const {f,r,turnFor}=s.input;
      if(s.active<MAX_IN_FLIGHT&&s.cool<=this.time+STEP+EPS&&this.time+STEP>=SAFE_START)sweptFire(this,s);
      const cmd={drive:f,turn:r,fire:!!this.pending};
      if(turnFor!==undefined)cmd.turnFor=clamp(turnFor,0,STEP);
      if(this.pending)cmd.fireAt=this.pending.delay;
      return cmd;
    }
    // Bookkeeping for a proposed trigger. The host performs the only physical
    // shot, with its own ammunition, wall and timing checks.
    fire(s,path,plan,offset){
      const at=this.time+offset,remaining=roundsAt(s,at);
      if(this.pending||s.cool>at+EPS||!remaining||!path||at<SAFE_START-EPS||s.active>=MAX_IN_FLIGHT)return false;
      const shell=this.pending={id:-1,owner:s.id,age:0,delay:clamp(offset,0,STEP)};
      s.lastFire=at;
      if(plan){
        const leg=plan.path[plan.bounces];
        shell.intent={target:plan.target,time:plan.time,x:plan.ex,y:plan.ey,vx:leg.vx,vy:leg.vy,kind:plan.kind};
        s.salvos.push(shell);
        if(s.gpt)launchedExchange(this,s,shell,plan,at);
        if(plan.burstFollow&&s.burst&&s.burst.target===plan.target){
          const burst=s.burst;
          burst.fired++;burst.covered|=plan.covered;burst.key=plan.key;
          if(burst.fired>=burst.total)s.burst=null;
        }else if(plan.burstTotal>1){
          s.burst={target:plan.target,total:plan.burstTotal,fired:1,covered:plan.covered,key:plan.key,
            until:at+(plan.burstTotal-1)*COOLDOWN+.34};
          s.nextMpc=this.tick+1;
        }else s.burst=null;
        if(plan.follow){s.trap=null;}
        else if(plan.twin){
          s.trap={target:plan.target,next:plan.twin,firstKey:plan.key,impact:at+plan.contact,
            earliest:at+Math.max(.18,plan.gap-.008),latest:at+Math.min(.25,plan.gap+.045)};
          s.aim=plan.twin;s.nextMpc=this.tick+1;
          if(!s.threatened&&!s.pass)s.policy=AIM;
        }
        if(s.peek?.exposed&&s.peek.mode==='peek'){
          s.peek={...s.peek,mode:'return',point:s.peek.cover,expires:this.time+.94};
          s.policy=s.peek;s.policyAt=this.time;s.nextMpc=this.tick+2;
        }
        s.nextAim=this.tick+3+s.id%4;
      }
      if(remaining===1){
        s.routeDirty=true;s.nextMpc=this.tick+1;
        s.trap=null;s.burst=null;s.aim=null;s.locks=[];
        // A completed peek already has a checked return route. Drop an unfinished approach.
        if(s.peek?.mode==='peek'){
          const approach=s.peek;s.peek=null;
          if(s.policy===approach||s.policy.first===approach||s.policy.after===approach){s.policy=NAV;s.policyAt=at;}
        }
      }
      return true;
    }
  }
  return function plan(state,memory){
    if(!memory.pilot)memory.pilot=new Pilot(state);
    return memory.pilot.choose(state);
  };
})();

function decide(state,memory,api){
  return planTank(state,memory);
}
