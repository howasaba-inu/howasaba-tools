/* マージの旅の計算ツール（#merge）。エナジー・コインのピース・旅の商隊・旅の記録の星を計算する。
   出どころ：商隊の値段と上限（449日目〜）・星の節目・回復と終わりの時刻は、ゲーム内の画面（2027-01-01 12:00に確認）。
   霧のエナジー、ほかの鯖日数の値段、ピースごとの星とコインは wostools.net（2027-01-01に確認）。
   次の開催で使い回すときは START と、ボードごとに名前が変わる FOG のピース名（と英訳）を直す */
(function(){
const $=id=>document.getElementById(id);if(!$("mgFog"))return;
const H=36e5,START=Date.UTC(2027,0,1),END=START+72*H,SHOP=START+96*H,TICKS=7,KEY="howasaba_merge"; // 回復は8時間ごと。最後の8時間は止まるので、確実な7回だけ数える
/* [晴らすピース, そこまでに使うエナジー（ボードで拾える分を引いた数）, そこまでのコインの目安, 見つかる物]。累計 */
const FOG=[["Lv.5 丸太のイス",3,0,""],["Lv.6 四角いイス",10,0,"苗（1回で出る数が増える）"],["Lv.7 木のイス",20,0,"宝箱"],["Lv.8 布張りのイス",36,1300,"宝箱"],["Lv.9 小さい戸棚",56,2100,"苗（1回で出る数が増える）"],["Lv.10 大きい戸棚",86,3700,"Lv.6のコイン"],["Lv.11 アーチのガラス棚",153,7300,"苗（1回で出る数が増える）"],["Lv.12 ガラスの飾り棚",274,13200,""]];
const COIN=[0,25,65,160,400,1000];
const AGE=["1〜154日目","155〜224日目","225〜322日目","323〜448日目","449日目〜"];
/* [保存用の名前, 表示, アイコンと単価の名前, 1回でもらえる数の単価への倍率, 鯖日数ごとの[値段,上限]] */
const SHOPS=[
 ["hb","宝石ハンドブック","宝石ハンドブック",1,[[125,40],[100,45],[80,50],[65,55],[52,60]]],
 ["ds","宝石図面","宝石図面",1,[[125,40],[100,45],[80,50],[65,55],[52,60]]],
 ["sg","共通の専門家の印","共通の専門家の印",1,[0,[400,10],[400,10],[330,15],[330,15]]],
 ["sl","征服の帆","征服の帆",1,[0,[350,10],[350,10],[330,15],[330,15]]],
 ["bk","学識の書 ×100","学識の書",100,[0,[500,10],[450,10],[380,15],[380,15]]],
 ["pc","ペット宝箱","ペット宝箱",1,[[550,10],[415,12],[335,15],[280,15],[280,20]]],
 ["wm","上級ペット石","上級ペット石",1,[[1650,4],[1250,5],[835,6],[835,6],[835,8]]],
 ["pf","ペットの餌 ×1,000","ペットの餌",1000,[[550,10],[455,12],[385,15],[335,15],[335,20]]],
 ["sp","1時間加速","1分加速",60,[[145,20],[125,20],[100,25],[85,25],[72,25]]],
 ["rs","資源の宝箱","",1,[[50,9999],[50,9999],[50,9999],[50,9999],[50,9999]]],
 ["bd","旅の馬車の建物（暁の島）","",1,[[10000,1],[10000,1],[10000,1],[10000,1],[10000,1]]]];
const WANT={hb:1,ds:1,sg:1,pc:1,wm:1}; // はじめから「ほしい」に入れておく物
/* タイプをえらぶと「ほしい」がこの組に変わる */
const TYPE=[["おまかせ",Object.keys(WANT)],["宝石を上げたい",["ds","hb"]],["専門家を育てたい",["sg","sl","bk"]],["ペットを育てたい",["pc","wm","pf"]]];
const MILE=[[80,"旅の馬車の建物（暁の島）"],[400,"アイコンフレーム"],[800,"ネームプレート"],[1600,"行軍スキン"],[2400,"都市スキン"]];
const ATLAS=[["木材と家具",[1,1,1,1,1,1,1,2,5,10,20,40]],["きのこ料理",[1,1,1,2,5,10,20,40,99]],["きのこの採集",[1,1,1,1,1]],["森のお宝",[2,4,8,16,32]],["コイン",[1,1,1,1,1,1]],["旅エナジー",[1,1,1,1,1]],["宝石の宝箱",[1,1,1,1,10]],["旅の馬車",[4,8,16,32]]];
const sum=a=>a.reduce((x,y)=>x+y,0),FULL=sum(ATLAS.map(a=>sum(a[1])));
const obj=o=>o&&typeof o==="object"&&!Array.isArray(o)?o:{};
const fresh=d=>({v:obj(d.v),c:obj(d.c),q:obj(d.q),w:d.w?obj(d.w):{...WANT},a:obj(d.a)});
let st=fresh({});try{st=fresh(obj(JSON.parse(localStorage.getItem(KEY))))}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(st))}catch(e){}};
const num=v=>{const n=parseInt(String(v==null?"":v).normalize("NFKC").replace(/,/g,""),10);return n>0?Math.min(n,1e9):0};
const f=n=>Math.floor(n).toLocaleString("en-US");
function el(t,x,c){const n=document.createElement(t);if(x!=null)n.textContent=x;if(c)n.className=c;return n}
function row(cells,c){const r=el("tr",null,c);cells.forEach(x=>{const d=el("td");if(x&&x.nodeType)d.append(x);else d.textContent=x;r.append(d)});return r}
const left=ms=>{const m=Math.max(0,Math.ceil(ms/6e4)),d=Math.floor(m/1440),h=Math.floor(m%1440/60);return _t("{0}日{1}時間{2}分",d,h,m%60)};
const at=ms=>{const d=new Date(ms+(EN?0:9*H));return (d.getUTCMonth()+1)+"/"+d.getUTCDate()+" "+d.getUTCHours()+":00"+(EN?" UTC":"")};
const ticks=()=>{let n=0;for(let k=1;k<=TICKS;k++)if(START+k*8*H>Date.now())n++;return n};
/* ---- 残り時間 ---- */
function clock(){const n=Date.now(),t=ticks();
 $("mgEnd").textContent=n>=END?_t("今回のボードは終わったﾖ"):_t("ボードの終わり：{0}（あと{1}）",at(END),left(END-n));
 $("mgShopEnd").textContent=n>=SHOP?_t("旅の商隊も終わったﾖ"):_t("旅の商隊の終わり：{0}（あと{1}）",at(SHOP),left(SHOP-n));
 $("mgNext").textContent=n>=END?"":t?_t("次の回復（+15）：{0}・このあと{1}回",at(START+(TICKS-t+1)*8*H),t):_t("確実な回復はもう終わり。残りを使いきってﾈ");}
/* ---- エナジーと霧 ---- */
function fog(){const t=ticks(),nx=Math.min(8,num(st.v.fog)),base=nx?FOG[nx-1][1]:0,own=num(st.v.en),bt=num(st.v.bt)*5,add=(st.v.f1?10:0)+(st.v.f2?10:0),all=own+bt+add+t*15;
 $("mgSum").textContent=f(all);$("mgDet").textContent=_t("今 {0} ＋ 回復 {1} ＋ 瓶 {2} ＋ 無料の受け取り {3}",f(own),t*15,f(bt),add);
 let reach=nx;while(reach<8&&FOG[reach][1]-base<=all)reach++;
 $("mgGo").textContent=nx>=8?_t("🎉 霧はぜんぶ晴れてるﾖ！"):reach>=8?_t("🎉 最後の霧までとどきそうﾖ！"):reach>nx?_t("霧{0}まで晴らせそうﾅﾘ",reach):_t("今のままだと、次の霧{0}にとどかないかも",nx+1);
 const need=reach<8?FOG[reach][1]-base-all:0;
 $("mgNeed").textContent=need>0?_t("霧{0}まで：あとエナジー{1}（瓶なら{2}本）",reach+1,need,Math.ceil(need/5)):"";
 const B=$("mgFog");B.textContent="";FOG.forEach((x,i)=>B.append(row([_t("霧{0}",i+1),_t(x[0]),i<nx?_t("晴れた"):f(x[1]-base),x[2]?_t("約{0}",f(x[2])):"―",i<nx?"✓":i<reach?_t("とどく"):_t("あと{0}",f(x[1]-base-all))],i<nx?"past":i<reach?"ok":"")))}
/* ---- コインのピース ---- */
function coins(){const n=COIN.map((_,i)=>num(st.c[i])),now=sum(n.map((x,i)=>x*COIN[i]));for(let i=0;i<5;i++){n[i+1]+=Math.floor(n[i]/2);n[i]%=2}return {now,max:sum(n.map((x,i)=>x*COIN[i]))}}
function coin(){const c=coins();$("mgCn").textContent=f(c.now);$("mgCm").textContent=f(c.max);
 $("mgCd").textContent=c.max>c.now?_t("合成してから使うと、{0}コイン多くなるﾖ",f(c.max-c.now)):"";shop()}
/* ---- 旅の商隊 ---- */
const age=()=>{const a=parseInt(st.v.age,10);return a>=0&&a<5?a:4};
const worth=s=>{const u=window.howaUnit,p=s[4][age()];if(!p||!u||!s[2])return 0;return (u(_t(s[0]==="hb"?"宝石図面":s[2]))||0)*s[3]/p[0]*1000}; // ハンドブックは単価がないので、同じ値段で並ぶ図面の単価で見る
const money=()=>num(st.v.coin)+(st.v.inc?coins().max:0);
const qty=s=>{const p=s[4][age()];return p?Math.min(num(st.q[s[0]]),p[1]):0};
function shop(){const A=age(),spent=sum(SHOPS.map(s=>s[4][A]?qty(s)*s[4][A][0]:0)),m=money();
 $("mgUse").textContent=f(spent);$("mgHave").textContent=f(m);
 $("mgRest").textContent=m>=spent?_t("残り {0}コイン",f(m-spent)):_t("{0}コイン足りないﾖ",f(spent-m));$("mgRest").className=m>=spent?"mg-b":"mg-b ng";
 $("mgAll").textContent=_t("資源の宝箱と建物のほかを全部買うと {0}コイン",f(sum(SHOPS.map(s=>s[4][A]&&s[0]!=="rs"&&s[0]!=="bd"?s[4][A][0]*s[4][A][1]:0))))}
const yen=v=>_t("約{0}円",EN?v.toFixed(2):f(v));
/* お得度ランキング。表示の値段が同じなら同じ順位にする */
function rank(){const A=age(),B=$("mgRank"),L=SHOPS.filter(s=>s[4][A]),W=L.map(s=>({s,v:worth(s)})).filter(x=>x.v).sort((a,b)=>b.v-a.v);B.textContent="";let n=0,last="";
 W.forEach((x,i)=>{const y=yen(x.v);if(y!==last)n=i+1;last=y;const d=el("span",_t(x.s[1]));d.append(el("small",_t("{0}コイン・{1}個まで",f(x.s[4][A][0]),f(x.s[4][A][1]))+(x.s[0]==="hb"?_t("（図面と同じとして）"):""),"mg-rs"));B.append(row([(["🥇","🥈","🥉"][n-1]||"")+_t("{0}位",n),d,y],n===1?"ok":""))});
 const no=L.filter(s=>!worth(s)).map(s=>_t(s[1]));$("mgNoRank").textContent=no.length?_t("単価がなくて順位をつけられない物：{0}",no.join(EN?", ":"、")):""}
function list(){rank();const B=$("mgShop"),A=age();B.textContent="";SHOPS.forEach(s=>{const p=s[4][A];if(!p)return;
 const r=el("div",null,"mg-s"),w=el("input"),i=el("span",null,"mg-i"),n=el("label",_t(s[1])),q=el("input",null,"fld"),v=worth(s);
 w.type="checkbox";w.checked=!!st.w[s[0]];w.setAttribute("aria-label",_t("{0}がほしい",_t(s[1])));w.onchange=()=>{st.w[s[0]]=w.checked?1:0;save()};
 if(s[2]&&window.howaIcon)i.innerHTML=window.howaIcon(_t(s[2]),32);else i.textContent=s[0]==="bd"?"🛒":"📦";
 n.append(el("small",_t("{0}コイン・{1}個まで",f(p[0]),f(p[1]))));if(v)n.append(el("small",_t("1,000コインで約{0}円ぶん",EN?v.toFixed(2):f(v))+(s[0]==="hb"?_t("（図面と同じとして）"):"")));
 q.type="text";q.inputMode="numeric";q.placeholder="0";q.id="mgQ"+s[0];n.htmlFor=q.id;q.value=st.q[s[0]]||"";q.oninput=()=>{st.q[s[0]]=q.value;save();shop()};q.onchange=()=>{const k=qty(s);q.value=st.q[s[0]]=k||"";save();shop()};
 r.append(w,i,n,q);B.append(r)});shop()}
TYPE.forEach(([t,k])=>{const b=el("button",_t(t),"pill ghost");b.type="button";b.onclick=()=>{st.w=Object.fromEntries(k.map(x=>[x,1]));save();$("mgAuto").click()};$("mgType").append(b)});
$("mgAuto").onclick=()=>{let m=money();const A=age();st.q={};const W=SHOPS.filter(s=>st.w[s[0]]&&s[4][A]).map((s,i)=>({s,i,v:worth(s)})),top=Math.max(...W.map(x=>x.v),1e-9);W.forEach(x=>{x.r=Math.round(x.v/top*40)}); // 差が2%くらいなら同じとみなして、表の順
 W.sort((a,b)=>b.r-a.r||a.i-b.i).forEach(({s})=>{const p=s[4][A],half=s[0]==="hb"&&st.w.ds?2:1,k=Math.min(p[1],Math.floor(m/p[0]/half));if(k>0){st.q[s[0]]=k;m-=k*p[0]}}); // ハンドブックと図面は両方いるので半分ずつ
 save();list();
 $("mgMsg").textContent=money()?_t("「ほしい」に入れた物を、お得な順に入れたﾖ"):_t("先に、持っている旅コインを入れてﾈ");setTimeout(()=>{$("mgMsg").textContent=""},6000)};
$("mgZero").onclick=()=>{st.q={};save();list()};
/* ---- 旅の記録の星 ---- */
function star(){const s=num(st.v.star),got=sum(ATLAS.map((a,i)=>sum(a[1].slice(0,num(st.a[i]))))),rest=FULL-got,n=MILE.find(m=>m[0]>s),per=num(st.v.per)||100; // 1回の開催でもらえる星。無課金は80〜130が目安（wosguru.com）
 $("mgSr").textContent=f(rest);$("mgSa").textContent=f(s+rest);
 $("mgSn").textContent=n?_t("次は {0}（{1}）まで、あと{2}",f(n[0]),_t(n[1]),f(n[0]-s)):_t("2,400をこえたﾈ！次のラッキー報酬まで、あと{0}",400-(s-2400)%400);
 const B=$("mgMile");B.textContent="";MILE.forEach(m=>{const d=m[0]-s;B.append(row([f(m[0]),_t(m[1]),d<=0?"✓":d<=rest?_t("今の図鑑でとどく"):_t("次から約{0}回",Math.ceil((d-rest)/per))],d<=0?"past":d<=rest?"ok":""))})}
function build(){const P=$("mgPcs");P.textContent="";COIN.forEach((c,i)=>{const l=el("label",i?_t("コインLv.{0}",i+1):_t("金のインゴット")),q=el("input",null,"fld");l.append(el("small",i?_t("1個 {0}",f(c)):_t("2個でコインLv.2")));q.type="text";q.inputMode="numeric";q.placeholder="0";q.value=st.c[i]||"";q.oninput=()=>{st.c[i]=q.value;save();coin()};l.append(q);P.append(l)});
 const S=$("mgAt");S.textContent="";ATLAS.forEach((a,i)=>{const l=el("label",_t(a[0])),s=el("select",null,"fld");l.append(el("small",_t("ぜんぶで{0}",sum(a[1]))));for(let k=0;k<=a[1].length;k++){const o=el("option",k?_t("{0}番目まで",k):_t("まだ"));o.value=k;s.append(o)}s.value=Math.min(num(st.a[i]),a[1].length);s.onchange=()=>{st.a[i]=s.value;save();star()};l.append(s);S.append(l)})}
const IN=[["mgEn","en",fog],["mgBt","bt",fog],["mgNx","fog",fog],["mgCoin","coin",()=>shop()],["mgAge","age",()=>list()],["mgStar","star",star],["mgPer","per",star]],CK=[["mgF1","f1",fog],["mgF2","f2",fog],["mgInc","inc",()=>shop()]];
AGE.forEach((a,i)=>{const o=el("option",_t(a));o.value=i;$("mgAge").append(o)});for(let i=0;i<=8;i++){const o=el("option",i<8?_t("霧{0}",i+1):_t("ぜんぶ晴れた"));o.value=i;$("mgNx").append(o)}
IN.forEach(([i,k,fn])=>$(i).addEventListener("input",e=>{st.v[k]=e.target.value;save();fn()}));CK.forEach(([i,k,fn])=>$(i).addEventListener("change",e=>{st.v[k]=e.target.checked?1:0;save();fn()}));
function fill(){IN.forEach(([i,k])=>{$(i).value=k==="age"?age():k==="fog"?Math.min(8,num(st.v.fog)):st.v[k]||""});CK.forEach(([i,k])=>{$(i).checked=!!st.v[k]})}
$("mgClear").onclick=()=>{const b=$("mgClear");if(!b.dataset.ok){b.dataset.ok=1;b.textContent=_t("本当に消す？");setTimeout(()=>{delete b.dataset.ok;b.textContent=_t("入力をぜんぶ消す")},4000);return}
 delete b.dataset.ok;b.textContent=_t("入力をぜんぶ消す");st=fresh({});save();window.renderMerge()};
let tm;window.renderMerge=function(){fill();build();clock();fog();list();coin();star();clearInterval(tm);tm=setInterval(()=>{if($("v-merge").classList.contains("on")){clock();fog()}},30000)};
})();
