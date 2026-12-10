const cards={
 yuni:['아야츠노 유니',1300,'#b9d6ff','가벼운 선율', 'EVERYS'],
 huya:['사키하네 후야',1600,'#ff91aa','무대를 휘감는 장난스러운 불꽃.', 'EVERYS'],
 hina:['시라유키 히나',1500,'#f5b3bb','따뜻한 울림이 별의 무대를 감싼다.', 'UNIVERSE'],
 mashiro:['네네코 마시로',1400,'#f0d79b','잔잔한 발걸음 뒤에 숨어 있는 한 수.', 'UNIVERSE'],
 lize:['아카네 리제',2100,'#f2a1a7','강한 목소리가 무대를 채운다. 소환 후 공격력이 높다.', 'UNIVERSE'],
 tabi:['아라하시 타비',1700,'#a1d7ef','나침반이 새로운 무대를 가리킨다.', 'UNIVERSE'],
 shibuki:['텐코 시부키',1800,'#c7b6f1','푸른 구름 사이를 가르는 한 수.', 'cliché'],
 rin:['아오쿠모 린',1700,'#90daaf','반짝이는 기억을 꺼내 무대에 올린다.', 'cliché'],
 nana:['하나코 나나',1600,'#cdb3f4','부드러운 목소리로 시선을 모은다.', 'cliché'],
 riko:['유즈하 리코',1800,'#f2ce91','자신만의 박자로 결투의 흐름을 바꾼다.', 'cliché'],
 toa:['시즈키 토아',1700,'#9ecffc','잔물결이 무대 끝까지 번진다.', 'ABYSS'],
 rang:['코가네 랑',1900,'#ffa592','별빛이 불꽃처럼 터지는 순간.', 'ABYSS'],
 hiyori:['하나요 히요리',1500,'#edb7b3','작은 손짓으로 무대에 생기를 불어넣는다.', 'ABYSS'],
 mary:['토키노 메리',1900,'#f2bae0','운명의 실을 엮어 결투의 흐름을 잇는다.', 'ABYSS'],
 boost:['앙코르',0,'#a0e1db','내 멤버 하나의 공격력 +600.', '효과 · 강화', '✦'],
 ward:['별빛 장막',0,'#c6b5ed','내 멤버 하나에게 파괴를 한 번 막는 장막을 씌웁니다. LP 피해는 그대로 받습니다.', '효과 · 보호', '◈'],
 heal:['별의 응원',0,'#e4c283','내 LP를 최대 800 회복합니다 (상한 4,000).', '효과 · 회복', '✧']
};
const MAX=4000;
const num=n=>Math.max(0,n).toLocaleString('ko-KR');
const decks=[['yuni','mary','boost','ward','shibuki','heal','tabi','hina','rang','nana','toa','rin','riko','mashiro','huya','lize','boost','heal','ward'],['tabi','lize','hina','ward','boost','riko','rin','heal','huya','rang','mashiro','hiyori','nana','mary','toa','yuni','heal','boost','ward']];
function init(){
 const make=i=>({lp:MAX,field:[null,null,null],hand:decks[i].slice(0,4),deck:decks[i].slice(4),plays:0,summoned:false,spell:false});
 const s={sides:[make(0),make(1)],side:0,turn:0,phase:'draw',winner:null,log:[]};
 start(s); return s;
}
function note(s,text){s.log.unshift(text);s.log=s.log.slice(0,8)}
function start(s){if(s.winner!==null)return;s.phase='main';s.turn++;const p=s.sides[s.side];p.plays++;p.summoned=false;p.spell=false;p.field.forEach(c=>{if(c)c.spent=false});if(p.deck.length&&p.hand.length<6)p.hand.push(p.deck.shift());note(s,`${s.side?'AI':'내'} 턴 · 카드 드로우`)}
function next(s){if(s.winner!==null)return;s.side=1-s.side;s.phase='draw';start(s)}
const atk=c=>cards[c.id][1]+c.bonus;
function canPlay(s,i,slot){
 const p=s.sides[s.side],id=p.hand[i];if(s.winner!==null||s.phase!=='main'||!cards[id])return false;
 if(cards[id][1])return !p.summoned&&p.field[slot]===null;
 if(p.spell)return false;
 return id==='heal'||Boolean(p.field[slot]&&(id!=='ward'||!p.field[slot].ward));
}
function play(s,i,slot){
 if(!canPlay(s,i,slot))return null;
 const p=s.sides[s.side],id=p.hand.splice(i,1)[0],c=cards[id];let action;
 if(c[1]){p.summoned=true;p.field[slot]={id,bonus:0,ward:false,spent:false};action='스타 소환'}
 else{p.spell=true;action='효과 발동';if(id==='heal')p.lp=Math.min(MAX,p.lp+800);if(id==='boost')p.field[slot].bonus+=600;if(id==='ward')p.field[slot].ward=true}
 note(s,`${action} · ${c[0]}`);return {id,action};
}
function battle(s){if(s.phase!=='main'||s.sides[s.side].plays<2||s.winner!==null)return false;s.phase='battle';return true}
function canAttack(s,from,to){
 if(s.phase!=='battle'||s.winner!==null)return false;const a=s.sides[s.side].field[from],def=s.sides[1-s.side];
 return Boolean(a&&!a.spent&&(to===-1?!def.field.some(Boolean):def.field[to]));
}
function battleDamage(attackingAtk,defendingAtk,side,lp){
 const direct=defendingAtk===null;
 const delta=direct?attackingAtk:attackingAtk-defendingAtk;
 const amount=Math.abs(delta);
 const loser=delta<0?side:1-side;
 const before=lp[loser];
 const after=Math.max(0,before-amount);
 return {amount,loser,before,after,lpLost:before-after,attackingAtk,defendingAtk,direct};
}
function hit(s,from,to){
 if(!canAttack(s,from,to))return null;const ai=s.side,di=1-ai,a=s.sides[ai].field[from],d=s.sides[di].field[to],av=atk(a),dv=d?atk(d):0;
 a.spent=true;
 function destroy(i,j){const f=s.sides[i].field;if(f[j].ward){f[j].ward=false;note(s,`${cards[f[j].id][0]} · 장막으로 파괴 방지`)}else f[j]=null}
 const result=battleDamage(av,d?dv:null,ai,s.sides.map(side=>side.lp));
 const {amount,loser,after}=result;
 if(!d){s.sides[di].lp=after}
 else if(av===dv){destroy(ai,from);destroy(di,to)}
 else{destroy(loser,loser===ai?from:to);s.sides[loser].lp=after}
 note(s,amount?`${loser?'상대':'내'} LP −${num(amount)}`:'동시 충돌 · LP 변화 없음');
 if(s.sides[loser].lp===0){s.winner=1-loser;s.phase='end'}
 return {...result,card:a.id};
}
function aiPlays(s){
 const p=s.sides[1];const empty=p.field.indexOf(null);let best=-1;
 p.hand.forEach((id,i)=>{if(canPlay(s,i,empty)&&(best<0||cards[id][1]>cards[p.hand[best]][1])&&cards[id][1])best=i});
 if(best>=0)play(s,best,empty);
 const order=p.field.map((c,i)=>[c,i]).filter(([c])=>c).sort((a,b)=>atk(b[0])-atk(a[0]));const target=order[0]?.[1];
 const heal=p.hand.indexOf('heal');if(p.lp<=3200&&canPlay(s,heal,target))play(s,heal,target);else for(const id of (p.plays===1?['ward','boost']:['boost','ward'])){const i=p.hand.indexOf(id);if(canPlay(s,i,target)){play(s,i,target);break}}
}
function aiMove(s){
 const ai=s.sides[1],me=s.sides[0];let best=null;
 ai.field.forEach((c,i)=>{if(!c||c.spent)return;const cnt=me.field.filter(Boolean).length;if(!cnt&&canAttack(s,i,-1)){if(!best||atk(c)>best[2])best=[i,-1,atk(c)];return}
 me.field.forEach((d,j)=>{if(!d)return;const delta=atk(c)-atk(d);if(delta>0&&canAttack(s,i,j)&&(!best||delta>best[2]))best=[i,j,delta]})});
 return best;
}


export {cards,MAX,num,init,note,start,next,atk,canPlay,play,battle,canAttack,hit,aiPlays,aiMove};

export {battleDamage};
