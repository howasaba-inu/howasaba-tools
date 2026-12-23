/* 熊罠の配置ツール（#bear）。ゲーム画面と同じ「斜めから見たマップ」の上で、都市・旗・罠を置いて配置を組む。
   マス数の出どころ（2026-12-23に確認。数字を直すときはここだけ直せばOK）
   ・旗 1×1／領地 7×7：アルテマ「同盟旗の設置方法とメリット」
   ・都市 2×2、同盟罠 3×3、本部 3×3、本部の領地 15×15、大型採取場 3×3、同盟資源 2×2：海外の配置ツール・wiki
   座標：マスは右手の世界座標（x, y）。物の位置は「x・yがいちばん小さいマス」で持つ。 */
(function(){
const $=id=>document.getElementById(id),cv=$("brCv");if(!cv)return;
let cx=cv.getContext("2d"); // 道具の絵を描くあいだだけ、別のキャンバスに切り替える
/* s=1辺のマス数, z=領地が中心から何マス広がるか, h=高さ(マス幅の半分に対する比) */
const TY={
 city:{n:_t("都市"),s:2,h:.2},flag:{n:_t("旗"),s:1,z:3,h:.3},trap:{n:_t("同盟罠"),s:3,h:.3},
 hq:{n:_t("本部"),s:3,z:7,h:.6},mine:{n:_t("大型採取場"),s:3,h:.6},res:{n:_t("同盟資源"),s:2,h:.4},rock:{n:_t("置けないマス"),s:1,h:.7}};
const KEYS=["city","flag","trap","hq","mine","res","rock"]; // 共有リンクが番号で覚えるので、順番は変えない（足すときは後ろへ）
const COL=[null,"#58b4f2","#56d07f","#ffd257","#ff9142","#f2606b","#b583f0","#f3f8ff"]; // 0=自動（罠からの近さ）
const CN=["自動","青","緑","黄","オレンジ","赤","紫","白"].map(k=>_t(k));
const FIX={flag:"#2f86e0",trap:"#8ea3c8",hq:"#3f7fe0",mine:"#4fd0c4",res:"#c98a4b",rock:"#8a97b4"};
const LIM=60,MAXO=500,TILT=.707; // TILT=ひし形の縦÷横。ゲームのマップ画面で、となりのマスとの間隔を測ると 70:49.5
const FONT='"Zen Kaku Gothic New",system-ui,sans-serif';
const KEY="howasaba_bear";

/* ---------- 状態 ---------- */
let O=[],G=null,rot=0,flat=false;      // O=置いた物, G=マス(0,0)のゲーム内座標
let zoom=14,px=0,py=0,W=0,H=0;         // zoom=マス幅の半分(px)
let tool="city",sel=null,hover=null,drag=null,undo=[],redo=[],ready=false,raf=0;
let saves=[];
let seek=null;                         // 名前でさがしているとき、光らせる都市の集まり(Set)

const mid=o=>[o.x+TY[o.t].s/2,o.y+TY[o.t].s/2];
const traps=()=>O.filter(o=>o.t==="trap");
const dist=o=>{const[a,b]=mid(o);let d=Infinity;traps().forEach(t=>{const[c,e]=mid(t);d=Math.min(d,Math.hypot(a-c,b-e))});return d};
const fits=(t,x,y,skip)=>{const s=TY[t].s;if(x<-LIM||y<-LIM||x+s>LIM||y+s>LIM)return false;
 return !O.some(o=>{if(o===skip)return false;const q=TY[o.t].s;return x<o.x+q&&o.x<x+s&&y<o.y+q&&o.y<y+s})};
function color(o){if(o.t!=="city")return FIX[o.t];if(o.c)return COL[o.c];const d=dist(o);return d<=6?COL[1]:d<=10?COL[2]:COL[3]}
/* 領地のマス */
function land(){const S=new Set();O.forEach(o=>{const z=TY[o.t].z;if(!z)return;const c=(TY[o.t].s-1)/2,mx=o.x+c,my=o.y+c;
 for(let i=-z;i<=z;i++)for(let j=-z;j<=z;j++)S.add((mx+i)+","+(my+j))});return S}
const outside=(o,S)=>{const s=TY[o.t].s;for(let i=0;i<s;i++)for(let j=0;j<s;j++)if(!S.has((o.x+i)+","+(o.y+j)))return true;return false};

/* ---------- 書き出し・読みこみ ---------- */
const pack=()=>({v:1,o:O.map(o=>[KEYS.indexOf(o.t),o.x,o.y,o.n||"",o.c||0]),g:G,r:rot,f:flat?1:0});
/* 共有リンクは他人が作ったものかもしれないので、形を確かめてから入れる */
function unpack(d){if(!d||!Array.isArray(d.o))return false;seek=null;$("brFind").value="";const keep=O;O=[];
 d.o.slice(0,MAXO).forEach(a=>{if(!Array.isArray(a))return;const t=KEYS[a[0]],x=a[1],y=a[2];
  if(t&&Number.isInteger(x)&&Number.isInteger(y)&&fits(t,x,y))O.push({t,x,y,n:String(a[3]||"").slice(0,20),c:COL[a[4]]?a[4]:0})});
 if(!O.length&&d.o.length){O=keep;return false}
 G=Array.isArray(d.g)&&d.g.length===2&&d.g.every(Number.isInteger)?[d.g[0],d.g[1]]:null;
 rot=[0,1,2,3].includes(d.r)?d.r:0;flat=!!d.f;sel=null;return true}
function store(){try{localStorage.setItem(KEY,JSON.stringify({cur:pack(),saves}))}catch(e){msg(_t("この端末に保存できなかったﾖ"))}}
const snap=()=>JSON.stringify(pack());
function mark(){const s=snap();if(undo[undo.length-1]!==s)undo.push(s);if(undo.length>80)undo.shift();redo=[]}
function step(from,to){const now=snap();while(from.length&&from[from.length-1]===now)from.pop();if(!from.length){panel();return}to.push(now);unpack(JSON.parse(from.pop()));changed()}
function changed(){store();members();panel();draw()}

const b64=u=>{let s="";u.forEach(c=>s+=String.fromCharCode(c));return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")};
const un64=s=>Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));
const pipe=async(u,st)=>new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(st)).arrayBuffer());
async function encode(){const u=new TextEncoder().encode(snap());
 try{return "z"+b64(await pipe(u,new CompressionStream("deflate-raw")))}catch(e){return "j"+b64(u)}}
async function decode(s){if(s.length>30000)throw 0;let u=un64(s.slice(1));if(s[0]==="z")u=await pipe(u,new DecompressionStream("deflate-raw"));
 return JSON.parse(new TextDecoder().decode(u))}

/* ---------- ひな形 ----------
   罠のまわりに1マスの通路を十字に残し、都市を2×2で敷きつめる。旗は7マスおきに置くと領地がすき間なくつながる。 */
function template(nTrap,nCity){
 O=[];sel=null;
 const cs=nTrap===2?[0,13]:[0]; // 罠の中心のx。13マス離すと、間に都市がちょうど6つ並ぶ
 const last=cs[cs.length-1],put=(t,x,y)=>{if(fits(t,x,y)){O.push({t,x,y,n:"",c:0});return true}};
 cs.forEach(c=>put("trap",c-1,-1));
 const cor=[];cs.forEach(c=>[[-2,-2],[2,-2],[-2,2],[2,2]].forEach(([a,b])=>cor.push([c+a,b])));
 const lx=[],ly=[];for(let k=-6;k<=6;k++){ly.push(k*7);if(k<=0)lx.push(k*7);if(k>=0)lx.push(last+k*7)}
 if(last)lx.push(7);
 const lat=[];[...new Set(lx)].forEach(x=>ly.forEach(y=>{if(!(y===0&&cs.includes(x)))lat.push([x,y])}));
 const xs=[],ys=[];for(let i=0;i<14;i++){xs.push(-2-2*i,last+1+2*i);ys.push(-2-2*i,1+2*i)}
 for(let x=1;x<last;x+=2)xs.push(x);
 const near=(x,y)=>Math.min(...cs.map(c=>Math.hypot(x+.5-c,y+.5))),slot=[];
 const hit=(p,x,y)=>p[0]>=x&&p[0]<x+2&&p[1]>=y&&p[1]<y+2;
 xs.forEach(x=>ys.forEach(y=>{if(![...cor,...lat].some(p=>hit(p,x,y))&&fits("city",x,y))slot.push([x,y])}));
 slot.sort((a,b)=>near(...a)-near(...b)||a[1]-b[1]||a[0]-b[0]);
 slot.slice(0,nCity).forEach(p=>put("city",...p));
 cor.forEach(p=>put("flag",...p));
 /* 都市が領地に入るのに必要な旗だけ置く */
 const need=()=>{const S=land(),L=[];O.forEach(o=>{if(o.t!=="flag")for(let i=0;i<TY[o.t].s;i++)for(let j=0;j<TY[o.t].s;j++)if(!S.has((o.x+i)+","+(o.y+j)))L.push([o.x+i,o.y+j])});return L};
 lat.sort((a,b)=>near(...a)-near(...b));
 let L=need();lat.forEach(([x,y])=>{if(L.some(([a,b])=>Math.abs(a-x)<=3&&Math.abs(b-y)<=3)&&put("flag",x,y))L=need()});
}

/* ---------- 投影 ---------- */
const turn=(x,y)=>rot===0?[x,y]:rot===1?[y,-x]:rot===2?[-x,-y]:[-y,x];
const back=(a,b)=>rot===0?[a,b]:rot===1?[-b,a]:rot===2?[-a,-b]:[b,-a];
const view=(a,b)=>flat?[px+a*zoom*1.4,py-b*zoom*1.4]:[px+(a-b)*zoom,py-(a+b)*zoom*TILT];
const proj=(x,y)=>view(...turn(x,y));
function unproj(X,Y){X-=px;Y=py-Y;if(flat)return back(X/zoom/1.4,Y/zoom/1.4);const d=X/zoom,s=Y/zoom/TILT;return back((s+d)/2,(s-d)/2)}
/* 回したあとの四角：手前の角(a,b)と1辺 */
function rect(o){const s=TY[o.t].s,p=turn(o.x,o.y),q=turn(o.x+s,o.y+s);return[Math.min(p[0],q[0]),Math.min(p[1],q[1]),s]}
const high=o=>flat?0:TY[o.t].h*zoom;

/* ---------- 描画 ----------
   ゲームのマップの雰囲気（青い雪原、紺の太いフチ、紺の名札）に寄せつつ、図形はぜんぶここで自作している。
   ゲームの画像やアイコンは使わない・なぞらない。建物は自分のマスの中におさめる（うしろのマスがかくれないように）。 */
const INK="#1b2850",STONE="#eef3fb",WOOD="#b9743c";
const rgb=c=>{const n=parseInt(c.slice(1),16);return[n>>16,n>>8&255,n&255]};
/* k<1で夜の紺に、k>1で雪の白に近づける */
const shade=(c,k)=>{const t=k<1?[14,24,56]:[255,255,255],m=k<1?1-k:k-1;return`rgb(${rgb(c).map((v,i)=>Math.round(v+(t[i]-v)*m)).join()})`};
const path=P=>{cx.beginPath();P.forEach((p,i)=>i?cx.lineTo(p[0],p[1]):cx.moveTo(p[0],p[1]));cx.closePath()};
function poly(P,f,st,lw){path(P);if(f){cx.fillStyle=f;cx.fill()}if(st){cx.strokeStyle=st;cx.lineWidth=lw||1;cx.lineJoin="round";cx.stroke()}}
const lift=(p,h)=>[p[0],p[1]-h],mix=(p,q,t)=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];
const quad=(a,b,s,i)=>[view(a+i,b+i),view(a+s-i,b+i),view(a+s-i,b+s-i),view(a+i,b+s-i)]; // 手前・右・奥・左
function glow(x,y,r,c,a){const g=cx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,`rgba(${c},${a})`);g.addColorStop(1,`rgba(${c},0)`);cx.fillStyle=g;cx.fillRect(x-r,y-r,r*2,r*2)}
/* 太いフチつきの多角形 */
const ol=(P,f,w)=>poly(P,f,INK,Math.max(.8,zoom*(w||.1)));
/* 箱：壁2面と上の面。hb=床の高さ */
function box(a,b,s,hb,h,c,top){const[F,R,B,L]=quad(a,b,s,0),U=[F,R,B,L].map(p=>lift(p,hb+h));
 if(h){ol([lift(L,hb),lift(F,hb),U[0],U[3]],shade(c,.66));ol([lift(F,hb),lift(R,hb),U[1],U[0]],shade(c,.9))}
 if(top)ol(U,top);return U}
/* 壁の窓。side 0=左の壁, 1=右の壁 */
function win(a,b,s,hb,h,side,t,w){const q=quad(a,b,s,0),p=side?q[0]:q[3],e=side?q[1]:q[0],u=mix(p,e,t-w/2),v=mix(p,e,t+w/2);poly([lift(u,hb),lift(v,hb),lift(v,hb+h),lift(u,hb+h)],"#ffc24d",INK,Math.max(.5,zoom*.05))}
/* 三角屋根と、てっぺんの雪 */
function roof(T,c,up){const m=lift(mix(T[0],T[2],.5),up),K=[.82,1.25,1.4,1.12];
 for(const i of[1,2,0,3])poly([T[i],T[(i+1)%4],m],shade(c,K[i]));
 const q=[T[3],T[0],T[1]];ol(up?[...q,m]:T,null);if(up){cx.strokeStyle=INK;cx.lineWidth=Math.max(.6,zoom*.06);cx.beginPath();cx.moveTo(...T[0]);cx.lineTo(...m);cx.stroke();
  const n=[mix(m,T[3],.36),lift(mix(m,mix(T[3],T[0],.5),.3),-zoom*.05),mix(m,T[0],.34),lift(mix(m,mix(T[0],T[1],.5),.3),-zoom*.05),mix(m,T[1],.36),m];poly(n,"#fff",INK,Math.max(.5,zoom*.05))}
 return m}
function house(a,b,s,c,h,up){const z=zoom;const T=box(a,b,s,0,h,STONE);
 if(z>6){win(a,b,s,h*.25,h*.42,0,.3,.2);win(a,b,s,h*.25,h*.42,0,.72,.2);win(a,b,s,0,h*.62,1,.5,.3)}
 const e=quad(a-.08,b-.08,s+.16,0).map(p=>lift(p,h));return roof(e,c,up)}
function crystal(x,y,w,h,c){poly([[x-w,y-h*.35],[x,y],[x,y-h]],shade(c,.72));poly([[x,y],[x+w,y-h*.35],[x,y-h]],shade(c,1.4));ol([[x-w,y-h*.35],[x,y],[x+w,y-h*.35],[x,y-h]],null)}
function paw(x,y,r,c){cx.fillStyle=c;const e=(a,b,w,h)=>{cx.beginPath();cx.ellipse(x+a*r,y+b*r,w*r,h*r,0,0,7);cx.fill()};e(0,.28,.42,.3);e(-.52,-.08,.17,.2);e(-.19,-.34,.17,.21);e(.19,-.34,.17,.21);e(.52,-.08,.17,.2)}
function thing(o,ghost){const[a,b,s]=rect(o),on=o===sel,z=zoom,ng=ghost==="ng",c=ng?"#f2606b":color(o),t=o.t,k=flat?1:TILT;
 cx.save();if(ghost)cx.globalAlpha=.75;else if(seek&&!seek.has(o))cx.globalAlpha=.3;cx.lineJoin="round";
 const m=view(a+s/2,b+s/2),X=m[0],Y=m[1],Q=quad(a,b,s,.05);
 const ell=(x,y,q,f,line)=>{cx.beginPath();cx.ellipse(x,y,q,q*k,0,0,7);if(f){cx.fillStyle=f;cx.fill()}if(line){cx.strokeStyle=INK;cx.lineWidth=line;cx.stroke()}};
 /* 足もとのマス。色分けと、何マス使うかがひと目でわかるように */
 const lit=on||seek&&seek.has(o);if(lit)glow(X,Y,z*s*1.8,"255,250,200",.9);
 const g=t==="city"||ng?c:t==="flag"?"#7fc0ff":"#cfe0fb";
 poly(Q,`rgba(${rgb(g).join()},${t==="city"||ng?.5:.34})`,on?"#fff":`rgba(${rgb(g).join()},.95)`,on?Math.max(2.5,z*.16):Math.max(.8,z*.07));
 if(t==="city"&&o.n){ // 名前のある都市は、家のかわりに名前の板にする（文字は label で書く）
  const h=flat?0:z*.32,T=box(a+.06,b+.06,s-.12,0,h,c);ol(T,shade(c,1.5),lit?.2:.09);
  const I=quad(a,b,s,.2).map(p=>lift(p,h));poly(I,null,"rgba(255,255,255,.75)",Math.max(.6,z*.06));
 }else if(t==="city"){
  if(flat)roof(quad(a,b+.42,s,.42).map((p,i)=>p),c,0);
  else{cx.beginPath();cx.ellipse(X+z*.1,Y-z*.18,z*1.15,z*.62,0,0,7);cx.fillStyle="rgba(20,34,84,.3)";cx.fill();house(a+.72,b+.72,1.02,c,z*.62,z*.72)}
 }else if(t==="trap"){ // 丸い石の囲い
  const R=z*(flat?1.75:1.85),h=flat?0:z*.62,y=Y-z*(flat?0:.12);
  cx.beginPath();cx.ellipse(X+z*.12,y+z*.2,R*1.06,R*k*1.06,0,0,7);cx.fillStyle="rgba(20,34,84,.32)";cx.fill();
  const lw=Math.max(.9,z*.11);
  if(h){cx.beginPath();cx.ellipse(X,y,R,R*k,0,0,Math.PI);cx.ellipse(X,y-h,R,R*k,0,Math.PI,0,true);cx.closePath();const w=cx.createLinearGradient(X-R,0,X+R,0);w.addColorStop(0,"#5b6d99");w.addColorStop(.6,"#8b9dc6");w.addColorStop(1,"#a9b9da");cx.fillStyle=w;cx.fill();cx.strokeStyle=INK;cx.lineWidth=lw;cx.stroke();
   cx.strokeStyle="rgba(27,40,80,.45)";cx.lineWidth=Math.max(.5,z*.05);for(let i=1;i<9;i++){const q=i/9*Math.PI,x=X+Math.cos(q)*R,v=y+Math.sin(q)*R*k;cx.beginPath();cx.moveTo(x,v-h*(i%2?.5:1));cx.lineTo(x,v-h*(i%2?0:.5));cx.stroke()}}
  ell(X,y-h,R,"#e6edfa",lw);ell(X,y-h,R*.76,"#4a5c8c",lw*.8);
  cx.save();cx.beginPath();cx.ellipse(X,y-h,R*.76,R*.76*k,0,0,7);cx.clip();ell(X,y-h*.35,R*.74,"#a8d4f7",lw*.5);paw(X,y-h*.3,R*.36,ng?"#f2606b":"#fff");cx.restore();
  /* 胸壁と、手前の木の門 */
  for(let i=0;i<14;i++){const q=(i+.5)/14*Math.PI*2,x=X+Math.cos(q)*R*.88,v=y-h+Math.sin(q)*R*.88*k,w=z*.17;ol([[x-w,v],[x+w,v],[x+w,v-z*(flat?.22:.34)],[x-w,v-z*(flat?.22:.34)]],"#fff",.06)}
  if(h){const v=y+R*k;ol([[X-z*.42,v],[X+z*.42,v],[X+z*.42,v-h*.9],[X,v-h*1.25],[X-z*.42,v-h*.9]],WOOD);cx.strokeStyle=INK;cx.lineWidth=Math.max(.5,z*.05);cx.beginPath();cx.moveTo(X,v);cx.lineTo(X,v-h*1.2);cx.stroke()}
 }else if(t==="flag"){ // たれ幕の旗
  const f=ng?"#f2606b":FIX.flag,q=flat?.62:.8,y=flat?Y+z*.45:Y+z*.12,T=y-z*1.75*q,w=z*.52*q;
  if(!flat){cx.beginPath();cx.ellipse(X,y,z*.42,z*.2,0,0,7);cx.fillStyle="rgba(20,34,84,.4)";cx.fill()}
  const bar=(P,l,cl)=>{cx.strokeStyle=cl;cx.lineWidth=l;cx.lineCap="round";cx.beginPath();cx.moveTo(...P[0]);cx.lineTo(...P[1]);cx.stroke()};
  for(const[l,cl]of[[.26,INK],[.12,"#dfe9fb"]]){bar([[X,y],[X,T-z*.12]],z*l*q,cl);bar([[X-w*1.15,T],[X+w*1.15,T]],z*l*q,cl)}
  const P=[[X-w,T+z*.04],[X+w,T+z*.04],[X+w,T+z*1.05*q],[X,T+z*1.38*q],[X-w,T+z*1.05*q]];ol(P,f);poly([[X,T+z*.08],[X+w*.9,T+z*.08],[X+w*.9,T+z*1.02*q],[X,T+z*1.3*q]],shade(f,.8));paw(X,T+z*.6*q,z*.34*q,"#fff");
 }else if(t==="hq"){
  if(flat)roof(quad(a,b,s,.55),c,0);
  else{cx.beginPath();cx.ellipse(X+z*.1,Y+z*.1,z*2.2,z*1.3,0,0,7);cx.fillStyle="rgba(20,34,84,.3)";cx.fill();
   box(a+.55,b+.55,1.95,0,z*.55,STONE,"#fff");win(a+.55,b+.55,1.95,0,z*.42,1,.5,.18);
   house(a+1.65,b+.8,.62,c,z*1.25,z*.6);house(a+.8,b+1.65,.62,c,z*1.25,z*.6);house(a+1.05,b+1.05,1,c,z*1.35,z*.9)}
 }else if(t==="mine"){
  const q=1.15,y=Y+z*.35;if(!flat){cx.beginPath();cx.ellipse(X,y,z*1.7,z*.85,0,0,7);cx.fillStyle="rgba(20,34,84,.3)";cx.fill()}
  [[-.1,-.55,1.05],[-1,-.1,.8],[.95,-.05,.85],[-.45,.4,.65],[.45,.45,.8]].forEach(p=>crystal(X+p[0]*z*q,y+p[1]*z*(flat?1.2:.9),z*.5,z*1.7*p[2],c));
 }else if(t==="res"){ // 丸太
  const y=Y-z*.15,log=(x,v)=>{const r=z*.36,l=z*.95;ol([[x,v-r],[x+l,v-r-l*.5],[x+l+r*.5,v-l*.5],[x+l,v+r-l*.5],[x,v+r]],shade(c,.85));cx.beginPath();cx.ellipse(x,v,r*.92,r,0,0,7);cx.fillStyle="#ffe2ad";cx.fill();cx.strokeStyle=INK;cx.lineWidth=Math.max(.8,z*.1);cx.stroke();cx.beginPath();cx.ellipse(x,v,r*.4,r*.45,0,0,7);cx.lineWidth=Math.max(.5,z*.05);cx.strokeStyle=WOOD;cx.stroke()};
  log(X-z*.15,y-z*.1);log(X-z*.8,y+z*.2);log(X-z*.2,y+z*.5);log(X-z*.48,y-z*.32+z*.05);
 }else{ // 山
  const w=flat?.42:.72,y=Y+z*(flat?.38:.42),u=z*(flat?.85:1.35);
  poly([[X-z*w,y-z*.12],[X,y],[X-z*.05,y-u]],shade(c,.75));poly([[X,y],[X+z*w,y-z*.12],[X-z*.05,y-u]],shade(c,1.15));
  poly([[X-z*w*.4,y-u*.58],[X-z*.08,y-u*.48],[X+z*.12,y-u*.62],[X+z*w*.38,y-u*.56],[X-z*.05,y-u]],"#fff");ol([[X-z*w,y-z*.12],[X,y],[X+z*w,y-z*.12],[X-z*.05,y-u]],null)}
 cx.restore()}
function label(o){const T=TY[o.t],t=o.n||(["trap","hq","mine","res"].includes(o.t)?T.n:"");if(!t||T.s<2)return;
 const dim=seek&&!seek.has(o);cx.globalAlpha=dim?.3:1;if(o.t==="city")nameplate(o,t);else tag(o,t);cx.globalAlpha=1}
/* 都市の名前。1〜3行に分けて、ひし形（平面のときは四角）に入るいちばん大きい字にする */
function nameplate(o,t){const[a,b,s]=rect(o),z=zoom,m=view(a+s/2,b+s/2),ch=[...t],R=s*z;cx.font=`900 20px ${FONT}`;let L=null,fs=0;
 for(let n=1;n<=3&&n<=ch.length;n++){const q=Math.ceil(ch.length/n),l=[];for(let i=0;i<ch.length;i+=q)l.push(ch.slice(i,i+q).join(""));
  const w=Math.max(...l.map(x=>cx.measureText(x).width))/20,h=l.length*1.02,f=flat?Math.min(R*1.28/w,R*1.25/h):(n>1?1.03:1.12)*R/(w/2+h/2/TILT);if(f>fs*1.04){fs=f;L=l}}
 fs=Math.min(fs,z*1.15);if(fs<3)return;const Y=m[1]-(flat?0:z*.32);
 cx.font=`900 ${fs}px ${FONT}`;cx.textAlign="center";cx.textBaseline="middle";cx.lineJoin="round";cx.strokeStyle="rgba(255,255,255,.85)";cx.lineWidth=fs*.16;
 L.forEach((x,i)=>{const y=Y+(i-(L.length-1)/2)*fs*1.02+fs*.04;cx.strokeText(x,m[0],y);cx.fillStyle="#101a3c";cx.fillText(x,m[0],y)})}
/* 罠や本部の名札 */
function tag(o,t){
 const[a,b,s]=rect(o),z=zoom,m=view(a+s/2,b+s/2),X=m[0],ch=[...t],W0=z*(flat?s*1.32:s*1.95);cx.font=`700 20px ${FONT}`;let L=null,fs=0;
 for(let n=1;n<=2&&n<=ch.length;n++){const q=Math.ceil(ch.length/n),l=[];for(let i=0;i<ch.length;i+=q)l.push(ch.slice(i,i+q).join(""));
  const w=Math.max(...l.map(x=>cx.measureText(x).width))/20,f=Math.min((W0-z*.25)/w,z*(n>1?.6:.74));if(f>fs*1.15){fs=f;L=l}}
 fs=Math.min(fs,20*Math.max(1,z/24));if(fs<3.5)return;
 cx.font=`700 ${fs}px ${FONT}`;const w=Math.max(...L.map(x=>cx.measureText(x).width))+fs*.7,h=L.length*fs*1.08+fs*.22,on=o===sel;
 const Y=m[1]+z*(flat?s*.7-.5:s*TILT-.8);
 cx.beginPath();cx.roundRect(X-w/2,Y-h/2,w,h,Math.min(fs*.35,h/2));cx.fillStyle=on?"#fff":"rgba(28,45,96,.84)";cx.fill();cx.strokeStyle=on?INK:"#8fc4ff";cx.lineWidth=Math.max(.7,fs*.08);cx.stroke();
 cx.textAlign="center";cx.textBaseline="middle";cx.fillStyle=on?INK:"#e4f2ff";L.forEach((x,i)=>cx.fillText(x,X,Y+(i-(L.length-1)/2)*fs*1.08+fs*.04))}
const SNOW=Array.from({length:90},(_,i)=>[(i*.618034)%1,(i*.754878+.1)%1,.5+(i*.324718)%1]); // 決まった位置の雪（描き直してもちらつかない）
function paint(w,h){
 const S=land(),E=LIM;
 cx.fillStyle="#6189d6";cx.fillRect(0,0,w,h);
 /* 雪原のまだら（地図といっしょに動く） */
 for(let i=0;i<70;i++){const q=SNOW[i],u=(q[0]*2-1)*E,v=(q[1]*2-1)*E,p=proj(u,v),R=zoom*(3+q[2]*5);if(p[0]<-R*3||p[0]>w+R*3||p[1]<-R*3||p[1]>h+R*3)continue;
  cx.fillStyle=i%3?"rgba(66,104,186,.42)":"rgba(132,170,238,.4)";cx.beginPath();for(let n=0;n<=120;n++){const t=n/120*Math.PI*2,e=R*(1+.22*Math.sin(t*3+i)+.13*Math.sin(t*5+i*2)+.07*Math.sin(t*9+i));cx.lineTo(p[0]+Math.cos(t)*e*1.7,p[1]+Math.sin(t)*e*.8)}cx.fill()}
 cx.strokeStyle="rgba(225,238,255,.16)";cx.lineWidth=.7;cx.beginPath();for(let i=-E;i<=E;i++){cx.moveTo(...proj(i,-E));cx.lineTo(...proj(i,E));cx.moveTo(...proj(-E,i));cx.lineTo(...proj(E,i))}cx.stroke();
 poly([proj(-E,-E),proj(E,-E),proj(E,E),proj(-E,E)],null,"rgba(255,255,255,.35)");
 if(S.size){const cell=(odd)=>{cx.beginPath();S.forEach(k=>{const[x,y]=k.split(",").map(Number);if(odd&&(x+y)&1)return;[[x,y],[x+1,y],[x+1,y+1],[x,y+1]].forEach((p,i)=>{const q=proj(...p);i?cx.lineTo(...q):cx.moveTo(...q)});cx.closePath()});cx.fill()};
  /* 領地。市松にうっすら濃淡をつけて、マスを数えやすくする */
  cx.fillStyle="rgba(150,190,255,.3)";cell(false);cx.fillStyle="rgba(255,255,255,.07)";cell(true);
  cx.beginPath();S.forEach(k=>{const[x,y]=k.split(",").map(Number);[[-1,0,x,y,x,y+1],[1,0,x+1,y,x+1,y+1],[0,-1,x,y,x+1,y],[0,1,x,y+1,x+1,y+1]].forEach(e=>{if(!S.has((x+e[0])+","+(y+e[1]))){cx.moveTo(...proj(e[2],e[3]));cx.lineTo(...proj(e[4],e[5]))}})});
  cx.lineCap="round";[[11,.16],[6,.3],[2.2,1]].forEach(q=>{cx.lineWidth=q[0];cx.strokeStyle=`rgba(40,140,255,${q[1]})`;cx.stroke()});cx.lineCap="butt"}
 /* 奥から手前へ。どれも正方形で重ならないので、中心の位置だけで前後が決まる */
 const L=O.map(o=>{const r=rect(o);return[r[0]+r[1]+r[2],o]}).sort((p,q)=>q[0]-p[0]).map(p=>p[1]);
 L.forEach(o=>thing(o));L.forEach(label)}
const flakes=(w,h,k)=>{cx.fillStyle="#fff";SNOW.forEach(p=>{cx.globalAlpha=.25+p[2]*.3;cx.beginPath();cx.arc(p[0]*w,p[1]*h,p[2]*k,0,7);cx.fill()});cx.globalAlpha=1};
function draw(){if(!ready||raf)return;raf=requestAnimationFrame(()=>{raf=0;paint(W,H);
 if(drag&&drag.o&&drag.at&&drag.moved)thing(drag.at,drag.ok?"ok":"ng");
 else if(hover&&tool!=="del"&&tool!=="hand"&&!over(hover[0],hover[1])){const p=spot(tool,...unproj(...hover));thing({t:tool,x:p.x,y:p.y,c:0},p.ok?"ok":"ng")}})}

/* 全体が入るように合わせる */
function bounds(){const L=O.length?O:[{t:"trap",x:-6,y:-6}];let a=1e9,b=1e9,c=-1e9,d=-1e9;L.forEach(o=>{const[r,q,s]=rect(o);[[r,q],[r+s,q],[r,q+s],[r+s,q+s]].forEach(p=>{const v=view(...p);a=Math.min(a,v[0]);b=Math.min(b,v[1]-high(o)-(["flag","hq"].includes(o.t)&&!flat?zoom*1.6:zoom*.3));c=Math.max(c,v[0]);d=Math.max(d,v[1])})});return[a,b,c,d]}
function center(w,h,pad){let B=bounds();zoom*=Math.min((w-pad*2)/(B[2]-B[0]),(h-pad*2)/(B[3]-B[1]));zoom=Math.max(3,Math.min(60,zoom));px=py=0;B=bounds();px=w/2-(B[0]+B[2])/2;py=h/2-(B[1]+B[3])/2}
function fit(){center(W,H-146,14);py+=56;draw()} // 上の56pxは拡大などのボタン、下の90pxは道具の場所
function size(){const r=cv.getBoundingClientRect();if(!r.width)return;const k=Math.min(3,devicePixelRatio||1),dw=r.width-W,dh=r.height-H;W=r.width;H=r.height;cv.width=W*k;cv.height=H*k;cx.setTransform(k,0,0,k,0,0);if(ready){px+=dw/2;py+=dh/2}}

/* ---------- 操作 ---------- */
/* その場所にある物（足もとのマスで見る） */
function over(X,Y){const L=O.slice().sort((p,q)=>{const a=rect(p),b=rect(q);return a[0]+a[1]+a[2]-b[0]-b[1]-b[2]});
 const inn=(o,h)=>{const[x,y]=unproj(X,Y+h),s=TY[o.t].s;return x>=o.x&&x<o.x+s&&y>=o.y&&y<o.y+s};
 return L.find(o=>inn(o,0))||null}
/* タップしたマスを含む置き方のうち、置ける近い場所をえらぶ */
function spot(t,wx,wy,skip){const s=TY[t].s,bx=Math.round(wx-s/2),by=Math.round(wy-s/2);let best=null;
 for(let x=Math.floor(wx)-s+1;x<=Math.floor(wx);x++)for(let y=Math.floor(wy)-s+1;y<=Math.floor(wy);y++)if(fits(t,x,y,skip)){const d=Math.hypot(x+s/2-wx,y+s/2-wy);if(!best||d<best.d)best={x,y,d,ok:true}}
 return best||{x:bx,y:by,ok:false}}
function tap(X,Y){if(seek){seek=null;$("brFind").value="";members()}const o=over(X,Y);
 if(tool==="del"){if(o){mark();O=O.filter(q=>q!==o);if(sel===o)sel=null;changed()}return}
 if(o){sel=sel===o?null:o;panel();draw();return}
 if(tool==="hand"){sel=null;panel();draw();return}
 const p=spot(tool,...unproj(X,Y));
 if(!p.ok){msg(_t("そこには入らないﾖ。空きマスをタップしてﾈ"));return}
 if(O.length>=MAXO){msg(_t("置けるのは{0}個までﾀﾞﾖｫ",MAXO));return}
 mark();sel={t:tool,x:p.x,y:p.y,n:"",c:0};O.push(sel);changed()}
const at=e=>{const r=cv.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top]};
const pts=new Map();let pinch=null;
function zoomAt(k,X,Y){const z=Math.max(3,Math.min(60,zoom*k));k=z/zoom;px=X-(X-px)*k;py=Y-(Y-py)*k;zoom=z;draw()}
cv.addEventListener("pointerdown",e=>{if(e.button)return;cv.setPointerCapture(e.pointerId);const p=at(e);pts.set(e.pointerId,p);
 if(pts.size===2){drag=null;const[a,b]=[...pts.values()];pinch={d:Math.hypot(a[0]-b[0],a[1]-b[1]),x:(a[0]+b[0])/2,y:(a[1]+b[1])/2};return}
 const o=over(...p);drag={p,l:p,moved:false,o:o&&o===sel?o:null};if(drag.o){const w=unproj(...p);drag.off=[w[0]-o.x,w[1]-o.y]}});
cv.addEventListener("pointermove",e=>{const p=at(e);
 if(!pts.has(e.pointerId)){if(e.pointerType==="mouse"){hover=p;draw()}return}
 pts.set(e.pointerId,p);hover=null;
 if(pinch&&pts.size===2){const[a,b]=[...pts.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]),x=(a[0]+b[0])/2,y=(a[1]+b[1])/2;px+=x-pinch.x;py+=y-pinch.y;zoomAt(d/Math.max(1,pinch.d),x,y);pinch={d,x,y};return}
 if(!drag)return;if(!drag.moved&&Math.hypot(p[0]-drag.p[0],p[1]-drag.p[1])<(e.pointerType==="mouse"?5:10))return;drag.moved=true;
 if(drag.o){const w=unproj(...p),x=Math.round(w[0]-drag.off[0]),y=Math.round(w[1]-drag.off[1]);drag.at=Object.assign({},drag.o,{x,y});drag.ok=fits(drag.o.t,x,y,drag.o)}
 else{px+=p[0]-drag.l[0];py+=p[1]-drag.l[1]}
 drag.l=p;draw()});
function up(e,cancel){if(!pts.delete(e.pointerId))return;if(pinch){if(!pts.size)pinch=null;drag=null;return}
 const d=drag;drag=null;if(!d||cancel){draw();return}
 if(!d.moved){tap(...d.p);return}
 if(d.o&&d.at){if(d.ok){if(d.at.x!==d.o.x||d.at.y!==d.o.y){mark();d.o.x=d.at.x;d.o.y=d.at.y;changed()}}else msg(_t("ほかの物と重なるから、元の場所に戻したﾖ"))}
 draw()}
cv.addEventListener("pointerup",e=>up(e));cv.addEventListener("pointercancel",e=>up(e,true));
cv.addEventListener("pointerleave",()=>{hover=null;draw()});
/* ページのスクロールをじゃましないように、マップを一度さわったあとだけホイールで拡大する */
cv.addEventListener("wheel",e=>{if(!e.ctrlKey&&document.activeElement!==cv)return;e.preventDefault();zoomAt(Math.exp(-e.deltaY*(e.ctrlKey?.01:.0015)),...at(e))},{passive:false});
cv.addEventListener("keydown",e=>{const k=e.key,m=e.ctrlKey||e.metaKey;
 if(m&&k.toLowerCase()==="z"){e.preventDefault();e.shiftKey?step(redo,undo):step(undo,redo);return}
 if(m||!sel)return;
 if(k==="Delete"||k==="Backspace"){e.preventDefault();remove();return}
 if(k==="Escape"){sel=null;panel();draw();return}
 const D={ArrowUp:[0,1],ArrowDown:[0,-1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[k];if(!D)return;e.preventDefault();
 const[dx,dy]=back(...D);if(fits(sel.t,sel.x+dx,sel.y+dy,sel)){mark();sel.x+=dx;sel.y+=dy;changed()}});
function remove(){if(!sel)return;mark();O=O.filter(o=>o!==sel);sel=null;changed()}

/* ---------- まわりのパネル ---------- */
let mt;function msg(s){$("brMsg").textContent=s;clearTimeout(mt);mt=setTimeout(()=>$("brMsg").textContent="",3500)}
const anchor=()=>{const t=traps()[0];return t?[t.x+1,t.y+1]:[0,0]};
function panel(){
 const S=land(),n=t=>O.filter(o=>o.t===t).length,out=O.filter(o=>o.t==="city"&&outside(o,S)).length;
 $("brStat").textContent=_t("都市 {0}・旗 {1}・罠 {2}",n("city"),n("flag"),n("trap"));
 $("brOut").textContent=out?_t("⚠️ 領地からはみ出た都市 {0}",out):"";
 $("brUndo").disabled=!undo.length;$("brRedo").disabled=!redo.length;
 $("brFlat").setAttribute("aria-pressed",flat);
 document.querySelectorAll("#brTools button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.t===tool));
 const has=!!sel;$("brSel").hidden=!has;$("brNone").hidden=has;
 if(has){const d=dist(sel);$("brSelT").textContent=TY[sel.t].n;
  if(document.activeElement!==$("brName"))$("brName").value=sel.n;
  $("brNameW").hidden=TY[sel.t].s<2;$("brCols").hidden=sel.t!=="city";
  document.querySelectorAll("#brCols button").forEach((b,i)=>b.setAttribute("aria-pressed",i===(sel.c||0)));
  const I=[];if(sel.t!=="trap"&&isFinite(d))I.push(_t("罠の中心から約{0}マス",d.toFixed(1)));
  if(G)I.push(sel.t==="trap"?_t("中心 X:{0} Y:{1}",sel.x+1+G[0],sel.y+1+G[1]):"X:"+(sel.x+G[0])+" Y:"+(sel.y+G[1]));
  $("brInfo").textContent=I.join(EN?" / ":"／")}
 const a=anchor();["brX","brY"].forEach((id,i)=>{if(document.activeElement!==$(id))$(id).value=G?a[i]+G[i]:""});
 $("brList").disabled=!G}
function listSaves(){const b=$("brSaves");b.textContent="";
 if(!saves.length){const p=document.createElement("p");p.className="note";p.textContent=_t("まだ保存した配置はないﾖ。");b.append(p)}
 saves.forEach((s,i)=>{const r=document.createElement("div"),t=document.createElement("b"),o=document.createElement("button"),d=document.createElement("button");
  r.className="br-sv";t.textContent=s.n;o.className=d.className="pill ghost";o.textContent=_t("開く");d.textContent=_t("消す");
  o.onclick=()=>{mark();if(unpack(s.d)){changed();fit();msg(_t("「{0}」を開いたﾖ",s.n))}};
  d.onclick=()=>{if(!d.dataset.ok){d.dataset.ok=1;d.textContent=_t("本当に消す？");setTimeout(()=>{delete d.dataset.ok;d.textContent=_t("消す")},4000);return}saves.splice(i,1);store();listSaves()};
  r.append(t,o,d);b.append(r)})}

const calm=matchMedia("(prefers-reduced-motion:reduce)");
/* ---------- だれがどこ？ ----------
   名前を打つと、合う都市だけ光ってほかはうすくなる。一覧の名前を押すと、その場所へ飛ぶ */
const norm=t=>t.normalize("NFKC").toLowerCase().replace(/\s/g,"");
function jump(o){seek=new Set([o]);sel=o;zoom=Math.max(zoom,Math.min(24,W/18));px=py=0;const[a,b,s]=rect(o),v=view(a+s/2,b+s/2);px=W/2-v[0];py=(H-34)/2-v[1];members();panel();draw();
 const q=cv.getBoundingClientRect();if(q.top<60||q.top>innerHeight*.6)window.scrollBy({top:q.top-90,behavior:calm.matches?"auto":"smooth"})}
function members(){const q=norm($("brFind").value),A=O.filter(o=>o.t==="city"&&o.n).sort((a,b)=>dist(a)-dist(b)),M=q?A.filter(o=>norm(o.n).includes(q)):A,b=$("brMem");b.textContent="";
 $("brWho").hidden=!A.length;
 M.forEach(o=>{const e=document.createElement("button"),i=document.createElement("i");e.type="button";i.style.background=color(o);e.append(i,o.n);e.setAttribute("aria-pressed",!!(seek&&seek.size===1&&seek.has(o)));e.onclick=()=>jump(o);b.append(e)});
 $("brNo").hidden=!!M.length;return M}
$("brFind").addEventListener("input",e=>{seek=null;const M=members();if(e.target.value.trim()){seek=new Set(M);sel=null;panel();fit()}draw()});
$("brFind").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.isComposing){const M=members();if(M.length)jump(M[0])}});

/* 道具ボタン。絵はマップと同じ描き方で、小さなキャンバスに描く */
const SVG={hand:'<path d="M6 3.5l12.5 9.2-6 .9 3.4 6.2-2.5 1.3-3.3-6.3L6 19z"/>',del:'<path d="M9 19.5h10M5 14.5l8.5-9 5.5 5-8.3 9H9z"/>'};
function icon(t,c){const keep=[cx,zoom,px,py,rot,flat,sel],k=3,s=TY[t].s;c.width=54*k;c.height=42*k;cx=c.getContext("2d");cx.scale(k,k);rot=0;flat=false;sel=null;px=py=0;zoom={1:15,2:11.5,3:7.2}[s];
 const o={t,x:0,y:0,n:"",c:1},m=view(s/2,s/2);px=27-m[0];py=26-m[1]+({flag:9,hq:0,trap:1,city:0,rock:7}[t]||0);thing(o);[cx,zoom,px,py,rot,flat,sel]=keep}
[["hand",_t("えらぶ")],...KEYS.map(k=>[k,TY[k].n]),["del",_t("消しゴム")]].forEach(([t,n])=>{
 const b=document.createElement("button"),l=document.createElement("span");b.type="button";b.dataset.t=t;l.textContent=n;
 if(TY[t]){const c=document.createElement("canvas");c.setAttribute("aria-hidden","true");icon(t,c);b.append(c);b.title=n+" "+TY[t].s+"×"+TY[t].s}
 else{b.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${SVG[t]}</svg>`;b.title=n}
 b.append(l);b.onclick=()=>{tool=t;sel=null;panel();draw()};$("brTools").append(b)});
COL.forEach((c,i)=>{const b=document.createElement("button");b.type="button";b.title=CN[i];b.setAttribute("aria-label",CN[i]);if(c)b.style.background=c;else b.textContent=CN[0];
 b.onclick=()=>{if(!sel)return;mark();sel.c=i;changed()};$("brCols").append(b)});
$("brName").addEventListener("focus",mark);
$("brName").addEventListener("input",e=>{if(sel){sel.n=e.target.value.slice(0,20);store();members();draw()}});
$("brName").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.isComposing)e.target.blur()});
$("brDel").onclick=remove;
$("brUndo").onclick=()=>step(undo,redo);$("brRedo").onclick=()=>step(redo,undo);
$("brIn").onclick=()=>zoomAt(1.3,W/2,H/2);$("brOutz").onclick=()=>zoomAt(1/1.3,W/2,H/2);$("brFit").onclick=fit;
$("brRot").onclick=()=>{rot=(rot+1)%4;store();fit()};
$("brFlat").onclick=()=>{flat=!flat;changed();fit()};
$("brMake").onclick=()=>{const n=Math.max(1,Math.min(100,Math.round(+$("brN").value)||50));$("brN").value=n;mark();template(+$("brK").value,n);changed();fit();msg(_t("ひな形を作ったﾖ。「戻す」で前の配置に戻れるﾈ"))};
$("brClear").onclick=()=>{mark();O=[];sel=null;changed();msg(_t("ぜんぶ消したﾖ。「戻す」で元に戻せるﾈ"))};
/* 罠の中心の座標を入れると、全部の座標が決まる */
["brX","brY"].forEach(id=>$(id).addEventListener("input",()=>{const x=$("brX").value,y=$("brY").value,a=anchor();G=x!==""&&y!==""&&Number.isInteger(+x)&&Number.isInteger(+y)?[+x-a[0],+y-a[1]]:null;changed()}));
$("brFill").onclick=()=>{const N=$("brNames").value.split(/[\n\t]+/).map(s=>s.trim().slice(0,20)).filter(Boolean);if(!N.length){msg(_t("名前を1行に1人ずつ入れてﾈ"));return}
 const C=O.filter(o=>o.t==="city"&&!o.n).sort((a,b)=>dist(a)-dist(b)),k=Math.min(C.length,N.length);
 if(k){mark();for(let i=0;i<k;i++)C[i].n=N[i];$("brNames").value=N.slice(k).join("\n");changed()}
 msg(N.length>k?_t("{0}人入れたﾖ。都市が{1}つ足りないﾈ",k,N.length-k):_t("{0}人入れたﾖ",k))};
$("brUnname").onclick=()=>{mark();O.forEach(o=>{if(o.t==="city")o.n=""});changed();msg(_t("名前を消したﾖ。「戻す」で元に戻せるﾈ"))};
const copy=async(t,ok)=>{try{await navigator.clipboard.writeText(t);msg(ok)}catch(e){window.prompt(_t("コピーしてね"),t)}};
$("brList").onclick=()=>{if(!G)return;const L=O.filter(o=>o.t==="city"&&o.n).sort((a,b)=>dist(a)-dist(b)).map(o=>`${o.n} X:${o.x+G[0]} Y:${o.y+G[1]}`);
 if(!L.length){msg(_t("名前の入った都市がまだないﾖ"));return}copy(L.join("\n"),_t("{0}人ぶんの座標をコピーしたﾖ",L.length))};
$("brShare").onclick=async()=>{copy(location.origin+location.pathname+(EN?"?lang=en":"")+"#bear="+await encode(),_t("リンクをコピーしたﾖ。開くと同じ配置が見られるﾈ"))};
$("brSave").onclick=()=>{const n=$("brSaveN").value.trim().slice(0,30)||_t("配置 {0}",new Date().toLocaleDateString(EN?"en-US":"ja-JP")),d=pack(),i=saves.findIndex(s=>s.n===n);
 if(i>=0)saves[i].d=d;else saves.unshift({n,d});saves=saves.slice(0,30);$("brSaveN").value="";store();listSaves();msg(_t("「{0}」で保存したﾖ",n))};
/* 画像：いまの向き・見え方のまま、全体を1枚にする */
$("brPng").onclick=async()=>{const keep=[zoom,px,py,sel,cx.getTransform(),cv.width,cv.height,seek],w=1600;sel=seek=null;
 zoom=10;px=py=0;const B=bounds(),h=Math.round(Math.max(900,Math.min(2200,(w-120)*(B[3]-B[1])/(B[2]-B[0])+350)));
 cv.width=w;cv.height=h;cx.setTransform(1,0,0,1,0,0);center(w,h-230,60);py+=165;paint(w,h);
 flakes(w,h,2.6);cx.fillStyle="#fff";cx.textBaseline="alphabetic";cx.textAlign="left";cx.font=`900 50px ${FONT}`;cx.lineJoin="round";cx.strokeStyle=INK;cx.lineWidth=10;cx.strokeText(_t("熊罠の配置"),56,98);cx.fillText(_t("熊罠の配置"),56,98);
 cx.font=`500 24px ${FONT}`;cx.fillText(_t("ホワサバの犬ツール"),58,140);cx.textAlign="right";cx.font=`500 20px ${FONT}`;cx.fillText(_t("個人が作った非公式のツール"),w-48,h-36);
 const bl=await new Promise(r=>cv.toBlob(r,"image/png"));
 [zoom,px,py,sel]=keep;seek=keep[7];cv.width=keep[5];cv.height=keep[6];cx.setTransform(keep[4]);draw();
 if(bl)saveFile(_t("熊罠の配置")+".png",bl,"image/png")};

/* ---------- ふる雪 ----------
   マップの上に重ねた別のキャンバスで動かす（マップ本体は描き直さない）。動きを減らす設定の人には止めて見せる */
const sn=$("brSnow"),sc=sn.getContext("2d");let st=0,sl=0;
function snowing(t){st=0;if(!cv.offsetParent)return;if(t-sl>33){sl=t;if(sn.width!==Math.round(W)||sn.height!==Math.round(H)){sn.width=Math.round(W);sn.height=Math.round(H)}sc.clearRect(0,0,W,H);sc.fillStyle="#fff";
  const n=W<600?40:80;for(let i=0;i<n;i++){const p=SNOW[i],y=(p[1]+t*.000022*p[2])%1,x=p[0]+Math.sin(t*.0004+i)*.012;sc.globalAlpha=.2+p[2]*.3;sc.beginPath();sc.arc(x*W,y*H,p[2]*1.5,0,7);sc.fill()}}
 if(!calm.matches)st=requestAnimationFrame(snowing)}
const snow=()=>{if(!st){sl=-99;st=requestAnimationFrame(snowing)}};calm.addEventListener("change",snow);

/* ---------- 表示 ---------- */
async function link(){const m=location.hash.match(/^#bear=([zj][\w-]+)$/);if(!m)return false;
 history.replaceState(null,"",location.pathname+location.search+"#bear");
 try{const d=await decode(m[1]),old=O.length?pack():null;if(!unpack(d))throw 0;
  /* 自分の作りかけを消さないように、先に保存しておく */
  if(old&&JSON.stringify(old)!==snap()){const n=_t("リンクを開く前の配置");saves=saves.filter(s=>s.n!==n);saves.unshift({n,d:old});listSaves()}
  undo=[];redo=[];changed();fit();msg(_t("共有された配置を開いたﾖ"))}catch(e){msg(_t("このリンクは読めなかったﾖ"))}
 return true}
window.renderBear=function(){
 if(!ready){let d=null;try{d=JSON.parse(localStorage.getItem(KEY))}catch(e){}
  if(d&&Array.isArray(d.saves))saves=d.saves.filter(s=>s&&typeof s.n==="string"&&s.d);
  const had=d&&unpack(d.cur);size();ready=true;if(!had&&!/^#bear=/.test(location.hash))template(1,50);
  listSaves();fit();new ResizeObserver(()=>{size();draw()}).observe(cv);if(document.fonts)document.fonts.ready.then(draw)}
 else size();
 members();panel();draw();snow();link()};
})();
