/* 熊罠の配置ツール（#bear）。ゲーム画面と同じ「斜めから見たマップ」の上で、都市・旗・罠を置いて配置を組む。
   マス数の出どころ（2026-12-23に確認。数字を直すときはここだけ直せばOK）
   ・旗 1×1／領地 7×7：アルテマ「同盟旗の設置方法とメリット」
   ・都市 2×2、同盟罠 3×3、本部 3×3、本部の領地 15×15、大型採取場 3×3、同盟資源 2×2：海外の配置ツール・wiki
   ・地球儀（Frost Sphere）の範囲とバフ：海外wiki・攻略サイト（2026-12-25に確認）。範囲の都市数 8・24・48 は、2×2の都市を敷きつめた数と一致
   座標：マスは右手の世界座標（x, y）。物の位置は「x・yがいちばん小さいマス」で持つ。 */
(function(){
const $=id=>document.getElementById(id),cv=$("brCv");if(!cv)return;
let cx=cv.getContext("2d"); // 道具の絵を描くあいだだけ、別のキャンバスに切り替える
/* s=1辺のマス数, z=領地が中心から何マス広がるか */
const TY={
 city:{n:_t("都市"),s:2},globe:{n:_t("地球儀"),s:2},flag:{n:_t("旗"),s:1,z:3},trap:{n:_t("同盟罠"),s:3},
 hq:{n:_t("本部"),s:3,z:7},mine:{n:_t("大型採取場"),s:3},res:{n:_t("同盟資源"),s:2},rock:{n:_t("置けないマス"),s:1}};
const THICK=.5; // 板の厚み（マス幅の半分に対する比）。名前が読みやすいように、ひかえめにしてある
const KEYS=["city","flag","trap","hq","mine","res","rock","globe"]; // 共有リンクが番号で覚えるので、順番は変えない（足すときは後ろへ）
const COL=[null,"#8fb8f7","#8fdcae","#ffe08a","#ffb27d","#f79a9a","#c9aef2","#ffffff"]; // 0=自動（罠からの近さ）
const CN=["自動","青","緑","黄","オレンジ","赤","紫","白"].map(k=>_t(k));
const AUTO=["#ffa981","#ffd27a","#fff0d0"]; // 自動の色：近い・中くらい・遠い（暖色で、近いほど濃い）
const FIX={flag:"#eef3fd",trap:"#dbe4f6",hq:"#5b7fd0",mine:"#7d8fbd",res:"#a08fc4",rock:"#76819c"};
const LIM=60,MAXO=500;let TILT=.707; // TILT=ひし形の縦÷横。ゲームのマップ画面で、となりのマスとの間隔を測ると 70:49.5
const TEXT='"Zen Kaku Gothic New",system-ui,sans-serif';
const PF='"DotGothic16","Zen Kaku Gothic New",monospace';
const KEY="howasaba_bear";
/* 地球儀のレベル別：r=都市のふちから何マス先まで, n=最大の都市数, d=防衛時の攻撃・防御%, t=訓練速度%, g=採集速度% */
const GL=[null,{r:2,n:8,d:5,t:2,g:5},{r:2,n:8,d:10,t:4,g:10},{r:4,n:24,d:15,t:6,g:15},{r:4,n:24,d:20,t:9,g:20},{r:4,n:24,d:25,t:12,g:25},{r:6,n:48,d:30,t:15,g:30}];
const isC=o=>o.t==="city"||o.t==="globe"; // 地球儀も、名前や色のある都市としてあつかう

/* ---------- 状態 ---------- */
let O=[],G=null,rot=0,flat=false;      // O=置いた物, G=マス(0,0)のゲーム内座標
let zoom=14,px=0,py=0,W=0,H=0;         // zoom=マス幅の半分(px)
let tool="city",sel=null,hover=null,drag=null,undo=[],redo=[],ready=false,raf=0;
let saves=[];
let pix=false,showR=true,lastL=5;      // ドット絵で見る, 地球儀のバフ範囲を出す, 次に置く地球儀のレベル
let seek=null;                         // 名前でさがしているとき、光らせる都市の集まり(Set)

const mid=o=>[o.x+TY[o.t].s/2,o.y+TY[o.t].s/2];
const traps=()=>O.filter(o=>o.t==="trap");
const dist=o=>{const[a,b]=mid(o);let d=Infinity;traps().forEach(t=>{const[c,e]=mid(t);d=Math.min(d,Math.hypot(a-c,b-e))});return d};
const fits=(t,x,y,skip)=>{const s=TY[t].s;if(x<-LIM||y<-LIM||x+s>LIM||y+s>LIM)return false;
 return !O.some(o=>{if(o===skip)return false;const q=TY[o.t].s;return x<o.x+q&&o.x<x+s&&y<o.y+q&&o.y<y+s})};
function color(o){if(!isC(o))return FIX[o.t];if(o.c)return COL[o.c];const d=dist(o);return AUTO[d<=6?0:d<=10?1:2]}
/* 地球儀のバフが届く都市 → レベル。都市の半分（2マス）以上が範囲に入っていれば対象。重なったら高いほうだけ */
const inR=(g,o)=>{const r=GL[g.l].r,w=Math.min(o.x+2,g.x+2+r)-Math.max(o.x,g.x-r),h=Math.min(o.y+2,g.y+2+r)-Math.max(o.y,g.y-r);return o!==g&&w>0&&h>0&&w*h>=2};
function buffs(){const M=new Map();O.forEach(g=>{if(g.t==="globe")O.forEach(o=>{if(isC(o)&&inR(g,o)&&(M.get(o)||0)<g.l)M.set(o,g.l)})});return M}
/* 領地のマス */
function land(){const S=new Set();O.forEach(o=>{const z=TY[o.t].z;if(!z)return;const c=(TY[o.t].s-1)/2,mx=o.x+c,my=o.y+c;
 for(let i=-z;i<=z;i++)for(let j=-z;j<=z;j++)S.add((mx+i)+","+(my+j))});return S}
const outside=(o,S)=>{const s=TY[o.t].s;for(let i=0;i<s;i++)for(let j=0;j<s;j++)if(!S.has((o.x+i)+","+(o.y+j)))return true;return false};

/* ---------- 書き出し・読みこみ ---------- */
const pack=()=>({v:1,o:O.map(o=>[KEYS.indexOf(o.t),o.x,o.y,o.n||"",o.c||0].concat(o.t==="globe"?[o.l]:[])),g:G,r:rot,f:flat?1:0});
/* 共有リンクは他人が作ったものかもしれないので、形を確かめてから入れる */
function unpack(d){if(!d||!Array.isArray(d.o))return false;seek=null;$("brFind").value="";const keep=O;O=[];
 d.o.slice(0,MAXO).forEach(a=>{if(!Array.isArray(a))return;const t=KEYS[a[0]],x=a[1],y=a[2];
  if(t&&Number.isInteger(x)&&Number.isInteger(y)&&fits(t,x,y)){const o={t,x,y,n:String(a[3]||"").slice(0,20),c:COL[a[4]]?a[4]:0};if(t==="globe")o.l=GL[a[5]]?a[5]:1;O.push(o)}});
 if(!O.length&&d.o.length){O=keep;return false}
 G=Array.isArray(d.g)&&d.g.length===2&&d.g.every(Number.isInteger)?[d.g[0],d.g[1]]:null;
 rot=[0,1,2,3].includes(d.r)?d.r:0;flat=!!d.f;sel=null;return true}
function store(){ready&&prep();try{localStorage.setItem(KEY,JSON.stringify({cur:pack(),saves,pix,showR}))}catch(e){msg(_t("この端末に保存できなかったﾖ"))}}
const snap=()=>JSON.stringify(pack());
function mark(){const s=snap();if(undo[undo.length-1]!==s)undo.push(s);if(undo.length>80)undo.shift();redo=[]}
function step(from,to){const now=snap();while(from.length&&from[from.length-1]===now)from.pop();if(!from.length){panel();return}to.push(now);unpack(JSON.parse(from.pop()));changed()}
function changed(){store();members();panel();draw()}

const b64=u=>{let s="";u.forEach(c=>s+=String.fromCharCode(c));return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")};
const un64=s=>Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));
const pipe=async(u,st)=>new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(st)).arrayBuffer());
async function encode(s){const u=new TextEncoder().encode(s);
 try{return "z"+b64(await pipe(u,new CompressionStream("deflate-raw")))}catch(e){return "j"+b64(u)}}
/* 古いiPhone・iPad（iOS 16.3以前）には DecompressionStream がないので、自前でほどく。outの上限は、壊れたリンクで固まらないため */
function inflate(d){let p=0,b=0,n=0;const out=[],bits=k=>{while(n<k){if(p>=d.length)throw 0;b|=d[p++]<<n;n+=8}const v=b&(1<<k)-1;b>>>=k;n-=k;return v};
 const tree=L=>{const c=Array(16).fill(0),o=[0],y=[];L.forEach(l=>{if(l)c[l]++});for(let i=0;i<15;i++)o[i+1]=o[i]+c[i];L.forEach((l,i)=>{if(l)y[o[l]++]=i});return{c,y}};
 const sym=t=>{let c=0,f=0,i=0;for(let l=1;l<16;l++){c|=bits(1);const k=t.c[l];if(c-k<f)return t.y[i+c-f];i+=k;f=f+k<<1;c<<=1}throw 0};
 const LB=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258],LX=[0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0],DB=[1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
 for(let end=0;!end;){end=bits(1);const t=bits(2);
  if(t===0){b=n=0;const l=d[p]|d[p+1]<<8;p+=4;if(!(p+l<=d.length))throw 0;for(let i=0;i<l;i++)out.push(d[p++]);continue}
  if(t===3)throw 0;let A,B;
  if(t===1){A=tree(Array.from({length:288},(_,i)=>i<144?8:i<256?9:i<280?7:8));B=tree(Array(30).fill(5))}
  else{const a=bits(5)+257,c=bits(5)+1,m=bits(4)+4,q=Array(19).fill(0),L=[];for(let i=0;i<m;i++)q[[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15][i]]=bits(3);const T=tree(q);
   while(L.length<a+c){const s=sym(T);if(s<16)L.push(s);else{const v=s===16?L[L.length-1]:0;if(v===undefined)throw 0;for(let r=s===16?3+bits(2):s===17?3+bits(3):11+bits(7);r--;)L.push(v)}}
   A=tree(L.slice(0,a));B=tree(L.slice(a,a+c))}
  for(let s;(s=sym(A))!==256;){if(s<256)out.push(s);else{s-=257;if(!(s<29))throw 0;const l=LB[s]+bits(LX[s]),k=sym(B);if(!(k<30))throw 0;const f=DB[k]+bits(k<4?0:(k>>1)-1);if(f>out.length)throw 0;for(let i=0;i<l;i++)out.push(out[out.length-f])}
   if(out.length>300000)throw 0}}
 return new Uint8Array(out)}
async function decode(s){if(s.length>30000)throw 0;let u=un64(s.slice(1));if(s[0]==="z")u=inflate(u);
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
const high=o=>flat?0:(o&&o.t==="hq"?1.7:1)*THICK*zoom;

/* ---------- 描画 ----------
   だれがどこかを読むのがいちばん大事なので、どれも「少し厚みのある平たい板」で描く。
   光は左奥から当たっている。ふちの照り返しと足もとの影で、のっぺりしないようにする。図形はぜんぶ自作。 */
const rgb=c=>{const n=parseInt(c.slice(1),16);return[n>>16,n>>8&255,n&255]};
const shade=(c,k)=>`rgb(${rgb(c).map(v=>Math.min(255,Math.round(v*k))).join()})`;
function poly(P,f,st,lw){cx.beginPath();P.forEach((p,i)=>i?cx.lineTo(p[0],p[1]):cx.moveTo(p[0],p[1]));cx.closePath();if(f){cx.fillStyle=f;cx.fill()}if(st){cx.strokeStyle=st;cx.lineWidth=lw||1;cx.lineJoin="round";cx.stroke()}}
const quad=(a,b,s,i)=>[view(a+i,b+i),view(a+s-i,b+i),view(a+s-i,b+s-i),view(a+i,b+s-i)]; // 手前・右・奥・左
function glow(x,y,r,c,a){const g=cx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,`rgba(${c},${a})`);g.addColorStop(1,`rgba(${c},0)`);cx.fillStyle=g;cx.fillRect(x-r,y-r,r*2,r*2)}
function paw(x,y,r,c){cx.fillStyle=c;const e=(a,b,w,h)=>{cx.beginPath();cx.ellipse(x+a*r,y+b*r,w*r,h*r,0,0,7);cx.fill()};e(0,.28,.42,.3);e(-.52,-.08,.17,.2);e(-.19,-.34,.17,.21);e(.19,-.34,.17,.21);e(.52,-.08,.17,.2)}
const line=(P,c,w)=>{cx.beginPath();P.forEach((p,i)=>i?cx.lineTo(...p):cx.moveTo(...p));cx.strokeStyle=c;cx.lineWidth=w;cx.lineJoin=cx.lineCap="round";cx.stroke()};
/* 板1枚。i=ふちからの余白, h0=置く高さ, h=厚み。上の面の角を返す */
function slab(a,b,s,i,h0,h,c,on){const z=zoom,Q=quad(a,b,s,i),[F,R,B,L]=Q.map(p=>[p[0],p[1]-h0]),T=[F,R,B,L].map(p=>[p[0],p[1]-h]),[f,q,k,l]=T;
 if(h)[[L,F,l,f,.74,.5],[F,R,f,q,.88,.62]].forEach(([p,e,u,v,t0,t1])=>{const g=cx.createLinearGradient(0,Math.min(u[1],v[1]),0,Math.max(p[1],e[1]));g.addColorStop(0,shade(c,t0));g.addColorStop(1,shade(c,t1));poly([p,e,v,u],g)});
 const g=cx.createLinearGradient(l[0],k[1],q[0],f[1]);g.addColorStop(0,shade(c,1.14));g.addColorStop(.5,c);g.addColorStop(1,shade(c,.9));poly(T,g);
 /* 内側の細い溝と、手前のふちの照り返し */
 const m=mid2(T),n=T.map(p=>[p[0]+(m[0]-p[0])*.1,p[1]+(m[1]-p[1])*.1]);
 line([n[3],n[2],n[1]],"rgba(255,255,255,.75)",Math.max(.5,z*.045));line([n[3],n[0],n[1]],"rgba(70,50,60,.16)",Math.max(.5,z*.045));
 line([l,f,q],"rgba(255,255,255,.8)",Math.max(.7,z*.075));
 if(on)line([f,q,k,l,f],"#16213f",Math.max(2.2,z*.15));return T}
const mid2=T=>[(T[0][0]+T[2][0])/2,(T[0][1]+T[2][1])/2];
function shadow(a,b,s){if(flat)return;const z=zoom;[[.34,.1],[.2,.13],[.08,.16]].forEach(([d,o])=>poly(quad(a,b,s,-d*.35).map(p=>[p[0]+z*d*.9,p[1]+z*d*.8]),`rgba(24,34,78,${o})`))}
function thing(o,ghost){const[a,b,s]=rect(o),z=zoom,t=o.t,c=ghost==="ng"?"#e5484d":color(o),hit=!!(seek&&seek.has(o)),on=o===sel||hit,h=flat?0:THICK*z,k=flat?1:TILT;
 cx.save();if(ghost)cx.globalAlpha=.75;else if(seek&&!hit)cx.globalAlpha=.3;
 const g=view(a+s/2,b+s/2);if(on)glow(g[0],g[1],z*s*1.7,"255,255,255",.85);
 if(!on)shadow(a,b,s);
 const m=mid2(slab(a,b,s,.05,0,h,c,on)),X=m[0],Y=m[1];
 if(t==="hq")slab(a,b,s,.42,h,h*.7,shadeHex(c),false);
 else if(t==="trap"){ // くぼんだ丸い穴と、まわりの杭
  const R=z*1.95*(flat?.72:.74),e=(y,q,f)=>{cx.beginPath();cx.ellipse(X,y,R*q,R*q*k,0,0,7);cx.fillStyle=f;cx.fill()};
  e(Y+z*.06,1.1,"#8d9dc4");e(Y,1.06,"#f7faff");e(Y,.94,"#1f294d");
  cx.save();cx.beginPath();cx.ellipse(X,Y,R*.94,R*.94*k,0,0,7);cx.clip();const w=cx.createRadialGradient(X,Y+z*.5,0,X,Y+z*.4,R);w.addColorStop(0,"#6d83c9");w.addColorStop(1,"#35447c");e(Y+(flat?0:z*.24),.94,w);cx.restore();
  for(let i=0;i<16;i++){const q=i/16*Math.PI*2+.2,x=X+Math.cos(q)*R,y=Y+Math.sin(q)*R*k,w=z*.11,u=z*(flat?.2:.36);poly([[x-w,y+w*.5],[x,y+w],[x,y-u]],"#c3cfea");poly([[x,y+w],[x+w,y+w*.5],[x,y-u]],"#fff")}
  if(!o.n)paw(X,Y+(flat?0:z*.1),z*1.15,"#fff"); // 名前があるときは、穴の中に名前を出す
 }else if(t==="flag"){const u=z*(flat?.62:.8),x=X-z*(flat?.2:.1),y=Y+z*(flat?.38:.08);
  if(!flat){cx.beginPath();cx.ellipse(x+z*.12,y+z*.03,z*.3,z*.13,0,0,7);cx.fillStyle="rgba(24,34,78,.25)";cx.fill()}
  line([[x,y],[x,y-u*1.15]],"#5d6a90",Math.max(1,z*.11));
  poly([[x,y-u*1.15],[x+u*.42,y-u*1.02],[x+u*.42,y-u*.5],[x,y-u*.6]],"#f0605a");poly([[x+u*.42,y-u*1.02],[x+u*.86,y-u*1.08],[x+u*.7,y-u*.8],[x+u*.86,y-u*.52],[x+u*.42,y-u*.5]],"#cf4147")}
 else if(t==="globe"){const w=z*2.2,sp=globeArt(o.l),sm=cx.imageSmoothingEnabled;cx.beginPath();cx.ellipse(X,Y+z*(flat?.1:.02),z*.95,z*.95*k*.6,0,0,7);cx.fillStyle="rgba(24,34,78,.28)";cx.fill();cx.imageSmoothingEnabled=false;cx.drawImage(sp,X-w/2,Y+z*.4-w,w,w);cx.imageSmoothingEnabled=sm}
 else if(t==="rock"){const u=z*.5;poly([[X-u,Y+u*.35],[X,Y+u*.7],[X-u*.1,Y-u*1.1]],"#dfe5f2");poly([[X,Y+u*.7],[X+u,Y+u*.35],[X-u*.1,Y-u*1.1]],"#aab5cf")}
 cx.restore()}
const shadeHex=c=>"#"+rgb(c).map(v=>Math.min(255,Math.round(v*1.12)).toString(16).padStart(2,"0")).join("");
/* 地球儀のドット絵（18×18）。レベル6は金色 */
const LAND=["..................","..................","......####........","....#######..#....","...########.###...","...#######..####..","....#####...####..","....###....#####..",".....##...######..","......##..#####...","......####.####...","......####.###....",".....#####..##....",".....####...#..#..","......###.......#.","......##..........","..................",".................."];
const GA={};function globeArt(l){const k=l===6?1:0;if(GA[k])return GA[k];const c=document.createElement("canvas"),g=c.getContext("2d"),
 P=k?{o:"#6b3f0c",w:["#ffe58a","#f7c13e","#d9921f"],g:["#fff9d6","#fff0a8","#e8b84a"],i:"#ffffff"}:{o:"#17305e",w:["#6fd0ff","#3a9cf0","#2469c4"],g:["#a6ec7c","#5fc95a","#3a9457"],i:"#f4fbff"};
 c.width=c.height=18;for(let y=0;y<18;y++)for(let x=0;x<18;x++){const d=Math.hypot(x-8.5,y-8.5);if(d>9)continue;const s=Math.hypot(x-6,y-5.5),t=s<5?0:s<9.2?1:2;
  g.fillStyle=d>8?P.o:(y<3||y>15)&&d<=8?P.i:P[LAND[y][x]==="#"?"g":"w"][t];g.fillRect(x,y,1,1)}
 g.fillStyle="#fff";g.fillRect(4,4,2,1);g.fillRect(4,5,1,1);return GA[k]=c}
/* 名前。1〜3行に分けて、ひし形（平面のときは四角）に入るいちばん大きい字にする */
function label(o){const FONT=pix?PF:TEXT;if(o.t==="globe"){const[a,b,s]=rect(o),z=zoom,m=view(a+s/2,b+s/2),Y=m[1]-high(o)+z*(flat?1.1:.78),t=o.n||_t("地球儀{0}",o.l);
  cx.globalAlpha=seek&&!seek.has(o)?.3:1;cx.font=`${pix?400:700} 20px ${FONT}`;const fs=Math.min(z*.78,z*3.1*20/cx.measureText(t).width);if(fs>=3){cx.font=`${pix?400:700} ${fs}px ${FONT}`;cx.textAlign="center";cx.textBaseline="middle";cx.lineJoin="round";cx.lineWidth=fs*.3;cx.strokeStyle="#fff";cx.strokeText(t,m[0],Y);cx.fillStyle="#1c2136";cx.fillText(t,m[0],Y);
   /* 右下にレベル */
   if(o.n){const f=z*.72,x=m[0]+z*.8,y=Y-z*.95;cx.font=`700 ${f}px ${FONT}`;cx.lineWidth=f*.34;cx.strokeStyle=o.l===6?"#8a5410":"#17305e";cx.strokeText(o.l,x,y);cx.fillStyle="#fff";cx.fillText(o.l,x,y)}}cx.globalAlpha=1;return}
 const T=TY[o.t],t=o.n||(["hq","mine","res"].includes(o.t)?T.n:"");if(!t||T.s<2)return;
 const[a,b,s]=rect(o),z=zoom,m=view(a+s/2,b+s/2),ch=[...t],R=s*z,trap=o.t==="trap";cx.font=`${pix?400:700} 20px ${FONT}`;let L=null,fs=0;
 for(let n=1;n<=3&&n<=ch.length;n++){const q=Math.ceil(ch.length/n),l=[];for(let i=0;i<ch.length;i+=q)l.push(ch.slice(i,i+q).join(""));
  const w=Math.max(...l.map(x=>cx.measureText(x).width))/20,h=l.length*1.06,f=flat?Math.min(R*1.28/w,R*1.25/h):(n>1?1.04:1.1)*R/(w/2+h/2/TILT);if(f>fs*1.04){fs=f;L=l}}
 fs=Math.min(fs*(trap?.52:1),z*1.15);if(fs<3)return;const Y=m[1]-high(o)+(trap&&!flat?z*.1:0);
 cx.globalAlpha=seek&&!seek.has(o)?.3:1;cx.font=`${pix?400:700} ${fs}px ${FONT}`;cx.textAlign="center";cx.textBaseline="middle";cx.fillStyle=isC(o)?"#1c2136":"#fff";
 L.forEach((x,i)=>{const y=Y+(i-(L.length-1)/2)*fs*1.06+fs*.04;cx.fillText(x,m[0],y);if(pix){cx.strokeStyle=cx.fillStyle;cx.lineWidth=fs*.035;cx.strokeText(x,m[0],y)}});cx.globalAlpha=1}
/* 地球儀のバフ範囲。えらんでいる地球儀は濃く出す */
const rangeOf=o=>{const r=GL[o.l].r,x=o.x-r,y=o.y-r,s=2+r*2;return[proj(x,y),proj(x+s,y),proj(x+s,y+s),proj(x,y+s)].map(p=>[p[0],p[1]-high()])}; // 板の上の面の高さに出す
const ranges=ex=>O.concat(ex&&ex[0].t==="globe"?[ex[0]]:[]).filter(o=>o.t==="globe"&&(showR||o===sel));
function paint(w,h,ex){if(pix){paintPix(w,h,ex);return}
 const S=land(),E=LIM;
 const g=cx.createLinearGradient(0,0,0,h);g.addColorStop(0,"#4c659f");g.addColorStop(1,"#8099c9");cx.fillStyle=g;cx.fillRect(0,0,w,h);
 {const c=proj(...anchor().map(v=>v+.5));glow(c[0],c[1],zoom*30,"190,214,255",.55)} // 罠のまわりを明るく
 cx.strokeStyle="rgba(225,238,255,.16)";cx.lineWidth=.7;cx.beginPath();for(let i=-E;i<=E;i++){cx.moveTo(...proj(i,-E));cx.lineTo(...proj(i,E));cx.moveTo(...proj(-E,i));cx.lineTo(...proj(E,i))}cx.stroke();
 poly([proj(-E,-E),proj(E,-E),proj(E,E),proj(-E,E)],null,"rgba(255,255,255,.35)");
 if(S.size){cx.beginPath();S.forEach(k=>{const[x,y]=k.split(",").map(Number);[[x,y],[x+1,y],[x+1,y+1],[x,y+1]].forEach((p,i)=>{const q=proj(...p);i?cx.lineTo(...q):cx.moveTo(...q)});cx.closePath()});cx.fillStyle="rgba(214,229,255,.36)";cx.fill();
  cx.beginPath();S.forEach(k=>{const[x,y]=k.split(",").map(Number);if((x+y)&1)return;[[x,y],[x+1,y],[x+1,y+1],[x,y+1]].forEach((p,i)=>{const q=proj(...p);i?cx.lineTo(...q):cx.moveTo(...q)});cx.closePath()});cx.fillStyle="rgba(255,255,255,.09)";cx.fill();
  cx.beginPath();S.forEach(k=>{const[x,y]=k.split(",").map(Number);[[-1,0,x,y,x,y+1],[1,0,x+1,y,x+1,y+1],[0,-1,x,y,x+1,y],[0,1,x,y+1,x+1,y+1]].forEach(e=>{if(!S.has((x+e[0])+","+(y+e[1]))){cx.moveTo(...proj(e[2],e[3]));cx.lineTo(...proj(e[4],e[5]))}})});[[8,.14],[2,1]].forEach(q=>{cx.lineWidth=q[0];cx.strokeStyle=`rgba(236,245,255,${q[1]})`;cx.stroke()})}
 /* 奥から手前へ。どれも正方形で重ならないので、中心の位置だけで前後が決まる */
 const L=order();L.forEach(o=>thing(o));if(ex)thing(...ex);
 ranges(ex).forEach(o=>{const P=rangeOf(o),on=o===sel||(ex&&o===ex[0]),c=o.l===6?"255,214,92":"64,222,255";cx.save();poly(P,`rgba(${c},${on?.26:.15})`);cx.setLineDash([zoom*.55,zoom*.4]);poly(P,null,`rgba(${c},1)`,Math.max(1.4,zoom*(on?.2:.13)));cx.restore()});
 L.forEach(label)}
const order=()=>O.map(o=>{const r=rect(o);return[r[0]+r[1]+r[2],o]}).sort((p,q)=>q[0]-p[0]).map(p=>p[1]);
/* ---------- ドット絵で見る ----------
   小さなキャンバスに1ドットずつ描いて、にじませずに拡大する。名前だけは読めるように、拡大したあとで書く */
const Z0=8,PT=.75,INK="#1d2a52",off=document.createElement("canvas"),oc=off.getContext("2d");
function pixel(w,h,fn){const K=[cx,zoom,px,py],q=zoom/Z0,ox=Math.round(px/q),oy=Math.round(py/q);
 off.width=Math.ceil(w/q)+3;off.height=Math.ceil(h/q)+3;cx=oc;zoom=Z0;px=ox+1;py=oy+1;fn(off.width,off.height);[cx,zoom,px,py]=K;
 cx.imageSmoothingEnabled=false;cx.drawImage(off,px-ox*q-q,py-oy*q-q,off.width*q,off.height*q);cx.imageSmoothingEnabled=true}
const dot=(x,y,c)=>{cx.fillStyle=c;cx.fillRect(x,y,1,1)};
/* 凸な多角形をにじみなしでぬる。となり同士はすき間なく並ぶ */
function pfill(P,c){cx.fillStyle=c;const Y=P.map(p=>p[1]),a=Math.max(0,Math.ceil(Math.min(...Y)-.5)),b=Math.min(cx.canvas.height,Math.floor(Math.max(...Y)-.5)+1);
 for(let y=a;y<b;y++){const t=y+.5;let l=1e9,r=-1e9;P.forEach((p,i)=>{const q=P[(i+1)%P.length];if((p[1]<=t)!==(q[1]<=t)){const x=p[0]+(q[0]-p[0])*(t-p[1])/(q[1]-p[1]);l=Math.min(l,x);r=Math.max(r,x)}});
  l=Math.round(l);r=Math.round(r);if(r>l)cx.fillRect(l,y,r-l,1)}}
function pline(p,q,c,dash){cx.fillStyle=c;const x=Math.round(p[0]),y=Math.round(p[1]),dx=Math.round(q[0])-x,dy=Math.round(q[1])-y,n=Math.max(Math.abs(dx),Math.abs(dy))||1;
 for(let i=0;i<=n;i++)if(!dash||i%6<4)cx.fillRect(x+Math.round(dx*i/n),y+Math.round(dy*i/n),1,1)}
const pring=(P,c,d)=>P.forEach((p,i)=>pline(p,P[(i+1)%P.length],c,d));
const ART={
 house:["......kk......",".....kwwk.....","....kwwwwk....","...kwwwwwwk...","..kwwwwwwwwk..",".kwwswwwwswwk.","kkssrsssssrskk","..krrrrrrrrk..","..kcyycckkck..","..kcyyccbbck..","..kccccckbck..","..kkkkkkkkkk.."],
 flag:[".kk.......",".krkkk....",".krrrrkkk.",".krrrrrrk.",".krrdrrk..",".krrrrrrk.",".kddddkkk.",".kkkkk....",".kg.......",".kg.......",".kg.......","kkkk......"],
 hq:["..........kk..........",".........krrk.........","..........krrk........","..........kk..........","..kk.....kwwk.....kk..",".kwwk...kwwwwk...kwwk.","kwwwwk.kwwwwwwk.kwwwwk","kbbbbk.kbbbbbbk.kbbbbk",".kccckkkcccccckkkccck.",".kcyckccccyyccccckyck.",".kccckccccyycccccccck.",".kccccccccccccccccccck",".kcyccccckkkkccccccyck",".kccccccckbbkcccccccck",".kccccccckbbkcccccccck",".kkkkkkkkkkkkkkkkkkkk."],
 mine:["......kk........","....kkwwkk......","...kwwwwggk..kk.","..kwwggggdkkkiik","..kggggddddkkiik",".kgggkkkkddkkkk.",".kggkyyyyknddk..","kgggkynnyknddk..","kggkkynnynkkddk.","kggkknnnnnnkddk.","kkkkkkkkkkkkkkk."],
 res:["......kk......",".....kivk.....","..k..kivk.kk..",".kik.kivkkivk.",".kivkkivkkivk.",".kivkkivvkivk.",".kivkiivvkivk.","kiivkiivvkivvk","kivvkiivvkivvk",".kkkkkkkkkkkk."],
 rock:["....kk....","...kwwk...","..kwwggkk.",".kwwgggggk",".kwggggddk","kggggdgddk","kgggdddddk",".kkkkkkkk."],
 paw:["...ww.ww...","...ww.ww...","ww.......ww","ww..www..ww","...wwwww...","..wwwwwww..","..wwwwwww..","...ww.ww..."]};
const INKS={k:INK,w:"#ffffff",s:"#cfe2fb",r:"#ee5a56",d:"#7583ab",c:"#e9c79a",y:"#ffd84f",b:"#5b7fd0",g:"#aebbd8",n:"#4b3a52",i:"#e2c8ff",v:"#a57be0"};
function sprite(n,x,y,map){const A=ART[n],w=A[0].length;x=Math.round(x-w/2);y=Math.round(y-A.length);A.forEach((r,j)=>[...r].forEach((c,i)=>{if(c!=="."&&INKS[c])dot(x+i,y+j,(map&&map[c])||INKS[c])}))}
function pthing(o,ghost){const[a,b,s]=rect(o),t=o.t,c=ghost==="ng"?"#e5484d":color(o),hit=!!(seek&&seek.has(o)),on=o===sel||hit,h=flat?0:Math.round(high(o));
 cx.save();if(ghost)cx.globalAlpha=.75;else if(seek&&!hit)cx.globalAlpha=.3;
 const Q=quad(a,b,s,0).map(p=>p.map(Math.round)),[F,R,B,L]=Q,T=Q.map(p=>[p[0],p[1]-h]),[f,q,k,l]=T,m=mid2(T),X=Math.round(m[0]),Y=Math.round(m[1]);
 if(!flat)pfill(Q.map(p=>[p[0]+3,p[1]+2]),"#5f78ae");
 if(h){pfill([L,F,f,l],shade(c,.74));pfill([F,R,q,f],shade(c,.58))}
 pfill(T,c);const up=(p,q,d,e)=>pline([p[0]+d,p[1]+1],[q[0]-e,q[1]+1],shade(c,1.18));up(l,k,2,0);up(k,q,0,2);
 /* 手前がわに、ドットの市松で影をつける */
 if(!flat)for(let i=0;i<=1;i+=1/(s*Z0)){[[l,f],[f,q]].forEach(([u,v])=>{const x=Math.round(u[0]+(v[0]-u[0])*i),y=Math.round(u[1]+(v[1]-u[1])*i)-2;if((x+y)%2===0&&x>l[0]+2&&x<q[0]-2)dot(x,y,shade(c,.88))})}
 const e=on?"#ffffff":INK;pring(T,INK);if(h){pline(l,L,INK);pline(L,F,INK);pline(F,R,INK);pline(R,q,INK);pline(f,F,INK)}
 if(on){pring(T,e);pline(L,F,e);pline(F,R,e);pline(l,L,e);pline(q,R,e)}
 if(t==="city"){if(!o.n)sprite("house",X,Y+5)}
 else if(t==="globe")cx.drawImage(globeArt(o.l),X-9,Y-13);
 else if(t==="flag")sprite("flag",X+3,Y+2);
 else if(t==="hq")sprite("hq",X,Y+4);
 else if(t==="mine")sprite("mine",X,Y+1);
 else if(t==="res")sprite("res",X,Y+3);
 else if(t==="rock")sprite("rock",X,Y+2);
 else if(t==="trap"){const rx=16,ry=flat?16:12;for(let y=-ry;y<=ry;y++)for(let x=-rx;x<=rx;x++){const d=Math.hypot(x/rx,y/ry);if(d<=1)dot(X+x,Y+y,d>.93?INK:d>.8?"#f4f8ff":d>.72?INK:y<-ry*.3?"#26335f":(x+y&1)&&y<ry*.1?"#2f3f74":"#42559a")}
  for(let i=0;i<12;i++){const w=i/12*Math.PI*2+.26,x=Math.round(X+Math.cos(w)*rx*.88),y=Math.round(Y+Math.sin(w)*ry*.88);dot(x,y-3,INK);dot(x,y-2,"#fff");dot(x-1,y-1,INK);dot(x,y-1,"#fff");dot(x+1,y-1,INK);dot(x,y,"#c3cfea")}
  if(!o.n)sprite("paw",X,Y+5)}
 cx.restore()}
function paintPix(w,h,ex){pixel(w,h,(ow,oh)=>{
  cx.fillStyle="#7f98cb";cx.fillRect(0,0,ow,oh);
  /* 雪原のつぶ。場所はマスで決まるので、地図を動かしてもちらつかない */
  for(let i=-LIM;i<LIM;i+=2)for(let j=-LIM;j<LIM;j+=2){const n=((i*73856093)^(j*19349663))>>>0,p=proj(i+(n%7)/4,j+(n%5)/3).map(Math.round);if(p[0]<0||p[1]<0||p[0]>ow||p[1]>oh)continue;
   if(n%3===0){dot(p[0],p[1],"#a9bde4");dot(p[0]+1,p[1],"#a9bde4")}else if(n%11===1){dot(p[0],p[1],"#fff");dot(p[0]-1,p[1]+1,"#c5d4f0");dot(p[0]+1,p[1]+1,"#c5d4f0");dot(p[0],p[1]+1,"#dfe9fb")}else if(n%4===1)dot(p[0],p[1],"#6d86bb")}
  const S=land(),sq=(x,y)=>[proj(x,y),proj(x+1,y),proj(x+1,y+1),proj(x,y+1)];
  S.forEach(k=>{const[x,y]=k.split(",").map(Number);pfill(sq(x,y),(x+y)&1?"#c3d3f1":"#b4c6ea")});
  S.forEach(k=>{const[x,y]=k.split(",").map(Number);[[-1,0,x,y,x,y+1],[1,0,x+1,y,x+1,y+1],[0,-1,x,y,x+1,y],[0,1,x,y+1,x+1,y+1]].forEach(e=>{if(!S.has((x+e[0])+","+(y+e[1])))pline(proj(e[2],e[3]),proj(e[4],e[5]),"#f6faff")})});
  order().forEach(o=>pthing(o));if(ex)pthing(...ex);
  ranges(ex).forEach(o=>{const P=rangeOf(o),c=o.l===6?"#ffcf3f":"#29c5f2",on=o===sel||(ex&&o===ex[0]);
   if(on){cx.save();cx.globalAlpha=.28;pfill(P,c);cx.restore()}else{cx.save();cx.globalAlpha=.16;pfill(P,c);cx.restore()}
   pring(P,c,true);pring(P.map(p=>[p[0],p[1]-1]),c,true)});});
 order().forEach(label)}


function draw(){if(!ready||raf)return;raf=requestAnimationFrame(()=>{raf=0;let ex=null;
 if(drag&&drag.o&&drag.at&&drag.moved)ex=[drag.at,drag.ok?"ok":"ng"];
 else if(hover&&tool!=="del"&&tool!=="hand"&&!over(hover[0],hover[1])){const p=spot(tool,...unproj(...hover));ex=[{t:tool,x:p.x,y:p.y,c:0,l:lastL},p.ok?"ok":"ng"]}
 paint(W,H,ex)})}

/* 全体が入るように合わせる */
function bounds(){const L=O.length?O:[{t:"trap",x:-6,y:-6}];let a=1e9,b=1e9,c=-1e9,d=-1e9;L.forEach(o=>{const[r,q,s]=rect(o);[[r,q],[r+s,q],[r,q+s],[r+s,q+s]].forEach(p=>{const v=view(...p);a=Math.min(a,v[0]);b=Math.min(b,v[1]-high(o)-(o.t==="flag"&&!flat?zoom*.9:o.t==="globe"?zoom*.8:0));c=Math.max(c,v[0]);d=Math.max(d,v[1])})});return[a,b,c,d]}
function center(w,h,pad){let B=bounds();zoom*=Math.min((w-pad*2)/(B[2]-B[0]),(h-pad*2)/(B[3]-B[1]));if(pix){const k=cx.getTransform().a/Z0,n=Math.floor(zoom*k);if(n>=3)zoom=n/k}zoom=Math.max(3,Math.min(60,zoom));px=py=0;B=bounds();px=w/2-(B[0]+B[2])/2;py=h/2-(B[1]+B[3])/2}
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
 mark();sel={t:tool,x:p.x,y:p.y,n:"",c:0};if(tool==="globe")sel.l=lastL;O.push(sel);changed()}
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
 const S=land(),M=buffs(),n=t=>O.filter(o=>o.t===t).length,out=O.filter(o=>isC(o)&&outside(o,S)).length;
 $("brStat").textContent=_t("都市 {0}・旗 {1}・罠 {2}",n("city")+n("globe"),n("flag"),n("trap"));
 $("brOut").textContent=out?_t("⚠️ 領地からはみ出た都市 {0}",out):"";
 $("brUndo").disabled=!undo.length;$("brRedo").disabled=!redo.length;
 $("brFlat").setAttribute("aria-pressed",flat);
 document.querySelectorAll("#brTools button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.t===tool));
 const has=!!sel;$("brSel").hidden=!has;$("brNone").hidden=has;
 if(has){const d=dist(sel);$("brSelT").textContent=TY[sel.t].n;
  if(document.activeElement!==$("brName"))$("brName").value=sel.n;
  $("brNameW").hidden=TY[sel.t].s<2;$("brCols").hidden=$("brGl").hidden=!isC(sel);document.querySelectorAll("#brGl button").forEach((b,i)=>b.setAttribute("aria-pressed",i===(sel.l||0)));
  document.querySelectorAll("#brCols button").forEach((b,i)=>b.setAttribute("aria-pressed",i===(sel.c||0)));
  const I=[];if(sel.t!=="trap"&&isFinite(d))I.push(_t("罠の中心から約{0}マス",d.toFixed(1)));
  if(sel.t==="globe"){const g=GL[sel.l],w=2+g.r*2;I.push(_t("バフ範囲 {0}×{0}マス",w),_t("範囲に入っている都市 {0}",O.filter(o=>isC(o)&&inR(sel,o)).length))}
  if(M.has(sel))I.push(_t("地球儀{0}のバフが届く",M.get(sel)));
  if(G)I.push(sel.t==="trap"?_t("中心 X:{0} Y:{1}",sel.x+1+G[0],sel.y+1+G[1]):"X:"+(sel.x+G[0])+" Y:"+(sel.y+G[1]));
  $("brInfo").textContent=I.join(EN?" / ":"／")}
 const a=anchor();["brX","brY"].forEach((id,i)=>{if(document.activeElement!==$(id))$(id).value=G?a[i]+G[i]:""});
 $("brList").disabled=!G;$("brPix").setAttribute("aria-pressed",pix);$("brNor").setAttribute("aria-pressed",!pix);document.querySelectorAll("#brGt button").forEach((b,i)=>b.setAttribute("aria-pressed",i+1===(sel&&sel.l||lastL)));$("brRng").checked=showR;
 $("brGn").textContent=n("globe")?_t("地球儀 {0}・バフが届く都市 {1}",n("globe"),M.size):""}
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
function members(){const q=norm($("brFind").value),A=O.filter(o=>isC(o)&&o.n).sort((a,b)=>dist(a)-dist(b)),M=q?A.filter(o=>norm(o.n).includes(q)):A,b=$("brMem");b.textContent="";
 $("brWho").hidden=!A.length;
 M.forEach(o=>{const e=document.createElement("button"),i=document.createElement("i");e.type="button";i.style.background=color(o);e.append(i,o.n);e.setAttribute("aria-pressed",!!(seek&&seek.size===1&&seek.has(o)));e.onclick=()=>jump(o);b.append(e)});
 $("brNo").hidden=!!M.length;return M}
$("brFind").addEventListener("input",e=>{seek=null;const M=members();if(e.target.value.trim()){seek=new Set(M);sel=null;panel();fit()}draw()});
$("brFind").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.isComposing){const M=members();if(M.length)jump(M[0])}});

/* 道具ボタン。絵はマップと同じ描き方で、小さなキャンバスに描く */
const SVG={hand:'<path d="M6 3.5l12.5 9.2-6 .9 3.4 6.2-2.5 1.3-3.3-6.3L6 19z"/>',del:'<path d="M9 19.5h10M5 14.5l8.5-9 5.5 5-8.3 9H9z"/>'};
function icon(t,c){const keep=[cx,zoom,px,py,rot,flat,sel,seek],k=3,s=TY[t].s;c.width=54*k;c.height=42*k;cx=c.getContext("2d");cx.scale(k,k);rot=0;flat=false;sel=seek=null;px=py=0;zoom={1:15,2:11.5,3:7.2}[s];
 const o={t,x:0,y:0,n:"",c:4,l:5},m=view(s/2,s/2);px=27-m[0];py=22-m[1]+(t==="globe"?6:2);pix?pixel(54,42,()=>pthing(o)):thing(o);[cx,zoom,px,py,rot,flat,sel,seek]=keep}
[["hand",_t("えらぶ")],...["city","globe",...KEYS.slice(1,-1)].map(k=>[k,TY[k].n]),["del",_t("消しゴム")]].forEach(([t,n])=>{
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
/* 選んだ都市のレベルを変える。何も選んでいなければ、次に置く地球儀のレベルになる */
const setL=l=>{if(sel&&isC(sel)){mark();if(l){sel.t="globe";sel.l=lastL=l}else{sel.t="city";delete sel.l}changed()}else if(l){lastL=l;tool="globe";sel=null;panel();draw()}};
const lvB=(l,t)=>{const b=document.createElement("button");b.type="button";b.textContent=t;b.onclick=()=>setL(l);$("brGl").append(b)};
lvB(0,_t("なし"));for(let l=1;l<=6;l++)lvB(l,l);
$("brGt").innerHTML=GL.map((g,i)=>g?`<tr><th><button type="button">${i}</button></th><td>${2+g.r*2}×${2+g.r*2}</td><td>${g.n}</td><td>+${g.d}%</td><td>+${g.t}%</td><td>+${g.g}%</td></tr>`:"").join("");
document.querySelectorAll("#brGt button").forEach((b,i)=>b.onclick=()=>setL(i+1));
$("brRng").onchange=e=>{showR=e.target.checked;store();draw()};
/* ドット絵で見る。文字のフォントは、使うときだけ読みこむ */
function setPix(v){pix=v;TILT=v?PT:.707;if(v&&!document.getElementById("brPf")){const l=document.createElement("link");l.id="brPf";l.rel="stylesheet";l.href="https://fonts.googleapis.com/css2?family=DotGothic16&display=swap";l.onload=()=>document.fonts.load(`20px "DotGothic16"`,O.map(o=>o.n).join("")+"地球儀本部大型採取場同盟資源熊罠配置0123456789").then(draw,()=>{});document.head.append(l)}
 document.querySelectorAll("#brTools canvas").forEach(c=>icon(c.parentElement.dataset.t,c))}
[["brNor",false],["brPix",true]].forEach(([id,v])=>$(id).onclick=()=>{if(pix===v)return;setPix(v);store();panel();fit()});
$("brFlat").onclick=()=>{flat=!flat;changed();fit()};
$("brMake").onclick=()=>{const n=Math.max(1,Math.min(100,Math.round(+$("brN").value)||50));$("brN").value=n;mark();template(+$("brK").value,n);changed();fit();msg(_t("ひな形を作ったﾖ。「戻す」で前の配置に戻れるﾈ"))};
$("brClear").onclick=()=>{mark();O=[];sel=null;changed();msg(_t("ぜんぶ消したﾖ。「戻す」で元に戻せるﾈ"))};
/* 罠の中心の座標を入れると、全部の座標が決まる */
["brX","brY"].forEach(id=>$(id).addEventListener("input",()=>{const x=$("brX").value,y=$("brY").value,a=anchor();G=x!==""&&y!==""&&Number.isInteger(+x)&&Number.isInteger(+y)?[+x-a[0],+y-a[1]]:null;changed()}));
$("brFill").onclick=()=>{const N=$("brNames").value.split(/[\n\t]+/).map(s=>s.trim().slice(0,20)).filter(Boolean);if(!N.length){msg(_t("名前を1行に1人ずつ入れてﾈ"));return}
 const C=O.filter(o=>isC(o)&&!o.n).sort((a,b)=>dist(a)-dist(b)),k=Math.min(C.length,N.length);
 if(k){mark();for(let i=0;i<k;i++)C[i].n=N[i];$("brNames").value=N.slice(k).join("\n");changed()}
 msg(N.length>k?_t("{0}人入れたﾖ。都市が{1}つ足りないﾈ",k,N.length-k):_t("{0}人入れたﾖ",k))};
$("brUnname").onclick=()=>{mark();O.forEach(o=>{if(isC(o))o.n=""});changed();msg(_t("名前を消したﾖ。「戻す」で元に戻せるﾈ"))};
const copy=async(t,ok)=>{try{await navigator.clipboard.writeText(t);msg(ok)}catch(e){window.prompt(_t("コピーしてね"),t)}};
$("brList").onclick=()=>{if(!G)return;const L=O.filter(o=>isC(o)&&o.n).sort((a,b)=>dist(a)-dist(b)).map(o=>`${o.n} X:${o.x+G[0]} Y:${o.y+G[1]}`);
 if(!L.length){msg(_t("名前の入った都市がまだないﾖ"));return}copy(L.join("\n"),_t("{0}人ぶんの座標をコピーしたﾖ",L.length))};
/* iPhone・iPadは、押してから少しでも待つとコピーを断られるので、リンクは配置が変わるたびに先に作っておく */
let url="",urlN=0;async function prep(){const n=++urlN;url="";const s=await encode(snap());if(n===urlN)url=location.origin+location.pathname+(EN?"?lang=en":"")+"#bear="+s}
$("brShare").onclick=async()=>{if(!url)await prep();const u=url;$("brOutBox").hidden=$("brUrlW").hidden=false;$("brImgW").hidden=true;$("brUrl").value=u;
 try{await navigator.clipboard.writeText(u);msg(_t("リンクをコピーしたﾖ。開くと同じ配置が見られるﾈ"))}catch(e){$("brUrl").focus();$("brUrl").select();msg(_t("下のリンクを長押しして、全部コピーしてﾈ"))}};
$("brUrl").onclick=e=>e.target.select();
$("brSave").onclick=()=>{const n=$("brSaveN").value.trim().slice(0,30)||_t("配置 {0}",new Date().toLocaleDateString(EN?"en-US":"ja-JP")),d=pack(),i=saves.findIndex(s=>s.n===n);
 if(i>=0)saves[i].d=d;else saves.unshift({n,d});saves=saves.slice(0,30);$("brSaveN").value="";store();listSaves();msg(_t("「{0}」で保存したﾖ",n))};
let imgU="";const IOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||(/Mac/.test(navigator.userAgent)&&navigator.maxTouchPoints>1); // iPadはMacと名のる
/* 画像：いまの向き・見え方のまま、全体を1枚にする */
$("brPng").onclick=async()=>{const keep=[zoom,px,py,sel,cx.getTransform(),cv.width,cv.height,seek],w=1600;sel=seek=null;
 zoom=10;px=py=0;const B=bounds(),h=Math.round(Math.max(900,Math.min(2200,(w-120)*(B[3]-B[1])/(B[2]-B[0])+350)));
 cv.width=w;cv.height=h;cx.setTransform(1,0,0,1,0,0);center(w,h-230,60);py+=165;paint(w,h);
cx.fillStyle="#fff";cx.textBaseline="alphabetic";cx.textAlign="left";cx.font=`700 46px ${pix?PF:TEXT}`;cx.fillText(_t("熊罠の配置"),56,98);
 cx.font=`500 24px ${pix?PF:TEXT}`;cx.fillText(_t("ホワサバの犬ツール"),58,140);cx.textAlign="right";cx.font=`500 20px ${pix?PF:TEXT}`;cx.fillText(_t("個人が作った非公式のツール"),w-48,h-36);
 const bl=await new Promise(r=>cv.toBlob(r,"image/png"));
 [zoom,px,py,sel]=keep;seek=keep[7];cv.width=keep[5];cv.height=keep[6];cx.setTransform(keep[4]);draw();
 if(!bl){msg(_t("画像を作れなかったﾖ"));return}
 /* iPhone・iPadはダウンロードだと見つけにくいので、画像を下に出して、共有メニュー（「画像を保存」やLINEなど）も開く */
 if(imgU)URL.revokeObjectURL(imgU);imgU=URL.createObjectURL(bl);$("brImg").src=imgU;$("brOutBox").hidden=$("brImgW").hidden=false;$("brUrlW").hidden=true;
 const nm=_t("熊罠の配置")+".png";
 if(!IOS){saveFile(nm,bl,"image/png");return}
 try{const f=new File([bl],nm,{type:"image/png"});if(navigator.canShare&&navigator.canShare({files:[f]}))await navigator.share({files:[f]})}catch(e){}
 msg(_t("下に画像を出したﾖ。長押しでも保存できるﾈ"))};

/* ---------- 表示 ---------- */
async function link(){const m=location.hash.match(/^#bear=([zj][\w-]+)$/);if(!m)return false;
 history.replaceState(null,"",location.pathname+location.search+"#bear");
 try{const d=await decode(m[1]),old=O.length?pack():null;if(!unpack(d))throw 0;
  /* 自分の作りかけを消さないように、先に保存しておく */
  if(old&&JSON.stringify(old)!==snap()){const n=_t("リンクを開く前の配置");saves=saves.filter(s=>s.n!==n);saves.unshift({n,d:old});listSaves()}
  undo=[];redo=[];changed();fit();msg(_t("共有された配置を開いたﾖ"))}catch(e){msg(_t("このリンクは読めなかったﾖ"))}
 return true}
/* 王城まわりの配置（castle.js）でも使う部品 */
window.HWBear={enc:encode,dec:decode,PF,GL,globeArt};
window.renderBear=function(){
 if(!ready){let d=null;try{d=JSON.parse(localStorage.getItem(KEY))}catch(e){}
  if(d){showR=d.showR!==false;if(d.pix)setPix(true)}
  if(d&&Array.isArray(d.saves))saves=d.saves.filter(s=>s&&typeof s.n==="string"&&s.d);
  const had=d&&unpack(d.cur);size();ready=true;if(!had&&!/^#bear=/.test(location.hash))template(1,50);
  listSaves();fit();new ResizeObserver(()=>{size();draw()}).observe(cv);if(document.fonts)document.fonts.addEventListener("loadingdone",draw);if(document.fonts)document.fonts.ready.then(draw)}
 else size();
 members();panel();draw();prep();link()};
})();
