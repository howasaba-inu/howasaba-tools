/* 冬夜の領主の計画ツール（#lord）。4,000万ポイントの永久カードまで、いつ・何を・どれだけ使うかを決める。
   ポイントと日程の出どころ：ゲーム内の画面（2026-12-25 6:28に確認。第4フェーズの開始まで2時間32分＝9:00）
   次の季節イベントで使い回すときは、START・GOAL・PH を直す（英訳は i18n-en.js） */
(function(){
const $=id=>document.getElementById(id),box=$("ldPh");if(!box)return;
const START=Date.UTC(2026,11,22),DAY=864e5,GOAL=4e7,KEY="howasaba_lord"; // 日本時間の朝9時＝UTCの0時に切り替わる
const SP=["sp","加速（建造・研究・訓練・専門家スキル）","時間",3600];
const TR=[5,7,10,16,23,36,50,68,90,118,140,170];
/* [保存用の名前, 表示, 単位, 1単位のポイント]。保存用の名前は変えない */
const PH=[
 ["実力向上",[["pw","総力アップ（建造・研究・訓練）","総力",1],["ep","エピック募集","回",11000],["ad","上級募集","回",3300],["r","レア英雄の欠片","個",500],["e","エピック英雄の欠片","個",2200],["l","レジェンド英雄の欠片","個",6000]]],
 ["野獣討伐",[["b","氷原の巨獣（集結を発起）","頭",30000],["w","野獣（Lv.1〜30）","頭",9900]]],
 ["英雄成長",[["ep","エピック募集","回",11000],["ad","上級募集","回",3300],["r","レア英雄の欠片","個",500],["e","エピック英雄の欠片","個",2200],["l","レジェンド英雄の欠片","個",6000],SP]],
 ["兵士訓練",TR.map((p,i)=>["t"+(i+1),"Lv.{0}兵士",("人"),p,i+1]).reverse()],
 ["英雄装備",[["es","精錬エナジー源石","個",25000],["pt","英雄専用装備のパーツ","個",50000],["d","ダイヤ","個",10]]],
 ["資源採集",[["m","生肉","個",.01],["wd","木材","個",.01],["c","石炭","個",.05],["i","鉄鉱","個",.2],["pw","総力アップ（建造・研究・訓練）","総力",1]]],
 ["領主装備",[["a","月光琥珀","個",90000],["dp","設計図面","個",9000],["ps","研磨剤","個",1800],["al","合金","個",18],SP]]];
/* 持ち物の欄。[保存用の名前, 表示, 単位, 使える項目]。並びがそのまま「使いやすい順」で、上から目標にとどくまで使う */
const HAVE=[["ep","エピック募集","回",["ep"]],["ad","上級募集","回",["ad"]],["r","レア英雄の欠片","個",["r"]],["e","エピック英雄の欠片","個",["e"]],["can","缶詰（領主の体力）","個",["b"]],
 ["sg","加速（汎用）","時間",["sp"]],["st","加速（訓練）","時間",["sp"]],["so","加速（建造・研究・専門家スキル）","時間",["sp"]],
 ["al","合金","個",["al"]],["ps","研磨剤","個",["ps"]],["dp","設計図面","個",["dp"]],["l","レジェンド英雄の欠片","個",["l"]],["a","月光琥珀","個",["a"]],["es","精錬エナジー源石","個",["es"]],["pt","英雄専用装備のパーツ","個",["pt"]],["d","ダイヤ","個",["d"]]];
const RALLY=25; // 氷原の巨獣の集結1回で使う体力（ジーナなしのとき）
/* 足りないときに「あと何個」を出す候補（フェーズ番号, 項目） */
const HINT=[[2,"l"],[2,"sp"],[4,"es"],[4,"pt"],[6,"a"],[6,"dp"],[6,"sp"]];
const obj=o=>o&&typeof o==="object"&&!Array.isArray(o)?o:{},fresh=d=>({now:d.now||"",goal:d.goal||"",q:obj(d.q),h:obj(d.h),m:Array.isArray(d.m)?d.m.filter(x=>x&&typeof x==="object").slice(0,100).map(x=>({n:String(x.n||""),p:String(x.p||"")})):[]});
let st=fresh({});try{st=fresh(obj(JSON.parse(localStorage.getItem(KEY))))}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(st))}catch(e){}};
const num=v=>{const n=parseFloat(String(v).normalize("NFKC").replace(/,/g,""));return isFinite(n)&&n>0?Math.min(n,1e12):0};
const f=n=>Math.floor(n+1e-6).toLocaleString("en-US");
const name=r=>_t(r[1],r[4]);
const goal=()=>num(st.goal)||GOAL;
const over=()=>Date.now()>=START+7*DAY;
const phase=()=>Math.floor((Date.now()-START)/DAY); // 0〜6。はじまる前は負
const open=i=>over()||i>=phase();
const pts=i=>PH[i][1].reduce((s,r)=>s+num(st.q[i+r[0]]||0)*r[3],0);
const when=i=>{const d=new Date(START+i*DAY);return (d.getUTCMonth()+1)+"/"+d.getUTCDate()+(EN?" 00:00 UTC":" 9:00")};
let drawn=null;
function build(){box.textContent="";drawn=phase();
 PH.forEach(([t,R],i)=>{const d=document.createElement("details"),s=document.createElement("summary"),live=!over()&&i===drawn;d.className="box ld-p";d.open=open(i)&&(!over()&&i<=drawn+1||over());
  const h=document.createElement("b"),m=document.createElement("small"),o=document.createElement("output");h.textContent=_t("第{0}フェーズ：{1}",i+1,_t(t));
  m.textContent=when(i)+_t("〜")+(live?" "+_t("今ここ"):open(i)?"":" "+_t("終わった"));if(live)m.className="on";o.id="ldS"+i;s.append(h,m,o);d.append(s);
  if(!open(i)){const p=document.createElement("p");p.className="note";p.textContent=_t("終わったフェーズなので、合計には入れてないﾖ。");d.append(p)}
  R.forEach(r=>{const l=document.createElement("label"),n=document.createElement("span"),w=document.createElement("small"),q=document.createElement("input"),u=document.createElement("i");l.className="ld-r";
   n.textContent=name(r);w.textContent=r[3]<1?_t("{0}個で10ポイント",f(10/r[3])):_t("1{0}＝{1}ポイント",_t(r[2]),f(r[3]));n.append(w);
   q.className="fld";q.type="text";q.inputMode="decimal";q.placeholder="0";q.value=st.q[i+r[0]]||"";q.disabled=!open(i);u.textContent=_t(r[2]);
   q.addEventListener("input",()=>{if(q.value.trim())st.q[i+r[0]]=q.value;else delete st.q[i+r[0]];save();sum()});l.append(n,q,u);d.append(l)});
  box.append(d)})}
/* 合計。画面のどこを直しても、ここを通る */
function sum(){if(drawn!==phase()){build();have()}
 let plan=0;PH.forEach((_,i)=>{const p=pts(i);if(open(i))plan+=p;$("ldS"+i).textContent=open(i)?"+"+f(p):""});
 const G=goal(),now=num(st.now),all=now+plan,left=G-all;
 $("ldAll").textContent=f(all);$("ldGo").textContent=f(G);$("ldBar").style.width=Math.min(100,all/G*100)+"%";
 $("ldDet").textContent=_t("今 {0} ＋ これから {1}",f(now),f(plan));
 $("ldLeft").textContent=left<=0?_t("🎉 この計画で目標にとどくﾖ！"):_t("あと {0} ポイント足りないﾖ",f(Math.ceil(left)));
 suggest();rank(now,all,G)}
function el(t,x,c){const n=document.createElement(t);if(x!=null)n.textContent=x;if(c)n.className=c;return n}
/* ---- おすすめ計画 ---- */
/* その項目が使えるフェーズ。いくつもあるときは最後の日：足りないぶんだけ使えて、むだが出ない */
const slot=k=>{for(let i=6;i>=0;i--)if(open(i)&&PH[i][1].some(r=>r[0]===k))return i;return -1};
let plan=[];
function make(){const G=goal(),out=[],late=[];let left=G-num(st.now);const h=k=>num(st.h[k]);
 const use=(i,k,src,n,per,frac)=>{if(n<=0)return;const r=PH[i][1].find(x=>x[0]===k),q=left<=0?0:Math.min(n,frac?Math.ceil(left/per*10)/10:Math.ceil(left/per));out.push({i,k,src,n:q,rest:n-q,p:q*per,r});left-=q*per};
 /* 訓練加速は、第4フェーズの兵士訓練に回したほうがポイントが高いことがある */
 const lv=Math.min(12,Math.max(1,Math.round(h("lv"))||10)),ph=h("tph"),tr=TR[lv-1]*ph,go4=open(3)&&tr>3600;
 HAVE.forEach(([k,label,unit,[to]])=>{let n=h(k);if(!n)return;
  if(k==="can"){n=Math.floor(n*(h("cs")||10)/RALLY);if(!n)return}
  if(go4&&(k==="st"||k==="sg")){const per=TR[lv-1],max=Math.floor(n*ph),q=left<=0?0:Math.min(max,Math.ceil(left/per)),hr=q/ph;
   out.push({i:3,k:"t"+lv,src:label,n:q,rest:Math.max(0,n-hr),ru:"時間",p:q*per,r:PH[3][1].find(x=>x[0]==="t"+lv),hr});left-=q*per;return}
  const i=slot(to);if(i<0){late.push(label);return}
  const r=PH[i][1].find(x=>x[0]===to);use(i,to,label,n,r[3],unit==="時間")});
 return {out,left,late}}
const q1=n=>(Math.floor(n*10+1e-6)/10).toLocaleString("en-US");
function suggest(){const P=$("ldPlan"),{out,left,late}=make();plan=out;P.textContent="";const used=out.filter(o=>o.n>0),any=out.length||late.length;
 $("ldPb").hidden=!used.length;
 for(let i=0;i<7;i++){const a=used.filter(o=>o.i===i);if(!a.length)continue;P.append(el("h4",_t("第{0}フェーズ：{1}",i+1,_t(PH[i][0]))+" "+when(i)+_t("〜")));
  const t=el("table");a.forEach(o=>{const r=el("tr");r.append(el("td",o.hr!=null?_t("{0} {1}時間で {2}を訓練",_t(o.src),q1(o.hr),name(o.r)):o.k==="b"?name(o.r):_t(o.src)),el("td",q1(o.n)+" "+_t(o.r[2])),el("td","+"+f(o.p)));t.append(r)});P.append(t)}
 if(any)P.append(el("p",left<=0?_t("🎉 これで目標にとどくﾖ！"):_t("ぜんぶ使っても、あと {0} ポイント足りないﾖ",f(Math.ceil(left))),"ok"));
 const rest=out.filter(o=>o.rest>=.1&&o.k!=="b");if(rest.length)P.append(el("p",_t("使わずに取っておける物：{0}",rest.map(o=>_t(o.src)+" "+q1(o.rest)+_t(o.ru||o.r[2])).join(EN?", ":"、"))));
 if(late.length)P.append(el("p",_t("使えるフェーズが終わった物：{0}",late.map(x=>_t(x)).join(EN?", ":"、")),"note"));
 const H=$("ldHint");H.textContent="";$("ldHb").hidden=left<=0;
 if(left>0)HINT.forEach(([i,k])=>{if(!open(i))return;const r=PH[i][1].find(x=>x[0]===k);H.append(el("li",_t("{0}（第{1}フェーズ）：あと{2}{3}",name(r),i+1,Math.ceil(left/r[3]).toLocaleString("en-US"),_t(r[2]))))})}
function have(){const B=$("ldHave");B.textContent="";
 const row=(k,label,unit,ph,sub)=>{const l=el("label",null,"ld-r"),s=el("span",label),q=el("input",null,"fld");if(sub)s.append(el("small",sub));q.type="text";q.inputMode="decimal";q.placeholder=ph;q.value=st.h[k]||"";
  q.addEventListener("input",()=>{if(q.value.trim())st.h[k]=q.value;else delete st.h[k];save();suggest()});l.append(s,q,el("i",unit));return l};
 HAVE.forEach(([k,label,unit,[to]])=>{const i=slot(to);B.append(row(k,_t(label),_t(unit),"0",i<0?_t("使えるフェーズは終わったﾖ"):_t("第{0}フェーズで使う",i+1)))});
 const d=el("details",null,"ld-more");d.append(el("summary",_t("くわしい設定（訓練の速さ・缶詰の体力）")),row("lv",_t("訓練する兵士のレベル"),"Lv.","10"),row("tph",_t("加速1時間で訓練できる人数"),_t("人"),"0",_t("入れると、加速を第4フェーズの兵士訓練に回したほうが得か比べるﾖ")),row("cs",_t("缶詰1個で回復する体力"),"","10",_t("巨獣の集結は1回25で計算")));B.append(d)}
$("ldPut").onclick=()=>{const S={};plan.forEach(o=>{if(o.n>0)S[o.i+o.k]=(S[o.i+o.k]||0)+o.n});Object.keys(st.q).forEach(k=>{if(open(+k[0]))delete st.q[k]});
 for(const k in S)st.q[k]=String(Math.round(S[k]*10)/10);save();build();sum();$("ldPm").textContent=_t("下の計算に入れたﾖ。数は自由に直してﾈ。");setTimeout(()=>{$("ldPm").textContent=""},6000)};
/* ---- みんなのポイント ---- */
function rank(now,all,G){const L=$("ldList"),R=$("ldRank"),A=st.m.filter(x=>x.n.trim()||num(x.p)).map(x=>({n:x.n.trim()||_t("名前なし"),p:num(x.p)}));L.textContent="";R.textContent="";if(!A.length)return;
 const at=v=>1+A.filter(x=>x.p>v).length;R.textContent=_t("自分は今 {0}人中{1}位、計画どおりなら{2}位（ほかの人が今のままのとき）",A.length+1,at(now),at(all));
 A.concat({n:_t("自分"),p:now,me:1}).sort((a,b)=>b.p-a.p||(b.me||0)-(a.me||0)).forEach(x=>L.append(el("li",x.n+"  "+f(x.p)+"  "+(x.p>=G?_t("目標達成"):_t("目標まであと{0}",f(G-x.p))),x.me?"me":"")))}
function members(){const B=$("ldMem");B.textContent="";st.m.forEach((x,i)=>{const d=el("div",null,"ld-m"),n=el("input",null,"fld"),p=el("input",null,"fld"),b=el("button","×");n.type=p.type="text";n.maxLength=30;n.value=x.n;n.placeholder=_t("名前");n.setAttribute("aria-label",_t("名前"));p.inputMode="numeric";p.value=x.p;p.placeholder=_t("ポイント");p.setAttribute("aria-label",_t("ポイント"));b.type="button";b.setAttribute("aria-label",_t("この人を消す"));
  n.addEventListener("input",()=>{x.n=n.value;save();sum()});p.addEventListener("input",()=>{x.p=p.value;save();sum()});b.onclick=()=>{st.m.splice(i,1);save();members();sum()};d.append(n,p,b);B.append(d)});$("ldAdd").hidden=st.m.length>=100}
$("ldAdd").onclick=()=>{st.m.push({n:"",p:""});save();members();$("ldMem").lastChild.querySelector("input").focus()};
[["ldNow","now"],["ldGoal","goal"]].forEach(([i,k])=>{$(i).value=st[k];$(i).addEventListener("input",e=>{st[k]=e.target.value;save();sum()})});
$("ldClear").onclick=()=>{const b=$("ldClear");if(!b.dataset.ok){b.dataset.ok=1;b.textContent=_t("本当に消す？");setTimeout(()=>{delete b.dataset.ok;b.textContent=_t("入力をぜんぶ消す")},4000);return}
 delete b.dataset.ok;b.textContent=_t("入力をぜんぶ消す");st=fresh({});$("ldNow").value=$("ldGoal").value="";save();have();members();build();sum()};
let tm;window.renderLord=function(){build();have();members();sum();clearInterval(tm);tm=setInterval(()=>{if(drawn!==phase())sum()},30000)};
})();
