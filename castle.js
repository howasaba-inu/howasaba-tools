/* 王城まわりの配置ツール（#castle）。太陽城のまわりを都市1つぶん（2×2マス）の枠に分けて、同盟や相手鯖の範囲と、だれがどこに入るかを決める。
   枠の割り方は、太陽城のまわりに1〜160の番号をふった配置図をもとにしている（2026-12-25。ゲーム内では未確認）
   ・太陽城と砲台4つで 6×6枠（12×12マス）。砲台は、その四すみ
   ・レッドゾーンは、そのまわり4周ぶんで 14×14枠（28×28マス）。番号は内がわの周から、北の角を先頭に時計回りで 1〜160
   枠(i, j)：iが増えると右上（北東）、jが増えると左上（北西）。太陽城は i・j とも -3〜2 */
(function(){
const $=id=>document.getElementById(id),cv=$("csCv");if(!cv||!window.HWBear)return;
const {enc,dec,PF,GL,globeArt}=window.HWBear;
let cx=cv.getContext("2d");
const IN=3,RED=7,LIM=12,RINGS=LIM-IN; // 中心から：城の端・レッドゾーンの端・置ける端（枠の数）
const TEXT='"Zen Kaku Gothic New",system-ui,sans-serif',INK="#1d2a52",KEY="howasaba_castle",MAXA=12,Z0=12; // Z0：ドット絵のときの枠の半分の幅（ドット）
const PAL=["#8fb8f7","#8fdcae","#ffe08a","#c9aef2","#ffb27d","#7fd8e6","#f7a8cf","#c5d86d","#d8c3a5","#ffffff","#9aa7c7"],FOE="#f27d78";
const DEFA=()=>[{n:_t("同盟A"),c:PAL[0],e:0},{n:_t("同盟B"),c:PAL[1],e:0},{n:_t("相手鯖"),c:FOE,e:1}];

/* ---------- 枠と番号 ---------- */
const NUM=new Map(),SLOT=[null]; // "i,j" → 番号, 番号 → [i, j]
for(let k=1;k<=RINGS;k++){const a=IN-1+k,b=-IN-k,add=(i,j)=>{NUM.set(i+","+j,SLOT.length);SLOT.push([i,j])};
 for(let j=a;j>b;j--)add(a,j);for(let i=a;i>b;i--)add(i,b);for(let j=b;j<a;j++)add(b,j);for(let i=b;i<a;i++)add(i,a)}
const ring=n=>{const[i,j]=SLOT[n];return Math.max(i,j,-1-i,-1-j)-IN+1};
/* 方角。角の枠は、時計回りで先に来るほうに入れる */
const SIDE={ne:(a,b)=>a>=Math.abs(b)&&a!==-b,se:(a,b)=>-b>=Math.abs(a)&&a!==b,sw:(a,b)=>-a>=Math.abs(b)&&a!==-b,nw:(a,b)=>b>=Math.abs(a)&&a!==b,n:(a,b)=>a+b>=0,s:(a,b)=>a+b<0,e:(a,b)=>a-b>=0,w:(a,b)=>a-b<0,all:()=>true};

/* ---------- 状態 ---------- */
let A=DEFA(),C=new Map(),N=new Map(),B=new Map(); // 同盟, 番号→同盟, 番号→名前, 番号→地球儀のレベル
let tool="hand",sel=0,seek=null,pix=false,lastL=5,show={red:true,al:true,nm:true,no:true,gl:true,near:false};
let zoom=20,px=0,py=0,W=0,H=0,ready=false,raf=0,drag=null,undo=[],redo=[],saves=[];
let TILT=.707;
const pack=()=>({v:1,a:A.map(a=>[a.n,a.c,a.e]),s:SLOT.map((_,n)=>n).filter(n=>n&&(C.has(n)||N.has(n)||B.has(n))).map(n=>{const a=C.has(n)?C.get(n):-1;return B.has(n)?[n,a,N.get(n)||"",B.get(n)]:N.has(n)?[n,a,N.get(n)]:[n,a]})});
/* 共有リンクは他人が作ったものかもしれないので、形を確かめてから入れる */
function unpack(d){if(!d||!Array.isArray(d.a)||!Array.isArray(d.s)||!d.a.length)return false;
 A=d.a.slice(0,MAXA).map(a=>({n:String(a&&a[0]||"").slice(0,12),c:/^#[0-9a-f]{6}$/i.test(a&&a[1])?a[1]:PAL[0],e:a&&a[2]?1:0}));C=new Map();N=new Map();B=new Map();
 d.s.slice(0,SLOT.length).forEach(s=>{if(!Array.isArray(s)||!SLOT[s[0]])return;if(A[s[1]])C.set(s[0],s[1]);if(typeof s[2]==="string"&&s[2].trim())N.set(s[0],s[2].slice(0,20));if(GL[s[3]])B.set(s[0],s[3])});
 sel=0;seek=null;if(typeof tool==="number"&&!A[tool])tool="hand";return true}
const snap=()=>JSON.stringify(pack());
function store(){if(!ready)return;prep();try{localStorage.setItem(KEY,JSON.stringify({cur:pack(),saves,pix,show}))}catch(e){msg(_t("この端末に保存できなかったﾖ"))}}
function mark(){const s=snap();if(undo[undo.length-1]!==s)undo.push(s);if(undo.length>80)undo.shift();redo=[]}
function step(from,to){const now=snap();while(from.length&&from[from.length-1]===now)from.pop();if(!from.length){panel();return}to.push(now);unpack(JSON.parse(from.pop()));changed(true)}
function changed(all){store();if(all){allies();tools()}panel();draw()}
/* 地球儀のバフ。範囲は都市から r マスまでなので、枠なら r/2 こぶん。届くのは同じ同盟の枠だけ */
const reach=n=>GL[B.get(n)].r/2,inG=(g,n)=>g!==n&&Math.max(Math.abs(SLOT[g][0]-SLOT[n][0]),Math.abs(SLOT[g][1]-SLOT[n][1]))<=reach(g)&&C.get(g)===C.get(n);
const buffed=n=>Math.max(0,...[...B.keys()].filter(g=>inG(g,n)).map(g=>B.get(g)));
/* ゲームの座標（どのサーバーでも同じ）。建物の座標は、いちばん手前（南）のマス。太陽城は6×6マスで (597, 597)、
   砲台は2×2マスで、北 (604, 604)・東 (604, 594)・南 (594, 594)・西 (594, 604)。2026-12-25にゲーム内の画面で確認 */
const MID=600,xy=n=>SLOT[n].map(v=>MID+v*2);
/* 太陽城までの近さ。太陽城のまん中と枠のまん中の直線距離（マス）で、同じ距離は同じ順位 */
const dist=n=>Math.hypot(SLOT[n][0]*2+1,SLOT[n][1]*2+1),DS=[...new Set(SLOT.map((_,n)=>n&&dist(n).toFixed(3)))].slice(1).map(Number).sort((a,b)=>a-b),near=n=>DS.indexOf(+dist(n).toFixed(3))+1;
/* 太陽城までの行軍を実際に測った秒数（ペットなし）。枠 "i,j" → 秒。左半分の8枠だけ。測った人の行軍速度での値 */
const SEC=new Map([["1,3",39],["0,3",40],["-1,3",40],["-2,3",43],["-4,1",43],["-4,0",36],["-4,-1",36],["-4,-2",39]].map(([k,s])=>[NUM.get(k),s])),NEARC=["#ffd34d","#7fe0c3","#8fb8f7"];

/* ---------- 投影 ---------- */
const P=(a,b)=>[px+(a-b)*zoom,py-(a+b)*zoom*TILT];
const quad=(a,b,s)=>[P(a,b),P(a+s,b),P(a+s,b+s),P(a,b+s)]; // 手前・右・奥・左
function at(X,Y){const d=(X-px)/zoom,s=(py-Y)/zoom/TILT;return[Math.floor((s+d)/2),Math.floor((s-d)/2)]}
const numAt=p=>NUM.get(p.join(","))||0;
const clampS=v=>Math.max(-LIM,Math.min(LIM-1,v));
function rect(){const a=drag.a,b=drag.b,L=[];for(let i=Math.min(a[0],b[0]);i<=Math.max(a[0],b[0]);i++)for(let j=Math.min(a[1],b[1]);j<=Math.max(a[1],b[1]);j++){const n=NUM.get(i+","+j);if(n)L.push(n)}return L}
const H0=()=>zoom*.26;

/* ---------- 描画（図形はぜんぶ自作） ---------- */
const rgb=c=>{const n=parseInt(c.slice(1),16);return[n>>16,n>>8&255,n&255]},shade=(c,k)=>`rgb(${rgb(c).map(v=>Math.min(255,Math.round(v*k))).join()})`;
function poly(Q,f,st,lw){cx.beginPath();Q.forEach((p,i)=>i?cx.lineTo(p[0],p[1]):cx.moveTo(p[0],p[1]));cx.closePath();if(f){cx.fillStyle=f;cx.fill()}if(st){cx.strokeStyle=st;cx.lineWidth=lw||1;cx.lineJoin="round";cx.stroke()}}
const mid=Q=>[(Q[0][0]+Q[2][0])/2,(Q[0][1]+Q[2][1])/2];
const TUR=()=>[[2.5,2.5,_t("北")],[2.5,-2.5,_t("東")],[-2.5,-2.5,_t("南")],[-2.5,2.5,_t("西")]];
const order=()=>SLOT.map((s,n)=>n).filter(n=>n).sort((a,b)=>SLOT[b][0]+SLOT[b][1]-SLOT[a][0]-SLOT[a][1]);
const ORD=order();
/* 色のついた枠の見え方：[番号, 色, 相手か, 仮か] */
const look=(n,pre)=>{if(pre&&pre.has(n))return typeof tool==="number"?[A[tool].c,A[tool].e]:null;const a=A[C.get(n)];return a?[a.c,a.e]:N.has(n)||B.has(n)?["#dfe6f5",0]:null};
/* お城と砲台の絵（自作）。まるい石の砦に、金の骨組みと太陽。ツヤは出さず、面ごとに色を変えて塗る。
   g：描く先, 原点は足もとの円のまん中, 長さの単位は zoom（枠の半分の幅）。光は左上から */
const LINE="#2b2636",STONE="#b3a3a2",STONE2="#a39492",STEEL="#6b6e8b",DARK="#3d3b52",GOLD="#bd8240",GOLD2="#e0ad62",GOLD3="#74482a",LAVA="#7c2420",LAVA2="#c4452a",EMBER="#f2932f",EMBER2="#ffd27a",EL=.6; // EL：円のつぶれ具合
const ART2={
 pg(g,q,f,st){g.beginPath();q.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath();if(f){g.fillStyle=f;g.fill()}if(st)g.stroke()},
 el(g,x,y,r,f,st){g.beginPath();g.ellipse(x,y,r,r*EL,0,0,7);if(f){g.fillStyle=f;g.fill()}if(st)g.stroke()},
 /* まるい壁。t=0 が右、π が左。左ほど明るい */
 wall(g,x,y,r,r2,h,c,n){for(let i=0;i<n;i++){const t=Math.PI*i/n,u=Math.PI*(i+1)/n+.01,k=.56+.5*(i/(n-1))+(i%3===1?.035:i%3?-.03:0);this.pg(g,[[x+Math.cos(t)*r,y+Math.sin(t)*r*EL],[x+Math.cos(u)*r,y+Math.sin(u)*r*EL],[x+Math.cos(u)*r2,y-h+Math.sin(u)*r2*EL],[x+Math.cos(t)*r2,y-h+Math.sin(t)*r2*EL]],shade(c,k))}
  g.beginPath();g.moveTo(x+r2,y-h);g.lineTo(x+r,y);g.ellipse(x,y,r,r*EL,0,0,Math.PI);g.lineTo(x-r2,y-h);g.stroke()},
 /* 壁の上の、鉄のふち */
 band(g,x,y,r,w,c){this.el(g,x,y+w*.5,r,shade(c,.62),1);this.el(g,x,y,r,c,1);g.save();g.globalAlpha*=.35;g.beginPath();g.ellipse(x,y,r-w*.3,(r-w*.3)*EL,0,Math.PI*.8,Math.PI*1.45);g.strokeStyle="#c9c7dc";g.lineWidth*=1.6;g.stroke();g.restore()},
 /* ふちに立つ石のでっぱり */
 tooth(g,x,y,w,h){this.pg(g,[[x-w*.5,y],[x-w*.42,y-h],[x+w*.12,y-h*1.12],[x+w*.14,y+w*.12]],shade(STEEL,1.1));this.pg(g,[[x+w*.14,y+w*.12],[x+w*.12,y-h*1.12],[x+w*.46,y-h*.96],[x+w*.5,y]],shade(STEEL,.68));this.pg(g,[[x-w*.5,y],[x-w*.42,y-h],[x+w*.12,y-h*1.12],[x+w*.46,y-h*.96],[x+w*.5,y],[x+w*.14,y+w*.12]],0,1);this.pg(g,[[x-w*.42,y-h],[x+w*.02,y-h*1.3],[x+w*.46,y-h*.96],[x+w*.12,y-h*1.0]],shade(STEEL,1.35),1)},
 teeth(g,x,y,r,n,w,h,front){for(let i=0;i<n;i++){const t=2*Math.PI*(i+.5)/n,s=Math.sin(t);if(front?s>=-.01:s<-.01)this.tooth(g,x+Math.cos(t)*r,y+s*r*EL,w,h)}},
 /* 金の梁 */
 beam(g,q,w){const go=(c,k,d)=>{g.beginPath();g.moveTo(q[0][0]+d,q[0][1]);q.length>2?g.quadraticCurveTo(q[1][0]+d,q[1][1],q[2][0]+d,q[2][1]):g.lineTo(q[1][0]+d,q[1][1]);g.strokeStyle=c;g.lineWidth=k;g.stroke()};g.save();g.lineCap="butt";const l=g.lineWidth;go(LINE,w+l*1.8,0);go(GOLD3,w,0);go(GOLD,w*.68,-w*.14);go(GOLD2,w*.2,-w*.28);g.restore()},
 /* 火皿の柱 */
 lamp(g,x,y,h){const w=.36;this.pg(g,[[x-w*.62,y+.03],[x-w*.4,y-h*.82],[x+w*.05,y-h*.8],[x+w*.05,y+.12]],GOLD);this.pg(g,[[x+w*.05,y+.12],[x+w*.05,y-h*.8],[x+w*.4,y-h*.82],[x+w*.62,y+.03]],GOLD3);this.pg(g,[[x-w*.62,y+.03],[x-w*.4,y-h*.82],[x+w*.4,y-h*.82],[x+w*.62,y+.03],[x+w*.05,y+.12]],0,1);this.pg(g,[[x-w*.5,y-h*.42],[x+w*.05,y-h*.37],[x+w*.05,y-h*.26],[x-w*.54,y-h*.32]],GOLD2);
  this.pg(g,[[x-w*.42,y-h*.8],[x-w*.68,y-h],[x+w*.68,y-h],[x+w*.42,y-h*.8]],shade(GOLD,.85),1);this.el(g,x,y-h,w*.7,GOLD2,1);this.el(g,x,y-h,w*.5,LAVA2);this.el(g,x-w*.04,y-h+.01,w*.32,EMBER)},
 castle(g){
  for(const[r,a]of g.flat?[[2.95,1]]:[[3.15,.25],[2.98,.3],[2.8,.35]]){g.save();g.globalAlpha=a;this.el(g,0,.12,r,"#2c2938");g.restore()}
  /* いちばん外の壁と、中の溶岩 */
  this.wall(g,0,.2,2.52,2.42,.46,STONE,18);this.band(g,0,-.26,2.46,.13,STEEL);this.el(g,0,-.24,2.18,DARK,1);g.save();g.beginPath();g.ellipse(0,-.24,2.18,2.18*EL,0,0,7);g.clip();this.el(g,0,-.08,2.16,LAVA);
  [[1.75,.05,.42],[1.35,.62,.4],[.5,.98,.34],[-.7,.92,.38],[-1.62,.36,.36],[-1.86,-.2,.26],[1.92,-.42,.26]].forEach(q=>{g.beginPath();g.ellipse(q[0],q[1],q[2],q[2]*.34,q[0]*-.45,0,7);g.fillStyle=LAVA2;g.fill();g.beginPath();g.ellipse(q[0]-.04,q[1]+.01,q[2]*.55,q[2]*.13,q[0]*-.45,0,7);g.fillStyle=EMBER;g.fill()});g.restore();
  this.teeth(g,0,-.26,2.34,12,.34,.26,false);[[-1.72,-.86],[1.72,-.86]].forEach(q=>this.lamp(g,q[0],q[1]+.1,.92));
  /* 二段目と三段目 */
  this.wall(g,0,-.02,1.78,1.7,.42,STONE,14);this.band(g,0,-.44,1.74,.11,STEEL);this.el(g,0,-.43,1.5,shade(STEEL,.78));this.wall(g,0,-.42,1.36,1.28,.34,STONE2,12);this.band(g,0,-.76,1.32,.1,STEEL);this.el(g,0,-.75,1.1,DARK);
  /* まん中の塔 */
  this.beam(g,[[-1.62,-1.42],[-.7,-1.72]],.14);this.beam(g,[[1.62,-1.42],[.7,-1.72]],.14);
  this.wall(g,0,-.72,.92,.84,.52,STONE2,10);this.band(g,0,-1.24,.88,.08,STEEL);this.wall(g,0,-1.24,.82,.7,.42,STONE,10);this.band(g,0,-1.66,.74,.08,STEEL);
  [[-.52,-.5],[-.18,-.36],[.18,-.36],[.52,-.5]].forEach(q=>[[0,.22],[.47,.18]].forEach(v=>{const y=q[1]-v[0]-.26,x=q[0]*(1-v[0]*.25);this.pg(g,[[x-.065,y],[x-.065,y-v[1]],[x+.065,y-v[1]],[x+.065,y]],DARK);this.pg(g,[[x-.035,y],[x-.035,y-v[1]*.6],[x+.035,y-v[1]*.6],[x+.035,y]],EMBER)}));
  {const p=()=>{g.beginPath();g.moveTo(-.68,-1.64);g.bezierCurveTo(-.66,-2.12,-.34,-2.36,0,-2.4);g.bezierCurveTo(.34,-2.36,.66,-2.12,.68,-1.64);g.ellipse(0,-1.64,.68,.68*EL,0,0,Math.PI)};p();g.fillStyle=shade(STEEL,1.12);g.fill();g.save();g.clip();g.fillStyle=shade(STEEL,.78);g.beginPath();g.ellipse(.62,-1.8,.5,.95,.15,0,7);g.fill();g.restore();p();g.stroke()}
  [[-1.12,-.92],[-.66,-.42],[0,-.2],[.66,-.42],[1.12,-.92]].forEach(q=>this.beam(g,[[q[0]*.2,-2.38],[q[0]*.92,-1.95],[q[0],q[1]]],.13));
  g.beginPath();g.ellipse(0,-.72,1.1,1.1*EL,0,.12,Math.PI-.12);g.save();g.lineWidth=.12;g.strokeStyle=GOLD3;g.stroke();g.lineWidth=.07;g.strokeStyle=GOLD;g.stroke();g.restore();
  /* 太陽 */
  {const y=-2.62,q=[];for(let i=0;i<10;i++){const t=i*Math.PI/5,o=(d,r)=>q.push([Math.sin(t+d)*r,y-Math.cos(t+d)*r*.86]);o(-.26,.33);o(-.06,.46);o(.12,i%2?.58:.7);o(.16,.45);o(.26,.33)}this.pg(g,q.map(p=>[p[0]+.03,p[1]+.05]),GOLD3,1);this.pg(g,q,GOLD,1);[[.3,GOLD2],[.21,LAVA2],[.15,EMBER],[.07,EMBER2]].forEach(e=>{g.beginPath();g.ellipse(0,y,e[0],e[0]*.86,0,0,7);g.fillStyle=e[1];g.fill()})}
  this.teeth(g,0,-.26,2.36,12,.36,.28,true);[[-1.5,.82],[1.5,.82]].forEach(q=>this.lamp(g,q[0],q[1],.98))},
 /* 砲台：まるい台と大砲。d は筒の向き（1 右上, -1 左上, 0 まっすぐ上） */
 gun(g,d){for(const[r,a]of g.flat?[[.86,1]]:[[.98,.25],[.86,.4]]){g.save();g.globalAlpha=a;this.el(g,0,.08,r,"#2c2938");g.restore()}
  this.wall(g,0,.1,.74,.68,.28,STONE,10);this.band(g,0,-.18,.71,.08,STEEL);this.el(g,0,-.17,.54,DARK);this.teeth(g,0,-.18,.66,g.flat?5:8,.19,.14,false);
  const c=g.flat?"#6a6a8c":"#565672",ax=d*.86,ay=d?-.52:-1,L=.78,nx=-ay,ny=ax,x0=-ax*.24,y0=-.34-ay*.1,x1=x0+ax*L,y1=y0+ay*L;
  this.pg(g,[[-.36,-.12],[-.24,-.5],[.24,-.5],[.36,-.12],[0,.02]],shade(c,.72),1);
  const br=(k0,k1,w0,w1,f)=>{const m=(k,w)=>[x0+(x1-x0)*k+nx*w,y0+(y1-y0)*k+ny*w];this.pg(g,[m(k0,-w0),m(k1,-w1),m(k1,w1),m(k0,w0)],f,1)},up=d>=0?-1:1;
  br(-.12,.95,g.flat?.23:.2,g.flat?.19:.145,c);{const m=(k,w)=>[x0+(x1-x0)*k+nx*w*up,y0+(y1-y0)*k+ny*w*up];this.pg(g,[m(0,.17),m(.95,.12),m(.95,.05),m(0,.07)],shade(c,1.45))}br(.12,.24,.215,.21,GOLD);br(.88,1.02,.185,.185,shade(c,1.2));
  this.pg(g,[[-.4,-.08],[-.3,-.42],[-.14,-.42],[-.08,-.02]],shade(STEEL,1.05),1);this.pg(g,[[.4,-.08],[.3,-.42],[.14,-.42],[.08,-.02]],shade(STEEL,.72),1);
  if(!g.flat)this.teeth(g,0,-.18,.67,8,.2,.15,true);this.pg(g,[[-.06,.44],[-.06,.3],[.06,.3],[.06,.44]],EMBER)},
 gunR(g){this.gun(g,1)},gunL(g){this.gun(g,-1)},gunU(g){this.gun(g,0)}};
const at0=(x,y,k)=>{cx.save();cx.translate(x,y);cx.scale(zoom,zoom);cx.lineWidth=.036;cx.strokeStyle=LINE;cx.lineJoin=cx.lineCap="round";ART2[k](cx);cx.restore()};
function castle(){const z=zoom;poly(quad(-IN,-IN,IN*2),"#5d5975","#e8695c",Math.max(1,z*.07));
 /* 地面のまだら */
 [[-1.9,.9,.5],[1.7,-2.2,.42],[2.2,.7,.38],[-.9,2.1,.46],[-2.3,-1.3,.44],[.4,-2.5,.36]].forEach(q=>{const p=P(q[0],q[1]);cx.beginPath();cx.ellipse(p[0],p[1],z*q[2]*1.5,z*q[2]*.6,.12,0,7);cx.fillStyle="rgba(128,122,152,.4)";cx.fill()});
 eachArt((x,y,k)=>at0(x,y,k))}
/* 奥から順に：北、城、西、東、南 */
function eachArt(f){const t=TUR().map(q=>P(q[0],q[1])),o=P(0,0);f(...t[0],"gunU");f(o[0],o[1]+zoom*.36,"castle");f(...t[3],"gunR");f(...t[1],"gunL");f(...t[2],"gunU")}
/* 地球儀と、そのバフ範囲 */
const gsize=()=>pix?zoom*1.5:zoom*1.3;
function globe(x,y,l){const w=gsize(),s=cx.imageSmoothingEnabled;cx.imageSmoothingEnabled=false;cx.drawImage(globeArt(l),x-w/2,y-w*.72,w,w);cx.imageSmoothingEnabled=s;const f=Math.max(8,zoom*.42);tag(l,x+w*.42,y+w*.1,f)}
const zone=n=>{const r=reach(n);return quad(SLOT[n][0]-r,SLOT[n][1]-r,r*2+1).map(p=>[p[0],p[1]-H0()])};
const zones=()=>[...B.keys()].filter(n=>show.gl||n===sel);
function tag(t,x,y,f){const F=pix?PF:TEXT;cx.font=`${pix?400:700} ${f}px ${F}`;cx.textAlign="center";cx.textBaseline="middle";cx.lineJoin="round";cx.lineWidth=f*.28;cx.strokeStyle="#1d2a52";cx.strokeText(t,x,y);cx.fillStyle="#fff";cx.fillText(t,x,y)}
/* 枠の中の文字。1〜3行のうち、いちばん大きく書ける分け方にする */
function word(t,x,y,c){const F=pix?PF:TEXT,b=pix?400:700,ch=[...t],R=zoom;cx.font=`${b} 20px ${F}`;let L=[t],fs=0;
 for(let n=1;n<=3&&n<=ch.length;n++){const q=Math.ceil(ch.length/n),l=[];for(let i=0;i<ch.length;i+=q)l.push(ch.slice(i,i+q).join(""));const w=Math.max(...l.map(s=>cx.measureText(s).width))/20,f=(n>1?1.04:1.1)*2*R/(w+l.length*1.06/TILT);if(f>fs*1.04){fs=f;L=l}}
 fs=Math.min(fs,zoom*.62);if(fs<3)return;cx.font=`${b} ${fs}px ${F}`;cx.textAlign="center";cx.textBaseline="middle";cx.fillStyle=c;L.forEach((s,i)=>{const Y=y+(i-(L.length-1)/2)*fs*1.06+fs*.04;cx.fillText(s,x,Y);if(pix){cx.strokeStyle=c;cx.lineWidth=fs*.035;cx.strokeText(s,x,Y)}})}
const redP=()=>quad(-RED,-RED,RED*2);
function paint(w,h){const pre=drag&&drag.paint?new Set(rect()):null;
 pix?pixPaint(w,h,pre):nice(w,h,pre);
 const h0=H0();
 if(!pix)zones().forEach(n=>{const Q=zone(n);poly(Q,"rgba(255,226,92,.13)","#1d2a52",Math.max(3,zoom*.2));poly(Q,null,"#ffe25c",Math.max(1.6,zoom*.1))});
 ORD.forEach(n=>{const[i,j]=SLOT[n],l=look(n,pre),m=P(i+.5,j+.5),y=m[1]-(l?h0:0),nm=show.nm&&N.get(n),dim=seek&&!seek.has(n);cx.globalAlpha=dim?.3:1;
  if(B.has(n)){globe(m[0],y,B.get(n));if(nm)tag(nm,m[0],y+zoom*.62,Math.max(7,zoom*.38))}else if(nm)word(nm,m[0],y,l?"#1c2136":"#fff");else if(show.no&&!(show.near&&near(n)<=3)&&(l||ring(n)<=RED-IN)){const f=zoom*.44;if(f>4.5){cx.font=`${pix?400:500} ${f}px ${pix?PF:TEXT}`;cx.textAlign="center";cx.textBaseline="middle";cx.fillStyle=l?"rgba(28,33,54,.62)":"rgba(255,255,255,.72)";cx.fillText(n,m[0],y)}}
  if(show.near&&near(n)<=3){const k=near(n),c=NEARC[k-1],s=SEC.get(n),has=nm||B.has(n),f=Math.max(7,zoom*(has?.36:.46));poly(quad(i+.08,j+.08,.84).map(p=>[p[0],p[1]-(l?h0:0)]),l||has?null:c+"66",c,Math.max(1.5,zoom*.1));
   const r=_t("{0}位",k),yy=has?y-zoom*.42:y;if(s&&!has){tag(r,m[0],yy-zoom*.2,f*.72);tag(_t("{0}秒",s),m[0],yy+zoom*.17,f*.86)}else tag(s?_t("{0}秒",s):r,m[0],yy,f)}});cx.globalAlpha=1;
 names();
 if(show.al&&!seek)A.forEach((a,k)=>{const n=heart(k);if(!n||!a.n)return;const[i,j]=SLOT[n],m=P(i+.5,j+.5),f=Math.max(11,zoom*.78),F=pix?PF:TEXT,t=(a.e?"⚔ ":"")+a.n;cx.font=`${pix?400:700} ${f}px ${F}`;const W1=cx.measureText(t).width+f*1.1,y=m[1]-h0;
  cx.beginPath();pix?cx.rect(m[0]-W1/2,y-f*.8,W1,f*1.6):cx.roundRect(m[0]-W1/2,y-f*.8,W1,f*1.6,f*.8);cx.fillStyle=a.e?"rgba(122,24,32,.93)":"rgba(22,30,58,.92)";cx.fill();cx.strokeStyle=a.c;cx.lineWidth=Math.max(1.5,f*.13);cx.stroke();cx.fillStyle="#fff";cx.textAlign="center";cx.textBaseline="middle";cx.fillText(t,m[0],y+f*.05)})}
function names(){const z=zoom;TUR().forEach(t=>{const p=P(t[0],t[1]);tag(t[2],p[0],p[1]+z*.42,z*.56)});const p=P(0,0);tag(_t("太陽城"),p[0],p[1]+z*2.1,z*.62)}
/* 同盟名を出す枠：いちばん大きなかたまりの、まん中に近い枠。となりの枠とも離れるように城の外がわ寄り */
function heart(k){const L=new Set([...C].filter(e=>e[1]===k).map(e=>e[0]));let best=[];while(L.size){const q=[L.values().next().value],g=[];L.delete(q[0]);while(q.length){const n=q.pop(),[i,j]=SLOT[n];g.push(n);[[1,0],[-1,0],[0,1],[0,-1]].forEach(d=>{const m=NUM.get((i+d[0])+","+(j+d[1]));if(m&&L.delete(m))q.push(m)})}if(g.length>best.length)best=g}
 if(!best.length)return 0;const c=[0,1].map(d=>best.reduce((s,n)=>s+SLOT[n][d],0)/best.length);return best.reduce((b,n)=>{const d=Math.hypot(SLOT[n][0]-c[0],SLOT[n][1]-c[1]);return d<b[1]?[n,d]:b},[0,1e9])[0]}
function nice(w,h,pre){const g=cx.createLinearGradient(0,0,0,h);g.addColorStop(0,"#5f5c7a");g.addColorStop(1,"#716e8c");cx.fillStyle=g;cx.fillRect(0,0,w,h);
 /* 雪のまだら */
 for(let k=0;k<46;k++){const a=((k*37)%97)/97*30-15,b=((k*61)%89)/89*30-15,p=P(a,b),r=zoom*(.5+(k*29%17)/14);cx.beginPath();cx.ellipse(p[0],p[1],r*1.5,r*.55,(k%5-2)*.12,0,7);cx.fillStyle=k%3?"rgba(150,146,178,.22)":"rgba(52,48,70,.16)";cx.fill()}
 cx.strokeStyle="rgba(225,235,255,.2)";cx.lineWidth=.8;cx.beginPath();for(let i=-LIM;i<=LIM;i++){cx.moveTo(...P(i,-LIM));cx.lineTo(...P(i,LIM));cx.moveTo(...P(-LIM,i));cx.lineTo(...P(LIM,i))}cx.stroke();
 if(show.red){poly(redP(),"rgba(140,42,52,.42)");cx.strokeStyle="rgba(255,120,110,.42)";cx.beginPath();for(let i=-RED;i<=RED;i++){cx.moveTo(...P(i,-RED));cx.lineTo(...P(i,RED));cx.moveTo(...P(-RED,i));cx.lineTo(...P(RED,i))}cx.stroke()}
 const one=n=>{const l=look(n,pre),[i,j]=SLOT[n],on=n===sel||(seek&&seek.has(n));if(!l){if(on)poly(quad(i,j,1),"rgba(255,255,255,.25)","#fff",Math.max(2,zoom*.1));return}
  cx.globalAlpha=pre&&pre.has(n)?.8:seek&&!on?.3:1;const h0=H0(),Q=quad(i+.03,j+.03,.94),T=Q.map(p=>[p[0],p[1]-h0]),c=l[0];poly([Q[3],Q[0],T[0],T[3]],shade(c,.66));poly([Q[0],Q[1],T[1],T[0]],shade(c,.54));
  poly(T,shade(c,.9),"rgba(38,34,56,.42)",Math.max(.6,zoom*.035));poly([T[3],T[2],mid(T)],shade(c,.96));
  if(l[1]){cx.save();cx.beginPath();T.forEach((p,k)=>k?cx.lineTo(...p):cx.moveTo(...p));cx.clip();cx.strokeStyle="rgba(120,16,28,.2)";cx.lineWidth=zoom*.13;cx.beginPath();for(let k=-2;k<=2;k++){const m=mid(T);cx.moveTo(m[0]+k*zoom*.4-zoom,m[1]+zoom);cx.lineTo(m[0]+k*zoom*.4+zoom,m[1]-zoom)}cx.stroke();cx.restore()}
  if(on)poly(T,null,"#16213f",Math.max(2.2,zoom*.11));cx.globalAlpha=1};
 const back=ORD.filter(n=>SLOT[n][0]+SLOT[n][1]>=-1);back.forEach(one);castle();ORD.slice(back.length).forEach(one);
 if(show.red)poly(redP(),null,"#ff5a52",Math.max(2,zoom*.12))}

/* ---------- ドット絵 ----------
   小さなキャンバスに1ドットずつ描いて、にじませずに拡大する。文字は拡大したあとで書く */
const off=document.createElement("canvas"),oc=off.getContext("2d"),dot=(x,y,c)=>{cx.fillStyle=c;cx.fillRect(x,y,1,1)};
function pfill(Q,c){cx.fillStyle=c;const Y=Q.map(p=>p[1]),a=Math.max(0,Math.ceil(Math.min(...Y)-.5)),b=Math.min(off.height,Math.floor(Math.max(...Y)-.5)+1);
 for(let y=a;y<b;y++){const t=y+.5;let l=1e9,r=-1e9;Q.forEach((p,i)=>{const q=Q[(i+1)%4];if((p[1]<=t)!==(q[1]<=t)){const x=p[0]+(q[0]-p[0])*(t-p[1])/(q[1]-p[1]);l=Math.min(l,x);r=Math.max(r,x)}});l=Math.round(l);r=Math.round(r);if(r>l)cx.fillRect(l,y,r-l,1)}}
function pline(p,q,c){cx.fillStyle=c;const x=Math.round(p[0]),y=Math.round(p[1]),dx=Math.round(q[0])-x,dy=Math.round(q[1])-y,n=Math.max(Math.abs(dx),Math.abs(dy))||1;for(let i=0;i<=n;i++)cx.fillRect(x+Math.round(dx*i/n),y+Math.round(dy*i/n),1,1)}
const pring=(Q,c)=>Q.forEach((p,i)=>pline(p,Q[(i+1)%4],c));
/* ドット絵のお城：同じ絵を小さく描いて、決まった色だけにそろえる */
const DOTS={},PALS=[LINE,"#d0c0ba",STONE,"#8d7f85","#665b6a",STEEL,"#9a9cb8","#4c4d66",DARK,"#2c2938",GOLD,GOLD2,GOLD3,LAVA,LAVA2,EMBER,EMBER2].map(rgb);
function dots(k){if(DOTS[k])return DOTS[k];const S=72,m=8,b=document.createElement("canvas"),g=b.getContext("2d",{willReadFrequently:true}),c=document.createElement("canvas"),o=c.getContext("2d");b.width=b.height=S*m;c.width=c.height=S;
 g.scale(m,m);g.translate(36,46);g.scale(Z0,Z0);g.lineWidth=.05;g.flat=true;g.strokeStyle=LINE;g.lineJoin=g.lineCap="round";ART2[k](g);const a=g.getImageData(0,0,S*m,S*m).data;
 /* 1ドットぶんの中で、いちばん多い色を使う。線は細いので、少なめでも線にする */
 for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=PALS.map(()=>0);let on=0;for(let v=1;v<m;v+=2)for(let u=1;u<m;u+=2){const i=((y*m+v)*S*m+x*m+u)*4;if(a[i+3]<128)continue;on++;let q=0,e=1e9;PALS.forEach((p,j)=>{const d=(a[i]-p[0])**2+(a[i+1]-p[1])**2+(a[i+2]-p[2])**2;if(d<e){e=d;q=j}});n[q]++}
  if(on>=8){const j=n[0]>=7?0:n.indexOf(Math.max(...n.slice(1)),1);o.fillStyle=`rgb(${PALS[j].join()})`;o.fillRect(x,y,1,1)}}
 return DOTS[k]=c}
function pcastle(){const Q=quad(-IN,-IN,IN*2);pfill(Q,"#5d5975");for(let i=-IN;i<IN;i++)for(let j=-IN;j<IN;j++)if((i+j)&1)pfill(quad(i,j,1),"#65617f");pring(Q,"#ff7b6b");
 eachArt((x,y,k)=>cx.drawImage(dots(k),Math.round(x)-36,Math.round(y)-46))}
function pixPaint(w,h,pre){const K=[cx,zoom,px,py],q=zoom/Z0,ox=Math.round(px/q),oy=Math.round(py/q);off.width=Math.ceil(w/q)+3;off.height=Math.ceil(h/q)+3;cx=oc;zoom=Z0;px=ox+1;py=oy+1;
 cx.fillStyle="#6c7aa8";cx.fillRect(0,0,off.width,off.height);
 const tile=(i,j)=>{const r=show.red&&Math.max(i,j,-1-i,-1-j)<RED,c=(i+j)&1;return r?(c?"#a5506a":"#99465f"):(c?"#7e8cba":"#7583b1")};
 for(let i=-LIM;i<LIM;i++)for(let j=-LIM;j<LIM;j++){pfill(quad(i,j,1),tile(i,j));const n=((i*73856093)^(j*19349663))>>>0,m=P(i+.2+(n%5)/8,j+.2+(n%7)/11).map(Math.round);if(n%3===0){dot(m[0],m[1],"#b9c5e6");dot(m[0]+1,m[1],"#b9c5e6")}}
 const h0=Math.round(H0()),one=n=>{const l=look(n,pre),[i,j]=SLOT[n],on=n===sel||(seek&&seek.has(n)),Q=quad(i,j,1).map(p=>p.map(Math.round));if(!l){if(on)pring(Q,"#fff");return}
  cx.globalAlpha=pre&&pre.has(n)?.8:seek&&!on?.3:1;const T=Q.map(p=>[p[0],p[1]-h0]),c=l[0];pfill([Q[3],Q[0],T[0],T[3]],shade(c,.72));pfill([Q[0],Q[1],T[1],T[0]],shade(c,.56));pfill(T,c);
  if(l[1])for(let y=T[2][1]+2;y<T[0][1]-1;y++){const m=mid(T),r=(1-Math.abs(y-m[1])/(m[1]-T[2][1]))*Z0-2;for(let x=Math.ceil(m[0]-r);x<m[0]+r;x++)if((x+y)%5===0)dot(x,y,shade(c,.86))}
  pline([T[3][0]+2,T[3][1]+1],[T[2][0],T[2][1]+1],shade(c,1.18));pline([T[2][0],T[2][1]+1],[T[1][0]-2,T[1][1]+1],shade(c,1.18));
  const e=on?"#fff":INK;pring(T,e);pline(T[3],Q[3],e);pline(Q[3],Q[0],e);pline(Q[0],Q[1],e);pline(Q[1],T[1],e);cx.globalAlpha=1};
 const back=ORD.filter(n=>SLOT[n][0]+SLOT[n][1]>=-1);back.forEach(one);
 pcastle();
 ORD.slice(back.length).forEach(one);
 if(show.red){const R=redP();pring(R,"#ff5a52");pring(R.map((p,i)=>[p[0]+[0,1,0,-1][i],p[1]+[1,0,-1,0][i]]),"#ff5a52")}
 zones().forEach(n=>{const Z=zone(n).map(p=>p.map(Math.round));pring(Z.map((p,i)=>[p[0]+[0,1,0,-1][i],p[1]+[1,0,-1,0][i]]),INK);pring(Z,"#ffe25c");pring(Z.map((p,i)=>[p[0]+[0,-1,0,1][i],p[1]+[-1,0,1,0][i]]),"#ffe25c")});
 [cx,zoom,px,py]=K;cx.imageSmoothingEnabled=false;cx.drawImage(off,px-ox*q-q,py-oy*q-q,off.width*q,off.height*q);cx.imageSmoothingEnabled=true}

function draw(){if(!ready||raf)return;raf=requestAnimationFrame(()=>{raf=0;paint(W,H)})}
/* 使っている枠とレッドゾーンが全部入るように合わせる */
function fit(w,h,top,bot,pad){const L=[...C.keys(),...N.keys(),...B.keys()].map(ring),r=Math.max(RED-IN,...L)+IN+.4;zoom=Math.min((w-pad*2)/(r*4),(h-top-bot)/(r*4*TILT));if(pix){const k=cx.getTransform().a/Z0,n=Math.floor(zoom*k);if(n>=2)zoom=n/k}px=w/2;py=top+(h-top-bot)/2}
const refit=()=>{fit(W,H,64,92,8);draw()};
function size(){const r=cv.getBoundingClientRect();if(!r.width)return;const k=Math.min(3,devicePixelRatio||1);px+=(r.width-W)/2;py+=(r.height-H)/2;W=r.width;H=r.height;cv.width=W*k;cv.height=H*k;cx.setTransform(k,0,0,k,0,0)}

/* ---------- 操作 ---------- */
const where=e=>{const r=cv.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top]},pts=new Map();let pinch=null;
function zoomAt(k,X,Y){const z=Math.max(6,Math.min(90,zoom*k));k=z/zoom;px=X-(X-px)*k;py=Y-(Y-py)*k;zoom=z;draw()}
cv.addEventListener("pointerdown",e=>{if(e.button)return;cv.setPointerCapture(e.pointerId);const p=where(e);pts.set(e.pointerId,p);
 if(pts.size===2){drag=null;const[a,b]=[...pts.values()];pinch={d:Math.hypot(a[0]-b[0],a[1]-b[1]),x:(a[0]+b[0])/2,y:(a[1]+b[1])/2};draw();return}
 const s=at(...p);drag={p,l:p,moved:false,paint:tool!=="hand"&&tool!=="globe",a:s.map(clampS),b:s.map(clampS),out:s.some(v=>v!==clampS(v))};draw()});
cv.addEventListener("pointermove",e=>{if(!pts.has(e.pointerId))return;const p=where(e);pts.set(e.pointerId,p);
 if(pinch&&pts.size===2){const[a,b]=[...pts.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]),x=(a[0]+b[0])/2,y=(a[1]+b[1])/2;px+=x-pinch.x;py+=y-pinch.y;zoomAt(d/Math.max(1,pinch.d),x,y);pinch={d,x,y};return}
 if(!drag)return;if(!drag.moved&&Math.hypot(p[0]-drag.p[0],p[1]-drag.p[1])<(e.pointerType==="mouse"?4:9))return;drag.moved=true;
 if(drag.paint)drag.b=at(...p).map(clampS);else{px+=p[0]-drag.l[0];py+=p[1]-drag.l[1]}drag.l=p;draw()});
function up(e,no){if(!pts.delete(e.pointerId))return;if(pinch){if(!pts.size)pinch=null;drag=null;return}const d=drag;if(!d||no){drag=null;draw();return}
 if(d.paint){const L=d.out&&!d.moved?[]:rect();drag=null;if(L.length)put(L,tool);else draw();return}
 drag=null;if(!d.moved){const n=numAt(at(...d.p));if(tool==="globe"){if(n){sel=n;setL(B.get(n)===lastL?0:lastL)}return}if(seek){seek=null;$("csFind").value=""}sel=n===sel?0:n;panel()}draw()}
cv.addEventListener("pointerup",e=>up(e));cv.addEventListener("pointercancel",e=>up(e,true));
cv.addEventListener("wheel",e=>{if(!e.ctrlKey&&document.activeElement!==cv)return;e.preventDefault();zoomAt(Math.exp(-e.deltaY*(e.ctrlKey?.01:.0015)),...where(e))},{passive:false});
cv.addEventListener("keydown",e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"){e.preventDefault();e.shiftKey?step(redo,undo):step(undo,redo);return}
 const D={ArrowUp:[1,1],ArrowDown:[-1,-1],ArrowLeft:[-1,1],ArrowRight:[1,-1]}[e.key];if(!D||!sel)return;e.preventDefault();const n=NUM.get((SLOT[sel][0]+D[0])+","+(SLOT[sel][1]+D[1]));if(n){sel=n;panel();draw()}});
function put(L,t){mark();L.forEach(n=>{if(t==="del"){C.delete(n);N.delete(n);B.delete(n)}else C.set(n,t)});seek=null;changed();allies()}

/* えらんだ枠を、そのレベルの地球儀にする（0 なら外す） */
function setL(l){if(l)lastL=l;if(sel){mark();l?B.set(sel,l):B.delete(sel);changed();tools()}else{panel();tools()}}

/* ---------- まわりのパネル ---------- */
let mt;function msg(s){$("csMsg").textContent=s;clearTimeout(mt);mt=setTimeout(()=>$("csMsg").textContent="",3500)}
const el=(t,o,...k)=>{const e=Object.assign(document.createElement(t),o);e.append(...k);return e};
function tools(){const b=$("csTools");b.textContent="";const add=(t,n,ic)=>{const x=el("button",{type:"button",onclick:()=>{tool=t;sel=0;tools();panel();draw()}},ic,el("span",{textContent:n}));x.setAttribute("aria-pressed",tool===t);b.append(x)};
 const svg=p=>{const s=el("i",{className:"cs-ic"});s.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${p}</svg>`;return s};
 add("hand",_t("見る・えらぶ"),svg('<path d="M6 3.5l12.5 9.2-6 .9 3.4 6.2-2.5 1.3-3.3-6.3L6 19z"/>'));
 A.forEach((a,i)=>{const s=el("i",{className:"cs-sw"+(a.e?" foe":"")});s.style.setProperty("--c",a.c);add(i,a.n||_t("名前なし"),s)});
 {const c=document.createElement("canvas");c.width=c.height=54;c.className="cs-gl";const g=c.getContext("2d");g.imageSmoothingEnabled=false;g.drawImage(globeArt(lastL),0,0,54,54);add("globe",_t("地球儀")+" "+lastL,c)}
 add("del",_t("消しゴム"),svg('<path d="M9 19.5h10M5 14.5l8.5-9 5.5 5-8.3 9H9z"/>'))}
const cnt=k=>[...C.values()].filter(v=>v===k).length;
function opts(s,first){const v=s.value;s.textContent="";if(first)s.append(el("option",{value:"-1",textContent:first}));A.forEach((a,i)=>s.append(el("option",{value:i,textContent:a.n||_t("名前なし")})));if([...s.options].some(o=>o.value===v))s.value=v}
function allies(){const b=$("csAl");b.textContent="";A.forEach((a,i)=>{
  const c=el("input",{type:"color",value:a.c}),n=el("input",{className:"fld",value:a.n,maxLength:12,placeholder:_t("同盟名")}),s=el("select",{className:"fld"},el("option",{value:"0",textContent:_t("味方")}),el("option",{value:"1",textContent:_t("相手")})),x=el("button",{type:"button",className:"cs-x",textContent:"×"});
  c.setAttribute("aria-label",_t("色"));n.setAttribute("aria-label",_t("同盟名"));s.setAttribute("aria-label",_t("味方か相手か"));x.setAttribute("aria-label",_t("この同盟を消す"));s.value=a.e;
  c.onfocus=n.onfocus=mark;c.oninput=()=>{a.c=c.value;store();tools();draw()};n.oninput=()=>{a.n=n.value;store();tools();panel();draw()};
  s.onchange=()=>{mark();a.e=+s.value;if(a.e&&PAL.includes(a.c))a.c=FOE;changed(true)};
  x.onclick=()=>{mark();A.splice(i,1);C=new Map([...C].filter(e=>e[1]!==i).map(e=>[e[0],e[1]>i?e[1]-1:e[1]]));tool="hand";changed(true)};x.disabled=A.length<2;
  b.append(el("div",{className:"cs-al"},c,n,s,el("small",{textContent:_t("{0}枠",cnt(i))}),x))});
 $("csAdd").disabled=A.length>=MAXA;opts($("csQa"));opts($("csBa"))}
function panel(){const c=C.size;$("csStat").textContent=_t("ぬった枠 {0}・名前 {1}",c,N.size)+(B.size?"・"+_t("地球儀")+" "+B.size:"");$("csUndo").disabled=!undo.length;$("csRedo").disabled=!redo.length;
 $("csNor").setAttribute("aria-pressed",!pix);$("csPix").setAttribute("aria-pressed",pix);
 [["csRed","red"],["csSa","al"],["csSn","nm"],["csSo","no"],["csSg","gl"],["csNr","near"]].forEach(([i,k])=>$(i).checked=show[k]);
 $("csSel").hidden=!sel;$("csNone").hidden=!!sel;
 if(sel){const q=xy(sel);$("csSelT").textContent=_t("{0}番",sel);$("csInfo").textContent=(ring(sel)<=RED-IN?_t("レッドゾーンの{0}周目",ring(sel)):_t("レッドゾーンの外"))+" ／ X:"+q[0]+" Y:"+q[1];opts($("csSelA"),_t("どこでもない"));$("csSelA").value=C.has(sel)?C.get(sel):-1;if(document.activeElement!==$("csName"))$("csName").value=N.get(sel)||"";
  const l=B.get(sel),b=buffed(sel),I=[];if(l){const w=reach(sel)*2+1;I.push(_t("バフ範囲 {0}×{0}枠（{1}×{1}マス）",w,w*2),_t("範囲に入っている同じ同盟の枠 {0}",SLOT.filter((_,n)=>n&&inG(sel,n)).length))}
  if(b)I.push(_t("地球儀Lv{0}のバフが届いている：防衛+{1}%・訓練+{2}%・採集+{3}%",b,GL[b].d,GL[b].t,GL[b].g));$("csGn").textContent=I.join(" ／ ");
  document.querySelectorAll("#csGl button").forEach((e,i)=>e.setAttribute("aria-pressed",i===(l||0)))}
 if(sel)$("csNear").textContent=_t("王城までの近さ {0}位（直線で{1}マス）",near(sel),dist(sel).toFixed(1))+(SEC.has(sel)?" ／ "+_t("実測 {0}秒（ペットなし）",SEC.get(sel)):"");
 document.querySelectorAll("#csGt button").forEach((e,i)=>e.setAttribute("aria-pressed",i+1===(sel&&B.get(sel)||lastL)));
 members()}
const norm=t=>t.normalize("NFKC").toLowerCase().replace(/\s/g,"");
const calm=matchMedia("(prefers-reduced-motion:reduce)");
/* その枠を光らせて、画面のまん中に出す */
function go(n){seek=new Set([n]);sel=n;zoom=Math.max(zoom,Math.min(34,W/14));const[x,y]=SLOT[n];px=py=0;const m=P(x+.5,y+.5);px=W/2-m[0];py=(H-34)/2-m[1];panel();draw()}
function members(){const q=norm($("csFind").value),L=[...N.keys()].sort((a,b)=>a-b),M=q?L.filter(n=>norm(N.get(n)).includes(q)):L,b=$("csMem");b.textContent="";$("csWho").hidden=!L.length;
 M.forEach(n=>{const a=A[C.get(n)],i=el("i");i.style.background=a?a.c:"#dfe6f5";b.append(el("button",{type:"button",onclick:()=>{go(n);const r=cv.getBoundingClientRect();if(r.top<60||r.top>innerHeight*.6)window.scrollBy({top:r.top-90,behavior:calm.matches?"auto":"smooth"})}},i,n+" "+N.get(n)))});
 $("csNo").hidden=!!M.length;return M}
$("csFind").addEventListener("input",e=>{seek=null;const M=members();if(e.target.value.trim()){seek=new Set(M);sel=0;panel();refit()}draw()});
$("csName").addEventListener("focus",mark);$("csName").addEventListener("input",e=>{if(!sel)return;const v=e.target.value.slice(0,20);v.trim()?N.set(sel,v):N.delete(sel);store();members();draw()});
$("csName").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.isComposing)e.target.blur()});
$("csSelA").onchange=e=>{if(!sel)return;mark();const v=+e.target.value;v<0?C.delete(sel):C.set(sel,v);changed();allies()};
for(let l=0;l<=6;l++)$("csGl").append(el("button",{type:"button",textContent:l||_t("なし"),onclick:()=>setL(l)}));
GL.forEach((g,l)=>{if(g)$("csGt").append(el("tr",{},el("th",{},el("button",{type:"button",textContent:l,onclick:()=>setL(l)})),...[(g.r+1)+"×"+(g.r+1),g.n,"+"+g.d+"%","+"+g.t+"%","+"+g.g+"%"].map(t=>el("td",{textContent:t}))))});
for(let k=1;k<=3;k++){const L=SLOT.map((_,n)=>n).filter(n=>n&&near(n)===k);$("csNt").append(el("tr",{},el("th",{textContent:_t("{0}位",k)}),el("td",{textContent:_t("{0}マス",DS[k-1].toFixed(1))}),el("td",{},...L.map(n=>el("button",{type:"button",className:"cs-n",textContent:n+(SEC.has(n)?" ("+_t("{0}秒",SEC.get(n))+")":""),onclick:()=>go(n)})))))}
$("csAdd").onclick=()=>{mark();const u=new Set(A.map(a=>a.c));A.push({n:_t("同盟{0}",String.fromCharCode(64+A.length)),c:PAL.find(c=>!u.has(c))||PAL[0],e:0});tool=A.length-1;changed(true)};
$("csQ").onclick=()=>{const[lo,hi]=$("csQr").value.split("-").map(Number),f=SIDE[$("csQs").value],L=ORD.filter(n=>ring(n)>=lo&&ring(n)<=hi&&f(SLOT[n][0]+.5,SLOT[n][1]+.5));put(L,+$("csQa").value);msg(_t("{0}枠ぬったﾖ。「戻す」で前に戻れるﾈ",L.length))};
$("csFill").onclick=()=>{const L=$("csNames").value.split(/[\n\t]+/).map(s=>s.trim().slice(0,20)).filter(Boolean);if(!L.length){msg(_t("名前を1行に1人ずつ入れてﾈ"));return}
 const k=+$("csBa").value,S=[...C].filter(e=>e[1]===k&&!N.has(e[0])).map(e=>e[0]).sort((a,b)=>a-b),m=Math.min(S.length,L.length);if(m){mark();for(let i=0;i<m;i++)N.set(S[i],L[i]);$("csNames").value=L.slice(m).join("\n");changed()}
 msg(L.length>m?_t("{0}人入れたﾖ。枠が{1}つ足りないﾈ",m,L.length-m):_t("{0}人入れたﾖ",m))};
$("csUnname").onclick=()=>{mark();N.clear();changed();msg(_t("名前を消したﾖ。「戻す」で元に戻せるﾈ"))};
$("csClear").onclick=()=>{mark();C.clear();N.clear();B.clear();sel=0;changed(true);msg(_t("ぜんぶ消したﾖ。「戻す」で元に戻せるﾈ"))};
[["csRed","red"],["csSa","al"],["csSn","nm"],["csSo","no"],["csSg","gl"],["csNr","near"]].forEach(([i,k])=>$(i).onchange=e=>{show[k]=e.target.checked;store();draw()});
/* 座標を入れると、そのマスをふくむ枠を選んで光らせる */
["csX","csY"].forEach(id=>$(id).addEventListener("input",()=>{const v=["csX","csY"].map(k=>$(k).value),full=v.every(x=>/^\d{3,4}$/.test(x)),n=full?numAt(v.map(x=>Math.floor((x-MID)/2))):0;
 $("csXyNo").hidden=!full||!!n;seek=null;sel=n;if(n)go(n);else{panel();draw()}}));
$("csUndo").onclick=()=>step(undo,redo);$("csRedo").onclick=()=>step(redo,undo);
$("csIn").onclick=()=>zoomAt(1.3,W/2,H/2);$("csOutz").onclick=()=>zoomAt(1/1.3,W/2,H/2);$("csFit").onclick=refit;
function setPix(v){pix=v;TILT=v?.75:.707;if(v&&!$("csPf")){const l=document.createElement("link");l.id="csPf";l.rel="stylesheet";l.href="https://fonts.googleapis.com/css2?family=DotGothic16&display=swap";l.onload=()=>document.fonts.load(`20px "DotGothic16"`,"太陽城北東南西同盟相手鯖0123456789"+A.map(a=>a.n).join("")+[...N.values()].join("")).then(draw,()=>{});document.head.append(l)}}
[["csNor",false],["csPix",true]].forEach(([id,v])=>$(id).onclick=()=>{if(pix===v)return;setPix(v);store();panel();refit()});
$("csList").onclick=async()=>{const row=n=>{const q=xy(n);return _t("{0}番",n)+" "+N.get(n)+" X:"+q[0]+" Y:"+q[1]},L=[...N.keys()].sort((a,b)=>a-b);if(!L.length){msg(_t("名前の入った枠がまだないﾖ"));return}
 const t=[...A.map((a,i)=>["【"+a.n+"】",L.filter(n=>C.get(n)===i)]),["【"+_t("同盟なし")+"】",L.filter(n=>!C.has(n))]].filter(g=>g[1].length).map(g=>g[0]+"\n"+g[1].map(row).join("\n")).join("\n\n");
 try{await navigator.clipboard.writeText(t);msg(_t("{0}人ぶんのリストをコピーしたﾖ",L.length))}catch(e){window.prompt(_t("コピーしてね"),t)}};

/* ---------- 共有・保存 ---------- */
let url="",urlN=0;async function prep(){const n=++urlN;url="";const s=await enc(snap());if(n===urlN)url=location.origin+location.pathname+(EN?"?lang=en":"")+"#castle="+s}
$("csShare").onclick=async()=>{if(!url)await prep();$("csOutBox").hidden=$("csUrlW").hidden=false;$("csImgW").hidden=true;$("csUrl").value=url;
 try{await navigator.clipboard.writeText(url);msg(_t("リンクをコピーしたﾖ。開くと同じ配置が見られるﾈ"))}catch(e){$("csUrl").focus();$("csUrl").select();msg(_t("下のリンクを長押しして、全部コピーしてﾈ"))}};
$("csUrl").onclick=e=>e.target.select();
function listSaves(){const b=$("csSaves");b.textContent="";if(!saves.length)b.append(el("p",{className:"note",textContent:_t("まだ保存した配置はないﾖ。")}));
 saves.forEach((s,i)=>{const d=el("button",{type:"button",className:"pill ghost",textContent:_t("消す")});d.onclick=()=>{if(!d.dataset.ok){d.dataset.ok=1;d.textContent=_t("本当に消す？");setTimeout(()=>{delete d.dataset.ok;d.textContent=_t("消す")},4000);return}saves.splice(i,1);store();listSaves()};
  b.append(el("div",{className:"br-sv"},el("b",{textContent:s.n}),el("button",{type:"button",className:"pill ghost",textContent:_t("開く"),onclick:()=>{mark();if(unpack(s.d)){changed(true);refit();msg(_t("「{0}」を開いたﾖ",s.n))}}}),d))})}
const keepAs=(n,d)=>{saves=saves.filter(s=>s.n!==n);saves.unshift({n,d});saves=saves.slice(0,30);listSaves()};
$("csSave").onclick=()=>{const n=$("csSaveN").value.trim().slice(0,30)||_t("配置 {0}",new Date().toLocaleDateString(EN?"en-US":"ja-JP"));keepAs(n,pack());$("csSaveN").value="";store();msg(_t("「{0}」で保存したﾖ",n))};
let imgU="";const IOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||(/Mac/.test(navigator.userAgent)&&navigator.maxTouchPoints>1);
/* 画像：全体を1枚にして、下に同盟の色と枠の数をならべる */
$("csPng").onclick=async()=>{const K=[zoom,px,py,sel,cx.getTransform(),cv.width,cv.height,seek],w=1600,F=pix?PF:TEXT,U=A.map((a,i)=>[a,cnt(i)]).filter(u=>u[1]);sel=0;seek=null;
 cx.font=`700 30px ${F}`;let x=56,row=0;const pos=U.map(([a,n])=>{const t=(a.e?"⚔ ":"")+a.n+" "+n,l=cx.measureText(t).width+90;if(x+l>w-40){x=56;row++}const p=[x,row,t];x+=l;return p}),hh=170+w*.72+(row+1)*56+70;
 cv.width=w;cv.height=hh;cx.setTransform(1,0,0,1,0,0);fit(w,hh,170,(row+1)*56+80,40);paint(w,hh);
 cx.textBaseline="alphabetic";cx.textAlign="left";cx.fillStyle="#fff";cx.font=`700 46px ${F}`;cx.fillText(_t("王城まわりの配置"),56,98);cx.font=`500 24px ${F}`;cx.fillText(_t("ホワサバの犬ツール"),58,140);
 pos.forEach(([x,r,t],i)=>{const y=hh-(row+1)*56-40+r*56;cx.fillStyle=U[i][0].c;cx.fillRect(x,y,34,34);cx.strokeStyle="#fff";cx.lineWidth=2;cx.strokeRect(x,y,34,34);cx.fillStyle="#fff";cx.font=`700 30px ${F}`;cx.fillText(t,x+46,y+28)});
 cx.textAlign="right";cx.font=`500 20px ${F}`;cx.fillStyle="#fff";cx.fillText(_t("個人が作った非公式のツール"),w-48,hh-20);
 const bl=await new Promise(r=>cv.toBlob(r,"image/png"));cv.width=K[5];cv.height=K[6];cx.setTransform(K[4]);[zoom,px,py,sel]=K;seek=K[7];draw();
 if(!bl){msg(_t("画像を作れなかったﾖ"));return}
 if(imgU)URL.revokeObjectURL(imgU);imgU=URL.createObjectURL(bl);$("csImg").src=imgU;$("csOutBox").hidden=$("csImgW").hidden=false;$("csUrlW").hidden=true;const nm=_t("王城まわりの配置")+".png";
 if(!IOS){saveFile(nm,bl,"image/png");return}
 try{const f=new File([bl],nm,{type:"image/png"});if(navigator.canShare&&navigator.canShare({files:[f]}))await navigator.share({files:[f]})}catch(e){}
 msg(_t("下に画像を出したﾖ。長押しでも保存できるﾈ"))};
async function link(){const m=location.hash.match(/^#castle=([zj][\w-]+)$/);if(!m)return;history.replaceState(null,"",location.pathname+location.search+"#castle");
 const old=C.size||N.size||B.size?pack():null;try{if(!unpack(await dec(m[1])))throw 0;if(old&&JSON.stringify(old)!==snap())keepAs(_t("リンクを開く前の配置"),old);undo=[];redo=[];changed(true);refit();msg(_t("共有された配置を開いたﾖ"))}catch(e){msg(_t("このリンクは読めなかったﾖ"))}}
window.renderCastle=function(){
 if(!ready){let d=null;try{d=JSON.parse(localStorage.getItem(KEY))}catch(e){}
  if(d){if(Array.isArray(d.saves))saves=d.saves.filter(s=>s&&typeof s.n==="string"&&s.d);if(d.show)Object.keys(show).forEach(k=>show[k]=k==="near"?d.show[k]===true:d.show[k]!==false);if(d.pix)setPix(true);unpack(d.cur)}
  size();ready=true;listSaves();allies();tools();refit();new ResizeObserver(()=>{size();draw()}).observe(cv);if(document.fonts){document.fonts.ready.then(draw);document.fonts.addEventListener("loadingdone",draw)}}
 else size();
 panel();draw();prep();link()};
if(/^#castle(=|$)/.test(location.hash)&&$("v-castle").classList.contains("on"))renderCastle();
})();
