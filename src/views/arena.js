import{cards,MAX,num,init,note,start,next,atk,canPlay,play,battle,canAttack,hit,aiPlays,aiMove}from '../game/core/game.mjs';
const $=id=>document.getElementById(id), $$=s=>[...document.querySelectorAll(s)];
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let state=init(), selection=null, attacker=null, inspected='mary', busy=false, generation=0, sfx=false, ctx;
const art=id=>cards[id][1]?`<img src="art/${id}.webp" alt="" draggable="false">`:'';
const cardView=(id,atkValue,ward=false)=>{const c=cards[id];return `<span class="card-name">${c[0]}</span><span class="portrait"><span class="glyph" aria-hidden="true">${c[5]||'✧'}</span>${art(id)}</span><span class="card-foot"><span>${c[1]?'ATK '+num(atkValue??c[1]):'효과'}</span>${ward?'<span class="ward" title="별빛 장막">◈</span>':''}</span>`};
function inspect(id){inspected=id;const c=cards[id];$('inspector').innerHTML=`<div class="inspect-art" style="--accent:${c[2]}"><div class="glyph" aria-hidden="true">${c[5]||'✧'}</div>${art(id)}</div><div><h2>${c[0]}</h2><div class="inspect-type">${c[4]}</div></div><p class="inspect-desc">${c[3]}</p>${c[1]?`<div class="stats">ATK ${num(c[1])}</div>`:''}`;}
function ping(end=410){if(!sfx)return;try{ctx??=new AudioContext();void ctx.resume();const t=ctx.currentTime,osc=ctx.createOscillator(),g=ctx.createGain();osc.type='triangle';osc.frequency.setValueAtTime(end*1.55,t);osc.frequency.exponentialRampToValueAtTime(end,t+.2);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.06,t+.015);g.gain.exponentialRampToValueAtTime(.0001,t+.23);osc.connect(g).connect(ctx.destination);osc.start();osc.stop(t+.25)}catch{}}
const wait=(ms,g)=>new Promise(resolve=>setTimeout(()=>resolve(g===generation),reduced.matches?Math.min(120,ms):ms));
function label(){if(state.winner!==null)return state.winner?'AI 승리':'내 승리';if(state.side)return '별그림자가 행동 중…';if(busy)return '연출 중…';if(selection!==null){const id=state.sides[0].hand[selection];return id==='heal'?'회복 효과를 발동하세요.':cards[id]?.[1]?'빛나는 빈 칸을 눌러 소환하세요.':'빛나는 내 멤버를 눌러 효과를 주세요.'}if(attacker!==null)return state.sides[1].field.some(Boolean)?'상대 멤버를 골라 공격하세요.':'상대 필드의 빈 칸을 눌러 직접 공격하세요.';return state.phase==='main'?'손패에서 카드를 선택하세요.':state.sides[0].field.some(c=>c&&!c.spent)?'공격할 내 멤버를 선택하세요.':'공격 가능한 멤버가 없어요. 턴을 종료하세요.';}
function render(){
 const p=state.sides[0],q=state.sides[1],ours=!state.side&&!busy&&state.winner===null;
 for(const [pre,side]of[['player',p],['rival',q]]){$(pre+'-lp').textContent=num(side.lp);$(pre+'-meter').style.width=side.lp/MAX*100+'%'}
 $('turn').textContent=String(state.turn).padStart(2,'0');$('turn-status').textContent=label();$('arena').dataset.phase=state.phase;$('arena').dataset.turn=state.side?'rival':'you';
 $$('.phases li').forEach(li=>{const active=li.dataset.phase===state.phase;li.classList.toggle('on',active);if(active)li.setAttribute('aria-current','step');else li.removeAttribute('aria-current')});
 $('phase').textContent=state.phase==='battle'?'배틀 진행 중':p.plays===1?'첫 턴 배틀 불가':'배틀 페이즈';
 $('phase').disabled=!ours||state.phase!=='main'||p.plays<2;
 $('end').disabled=!ours;
 $('hand-count').textContent=p.hand.length+'장';$('deck-count').textContent='덱 '+p.deck.length+'장';
 document.querySelector('.enemy-hand').setAttribute('aria-label','상대 손패 '+q.hand.length+'장');
 document.querySelector('.enemy-hand').innerHTML=q.hand.map(()=>'<i></i>').join('');
 $('hand').innerHTML=p.hand.map((id,i)=>`<button class="card" style="--accent:${cards[id][2]}" data-hi="${i}" aria-label="${cards[id][0]} 선택" aria-pressed="${selection===i}" ${ours?'':'disabled'}>${cardView(id)}</button>`).join('');
 $('log').innerHTML=state.log.map(x=>`<li>${x}</li>`).join('');
 for(const [n,k]of[['rival',1],['player',0]])$(n+'-field').innerHTML=state.sides[k].field.map((c,i)=>{
  const target=ours&&k===1&&attacker!==null&&canAttack(state,attacker,c?i:-1);
  const playHere=ours&&k===0&&selection!==null&&canPlay(state,selection,i)&&p.hand[selection]!=='heal';
  const attackable=ours&&k===0&&state.phase==='battle'&&c&&!c.spent;
  const available=target||playHere||attackable||c;
  return `<button class="slot ${c?'':'empty'} ${playHere||attackable?'actionable':''} ${target?'target':''} ${c?.spent?'spent':''} ${k===0&&attacker===i?'selected':''}" data-side="${k}" data-slot="${i}" aria-label="${k?'상대':'내'} ${i+1}번 칸 ${c?cards[c.id][0]:target?'직접 공격':'빈 칸'}" ${available?'':'disabled'}>${c?`<span class="card" style="--accent:${cards[c.id][2]}">${cardView(c.id,atk(c),c.ward)}</span>`:'<span aria-hidden="true">✧</span>'}</button>`
 }).join('');
 if(ours&&selection!==null&&p.hand[selection]==='heal'&&canPlay(state,selection,-1)){
  $('phase').textContent='회복 발동';$('phase').disabled=false;
 }
}

function slotNode(side,index){
    return Number.isInteger(index)&&index>=0?document.querySelector('#'+(side?'rival':'player')+'-field [data-slot="'+index+'"]'):null;
}
function stageFx(kind,title,node,coords){
    const layer=$('stage-fx');
    const fx=document.createElement('div');
    fx.className='stage-action stage-action_'+kind;
    if(node&&!coords){
        const n=node.getBoundingClientRect(), a=$('arena').getBoundingClientRect();
        coords=[n.left+n.width*.5-a.left,n.top+n.height*.5-a.top];
    }
    if(coords){
        fx.style.setProperty('--fx-x',coords[0]+'px');
        fx.style.setProperty('--fx-y',coords[1]+'px');
    }
    if(!['phase','direct'].includes(kind)){
        for(let i=0;i<8;i++){
            const s=document.createElement('i'),a=i*Math.PI/4;
            s.style.setProperty('--sx',(Math.cos(a)*61).toFixed(1)+'px');
            s.style.setProperty('--sy',(Math.sin(a)*61).toFixed(1)+'px');
            s.style.setProperty('--tilt',(i*45)+'deg');
            fx.append(s);
        }
    }
    if(['phase','break','guard','direct','heal'].includes(kind)){
        const sign=document.createElement('b');
        sign.textContent=title;
        fx.append(sign);
    }
    layer.append(fx);
    setTimeout(()=>fx.remove(),reduced.matches?530:780);
}
function drawMotion(){
    const hand=$('hand');
    hand.classList.remove('has-draw');
    void hand.offsetWidth;
    hand.classList.add('has-draw');
    const gen=generation;
    setTimeout(()=>{if(gen===generation)hand.classList.remove('has-draw');},480);
}

function ambience(id,action,slot){const el=$('cutin');el.classList.remove('show');void el.offsetWidth;el.innerHTML=`${art(id)}<div><small>${action}</small><strong>${cards[id][0]}</strong></div>`;el.classList.add('show');const kind=cards[id][1]?'summon':{heal:'heal',ward:'ward',boost:'boost'}[id]||'summon';stageFx(kind,action,slotNode(state.side,slot));ping({summon:520,boost:730,ward:390,heal:610}[kind])}
async function apply(i,j){const r=play(state,i,j);if(!r)return;const gen=generation;selection=null;busy=true;render();ambience(r.id,r.action,j);if(!await wait(705,gen))return;$('cutin').classList.remove('show');busy=false;render();focusControl()}
function focusControl(){if(document.activeElement===document.body)$('end').focus({preventScroll:true})}
async function attack(from,to,gen){
 if(!canAttack(state,from,to))return false;
 const arena=$('arena'), fx=$('impact'), panel=$('battle-result');
 const aSide=state.side?'rival':'player', dSide=state.side?'player':'rival';
 const card=arena.querySelector('#'+aSide+'-field [data-slot="'+from+'"]');
 const target=to<0?$(dSide+'-lp'):arena.querySelector('#'+dSide+'-field [data-slot="'+to+'"]');
 function center(node){const r=node.getBoundingClientRect(),b=arena.getBoundingClientRect();return [r.left+r.width/2-b.left,r.top+r.height/2-b.top];}
 const [x,y]=center(card),[tx,ty]=center(target);
 const dist=Math.hypot(tx-x,ty-y);
 const defender=to<0?null:state.sides[1-state.side].field[to];
 const striker=state.sides[state.side].field[from];
 const defendingWard=Boolean(defender?.ward),strikingWard=Boolean(striker.ward);
 fx.classList.remove('hit');
 fx.style.setProperty('--ax',x+'px');
 fx.style.setProperty('--ay',y+'px');
 fx.style.setProperty('--shot-angle',Math.atan2(ty-y,tx-x)+'rad');
 fx.style.setProperty('--shot-length',dist+'px');
 fx.style.setProperty('--burst-x',Math.max(40,Math.min(arena.clientWidth-40,tx))+'px');
 fx.style.setProperty('--burst-y',Math.max(22,Math.min(arena.clientHeight-22,ty))+'px');
 panel.hidden=false;
 panel.dataset.result='declare';
 panel.textContent='공격 선언';
 fx.innerHTML='<i class="bolt"></i><i class="burst"></i>';
 void fx.offsetWidth;
 fx.classList.add('hit');
 if(!await wait(255,gen))return false;
 const h=hit(state,from,to);
 if(!h)return false;
 ping(135);
 const detail=h.direct?'직접 공격 · ATK '+num(h.attackingAtk):'ATK '+num(h.attackingAtk)+' 대 '+num(h.defendingAtk)+' · 차이 '+num(h.amount);
 const why=h.amount?(h.loser?'상대 LP ':'내 LP ')+num(h.before)+' → '+num(h.after):'LP 변화 없음';
 panel.dataset.result=h.amount?'damage':'tie';
 panel.innerHTML='<small>'+detail+'</small><strong>'+why+'</strong>';
 const aField=state.sides[state.side].field,dField=state.sides[1-state.side].field;
 if(defender&&!dField[to])stageFx('break','카드 파괴',null,[tx,ty]);else if(defendingWard&&defender&&!defender.ward)stageFx('guard','장막 소모',null,[tx,ty]);
 if(!aField[from])stageFx('break','카드 파괴',null,[x,y]);else if(strikingWard&&!striker.ward)stageFx('guard','장막 소모',null,[x,y]);
 if(h.direct)stageFx('direct','직접 공격');
 render();
 if(h.amount){const lp=$(h.loser?'rival-lp':'player-lp').closest('.badge');lp.classList.remove('hp-pulse');void lp.offsetWidth;lp.classList.add('hp-pulse');}
 if(!await wait(690,gen))return false;
 fx.classList.remove('hit');
 panel.hidden=true;
 return true;
}
function showResult(){if(state.winner===null)return;$('result-title').textContent=state.winner?'패배':'승리';$('result-note').textContent=`내 LP ${num(state.sides[0].lp)} · 상대 LP ${num(state.sides[1].lp)}`;if(!$('result').open){if($('guide').open)$('guide').close();$('result').showModal()}}
async function end(){if(busy||state.side||state.winner!==null)return;const gen=generation;busy=true;selection=null;attacker=null;state.phase='end';render();if(!await wait(190,gen))return;next(state);render();if(!await wait(280,gen))return;const before=state.sides[1].field.map(x=>x?.id);aiPlays(state);render();const i=state.sides[1].field.findIndex((x,j)=>x&&before[j]!==x.id);if(i>=0){ambience(state.sides[1].field[i].id,'상대 소환',i);if(!await wait(705,gen))return;$('cutin').classList.remove('show')}
 if(battle(state)){render();let move;while((move=aiMove(state))){if(!await attack(move[0],move[1],gen))return;if(state.winner!==null){showResult();return}}}
 const beforeDraw=state.sides[0].hand.length;next(state);busy=false;render();if(state.sides[0].hand.length>beforeDraw)drawMotion();focusControl();
}
$('hand').addEventListener('click',e=>{const btn=e.target.closest('[data-hi]');if(!btn||state.side||busy||state.winner!==null)return;const i=Number(btn.dataset.hi),id=state.sides[0].hand[i];inspect(id);if(state.phase==='main'){selection=selection===i?null:i;render();$('hand').querySelector(`[data-hi="${i}"]`)?.focus({preventScroll:true})}});
$('arena').addEventListener('click',async e=>{const btn=e.target.closest('[data-slot]');if(!btn)return;const side=Number(btn.dataset.side),i=Number(btn.dataset.slot),c=state.sides[side].field[i];if(c)inspect(c.id);if(busy||state.side||state.winner!==null)return;if(!side&&state.phase==='main'&&selection!==null&&state.sides[0].hand[selection]!=='heal'){await apply(selection,i);return}if(state.phase!=='battle')return;if(!side&&c&&!c.spent){attacker=attacker===i?null:i;render();$('player-field').querySelector(`[data-slot="${i}"]`)?.focus({preventScroll:true});return}
 if(side&&attacker!==null&&canAttack(state,attacker,c?i:-1)){const from=attacker,gen=generation;attacker=null;busy=true;render();if(!await attack(from,c?i:-1,gen))return;busy=false;render();showResult();if(state.winner===null)focusControl()}
});
$('phase').onclick=()=>{if(busy||state.side)return;if(selection!==null&&state.sides[0].hand[selection]==='heal'){void apply(selection,-1);return}if(battle(state)){selection=null;render();stageFx('phase','BATTLE PHASE');$('end').focus({preventScroll:true})}};
$('end').onclick=end;$('rules').onclick=()=>$('guide').showModal();$('close-guide').onclick=()=>$('guide').close();
$('sound').onclick=()=>{sfx=!sfx;$('sound').textContent=sfx?'소리 켜짐':'소리 꺼짐';$('sound').setAttribute('aria-pressed',String(sfx));ping(460)};
function reset(){generation++;busy=false;attacker=null;selection=null;state=init();for(const id of ['guide','result'])if($(id).open)$(id).close();$('cutin').classList.remove('show');$('impact').classList.remove('hit');$('battle-result').hidden=true;inspect('mary');render()}
$('reset').onclick=reset;$('replay').onclick=reset;$('result').addEventListener('cancel',e=>e.preventDefault());
inspect(inspected);render();
