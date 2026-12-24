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
/* 足りないときに「あと何個」を出す候補（フェーズ番号, 項目） */
const HINT=[[2,"l"],[2,"sp"],[4,"es"],[4,"pt"],[6,"a"],[6,"dp"],[6,"sp"]];
let st={now:"",q:{}};try{const d=JSON.parse(localStorage.getItem(KEY));if(d&&typeof d==="object")st={now:d.now||"",q:d.q&&typeof d.q==="object"?d.q:{}}}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(st))}catch(e){}};
const num=v=>{const n=parseFloat(String(v).normalize("NFKC").replace(/,/g,""));return isFinite(n)&&n>0?Math.min(n,1e12):0};
const f=n=>Math.floor(n+1e-6).toLocaleString("en-US");
const name=r=>_t(r[1],r[4]);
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
function sum(){if(drawn!==phase())build();
 let plan=0;PH.forEach((_,i)=>{const p=pts(i);if(open(i))plan+=p;$("ldS"+i).textContent=open(i)?"+"+f(p):""});
 const now=num(st.now),all=now+plan,left=GOAL-all;
 $("ldAll").textContent=f(all);$("ldBar").style.width=Math.min(100,all/GOAL*100)+"%";
 $("ldDet").textContent=_t("今 {0} ＋ これから {1}",f(now),f(plan));
 $("ldLeft").textContent=left<=0?_t("🎉 この計画で4,000万ポイントにとどくﾖ！"):_t("あと {0} ポイント足りないﾖ",f(Math.ceil(left)));
 const H=$("ldHint");H.textContent="";$("ldHb").hidden=left<=0;
 if(left>0)HINT.forEach(([i,k])=>{if(!open(i))return;const r=PH[i][1].find(x=>x[0]===k),e=document.createElement("li");e.textContent=_t("{0}（第{1}フェーズ）：あと{2}{3}",name(r),i+1,Math.ceil(left/r[3]).toLocaleString("en-US"),_t(r[2]));H.append(e)})}
$("ldNow").value=st.now;$("ldNow").addEventListener("input",e=>{st.now=e.target.value;save();sum()});
$("ldClear").onclick=()=>{const b=$("ldClear");if(!b.dataset.ok){b.dataset.ok=1;b.textContent=_t("本当に消す？");setTimeout(()=>{delete b.dataset.ok;b.textContent=_t("入力をぜんぶ消す")},4000);return}
 delete b.dataset.ok;b.textContent=_t("入力をぜんぶ消す");st={now:"",q:{}};$("ldNow").value="";save();build();sum()};
let tm;window.renderLord=function(){build();sum();clearInterval(tm);tm=setInterval(()=>{if(drawn!==phase())sum()},30000)};
})();
