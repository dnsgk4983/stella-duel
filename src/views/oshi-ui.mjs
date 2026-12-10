import {cards,kinds,phases,defaults,provisional,validate,newDuel,legal,apply,ai,currentActor,attackPower} from '../game/core/oshi-rules.mjs';
const $=id=>document.getElementById(id);
const card=id=>cards[id];
const collections={...defaults};
let s=null,selection=null,scheduled=0,first=null;
const art=d=>d.art?'<img src="art/'+d.art+'.webp" alt="" draggable="false">':'';
const button=(key,uid,content,attributes='')=>'<button type="button" data-pick="'+key+'" data-uid="'+uid+'" '+attributes+'>'+content+'</button>';
const oshiIds=Object.keys(cards).filter(id=>cards[id].type==='oshi');
$('assumptions').textContent=provisional;
$('roll-first').addEventListener('click',()=>{
    first=Math.random()<.5?0:1;
    $('roll-first').disabled=true;
    $('first-result').textContent=first===0?'내가 선공입니다. 오시를 고르세요.':'별그림자가 선공입니다. 오시를 고르세요.';
    $('oshi-step').hidden=false;
    setup();
});
$('deck-builder').innerHTML=Object.keys(cards).map(id=>'<label><span>'+card(id).name+' · '+kinds[card(id).type]+'</span><input type="number" name="card-'+id+'" data-count="'+id+'" min="0" max="3" step="1" value="'+collections[id]+'"></label>').join('');
function setup() {
    const selected=$('choices').querySelector('input:checked')?.value;
    const available=oshiIds.filter(id=>collections[id]>0);
    $('choices').innerHTML=oshiIds.map(id=>'<label><input type="radio" name="oshi" value="'+id+'" '+((available.includes(selected)?id===selected:id===available[0])?'checked':'')+(!available.includes(id)?' disabled':'')+'>'+art(card(id))+'<b>'+card(id).name+'</b><small>HP '+card(id).hp+'</small></label>').join('');
    $('deck-size').textContent=Object.values(collections).reduce((n,x)=>n+x,0)+'장';
    try { validate(collections);$('start').disabled=first===null;$('setup-feedback').textContent='';}
    catch(e){$('start').disabled=true;$('setup-feedback').textContent=e.message;}
}
$('deck-builder').addEventListener('input',event=>{
    const input=event.target,id=input.dataset.count;
    if(!id)return;
    collections[id]=input.value===''?0:Number(input.value);
    setup();
});
$('setup-form').addEventListener('submit',event=>{
    event.preventDefault();
    const pick=new FormData(event.currentTarget).get('oshi');
    try {
        if(first===null)return;
        const rival=oshiIds.filter(id=>id!==pick);
        s=newDuel({first,decks:[collections,defaults],oshis:[pick,rival[Math.floor(Math.random()*rival.length)]]});
        $('setup').hidden=true;$('match-view').hidden=false;selection=null;
        render();$('board-title').setAttribute('tabindex','-1');$('board-title').focus();
    } catch(e){$('setup-feedback').textContent=e.message;}
});
$('reset').addEventListener('click',()=>{
    clearTimeout(scheduled);scheduled=0;s=null;selection=null;
    first=null;
    $('roll-first').disabled=false;$('oshi-step').hidden=true;
    $('first-result').textContent='선공을 정한 후 오시를 선택합니다.';
    $('setup').hidden=false;$('match-view').hidden=true;setup();$('roll-first').focus();
});
const values=(p,c)=>'<b>'+card(c.id).name+'</b>'+ (card(c.id).type==='stella'?'<strong>ATK '+attackPower(p,c)+'</strong>':'');
function person(p,a,moves) {
    const attacks=selection?.key==="field-0" ? moves.filter(m=>m.key==="attack"&&m.u===selection.uid) : [];
    const target=id=>a===1&&attacks.some(m=>m.v===id)?" is-target":"";
    const o=card(p.oshi.id);
    const os=button('oshi-'+a,p.oshi.uid,art(o)+'<small>'+(a===0?'내 오시':'상대 오시 · AI')+'</small><b>'+o.name+'</b><strong>HP '+p.hp+' / '+p.cap+(p.layers.length?' · '+p.layers.length+'겹':'')+'</strong><meter value="'+p.hp+'" max="'+p.cap+'" aria-label="오시 HP"></meter>','class="heart'+target(undefined)+'" aria-pressed="'+(selection?.uid===p.oshi.uid)+'"');
    const lane=(items,z,name)=>'<div class="lane '+z+'"><h3>'+name+'</h3><div class="slots">'+Array.from({length:3},(_,i)=>{
        const c=items[i];
        return c?button(z+'-'+a,c.uid,(z==='field'?art(card(c.id)):'')+values(p,c),'class="slot '+(a===0&&moves.some(m=>m.u===c.uid)?'ready':'')+(z==='field'?target(c.uid):'')+'" aria-pressed="'+(selection?.uid===c.uid)+'"'):'<span class="slot empty-slot" aria-label="비어 있음"></span>';
    }).join('')+'</div></div>';
    const resources='<div class="duel_resources"><div class="duel_stack">덱<strong>'+p.deck.length+'</strong></div><div>묘지<strong>'+p.grave.length+'</strong></div></div>';
    const backs=a===1?'<div class="rival_cards" aria-label="상대 손패 '+p.hand.length+'장">'+Array.from({length:Math.min(7,p.hand.length)},()=>'<i aria-hidden="true"></i>').join('')+'<strong>'+p.hand.length+'</strong></div>':'';
    return '<div class="side '+(a===0?'mine':'rival')+'">'+os+lane(p.field,'field','스테이지')+lane(p.support,'support','응원석')+resources+backs+'</div>';
}
function selectedCard(){
    if(!selection||!s)return null;
    const {key,uid}=selection;
    const [zone,owner]=key.split('-');
    const a=owner===undefined?0:Number(owner),p=s.players[a];
    if(zone==='oshi')return p.oshi.uid===uid?p.oshi:null;
    return p[zone]?.find(c=>c.uid===uid);
}
function render(){
    if(!s)return;
    if(selection&&!selectedCard())selection=null;
    const p=s.players[0],r=s.players[1],mine=currentActor(s)===0,moves=legal(s,0);
    const verdict=s.winner===null?null:s.winner===0?'승리 · 상대 오시의 무대가 막을 내립니다.':'패배 · 다시 무대를 준비해 보세요.';
    $('outcome').hidden=!verdict;$('outcome').textContent=verdict??'';
    $('turn-label').textContent='TURN '+String(s.turn).padStart(2,'0')+' · '+(s.active===0?'내 턴':'AI 턴');
    $('phases').innerHTML=phases.map((x,i)=>'<li'+(i===s.phase?' aria-current="step"':'')+'>'+x+'</li>').join('');
    const aim=selection?.key==='field-0'&&moves.some(m=>m.key==='attack'&&m.u===selection.uid);
    $('battlefield').toggleAttribute('data-aiming',aim);
    const center=aim?'공격 대상 선택':s.pending?'공격 대응':s.phase===2?'액션 스테이지':phases[s.phase]+' 페이즈';
    $('battlefield').innerHTML=person(r,1,moves)+'<div class="stage-seal" aria-hidden="true"><span>✦</span>'+center+'<span>✦</span></div>'+person(p,0,moves);
    $('hand-label').textContent='내 손패 '+p.hand.length+'장';
    $('hand').innerHTML=p.hand.map(c=>button('hand',c.uid,art(card(c.id))+'<small>'+kinds[card(c.id).type]+'</small><strong>'+card(c.id).name+'</strong>','class="hand-card '+(moves.some(m=>m.u===c.uid)?'ready':'')+'" data-type="'+card(c.id).type+'" aria-pressed="'+(selection?.uid===c.uid)+'"')).join('');
    $('log').replaceChildren(...s.log.map(m=>Object.assign(document.createElement('li'),{textContent:m})));
    const c=selectedCard(),d=c?card(c.id):null;
    const pane=$('inspect');
    const detail=document.createElement('p');
    detail.textContent=d?d.text:'카드나 오시를 누르면 여기에 효과가 표시돼요. 금빛 테두리는 지금 행동할 수 있다는 뜻이에요.';
    pane.replaceChildren(Object.assign(document.createElement('small'),{textContent:d?kinds[d.type]:'카드 상세'}));
    if(d?.art){
        const image=document.createElement('img');
        image.className='inspect-art';image.src='art/'+d.art+'.webp';image.alt='';
        pane.append(image);
    }
    if(d){
        pane.append(Object.assign(document.createElement('h3'),{textContent:d.name}));
        const stat=d.hp?'기본 HP '+d.hp:d.atk?'기본 공격력 '+d.atk:'';
        if(stat)pane.append(Object.assign(document.createElement('div'),{className:'inspect-context',textContent:stat}));
    }
    pane.append(detail);
    $('mobile-card-note').hidden=!d;
    $('mobile-card-note').textContent=d?d.name+' · '+d.text:'';
    const phase=moves.find(m=>m.key==='next'||m.key==='pass');
    $('next').textContent=phase?.label??(verdict?'결투 종료':'AI 처리 중');
    $('next').disabled=!phase;
    $('next').onclick=phase?()=>dispatch(phase):null;
    $('status').textContent=verdict?'결투가 끝났어요.':s.pending?(mine?'상대 공격 선언! 손패 이벤트를 쓰거나 통과하세요.':'상대가 공격에 대응하는 중'):(mine?(s.phase===2?(s.turn===1?'첫 턴에는 공격할 수 없어요.':'공격할 스텔라를 골라 주세요.'):s.phase===1||s.phase===3?'손패나 스테이지 카드를 골라 행동하세요.':'다음 페이즈로 진행하세요.'):'별그림자가 무대를 준비하고 있어요.');
    if(selection?.key==='field-0'&&moves.some(m=>m.key==='attack'&&m.u===selection.uid)){
        $('status').textContent='분홍색으로 표시된 공격 대상을 고르세요.';
    }
    const options=moves.filter(m=>m.key!=='next'&&m.key!=='pass'&&(
        s.pending ||
        (selection?.key==='oshi-0'?['skill','ult'].includes(m.key):m.u===selection?.uid)
    ));
    $('moves').replaceChildren(...options.map(m=>{
        const e=document.createElement('button');e.type='button';e.textContent=m.label;e.addEventListener('click',()=>dispatch(m));return e;
    }));
    if(s.winner===null&&!mine&&!scheduled){
        scheduled=setTimeout(()=>{
            scheduled=0;
            if(!s||currentActor(s)!==1)return;
            const next=ai(s);
            if(next)dispatch(next,1);
        },380);
    }
}
function dispatch(move,a=0){
    if(!s)return;
    try{
        const next=apply(s,a,move);
        s=next;selection=null;render();
        const judge=$('battlefield');
        judge.removeAttribute('data-fx');
        if(['attack','react','fusion','ult','summon','overlay'].includes(move.key)){
            requestAnimationFrame(()=>requestAnimationFrame(()=>{judge.dataset.fx=move.key;}));
        }
    }catch(e){$('status').textContent=e.message;}
}
$('match-view').addEventListener('click',e=>{
    const node=e.target.closest('[data-pick]');
    if(!node||!s)return;
    const uid=Number(node.dataset.uid),key=node.dataset.pick;
    if(selection?.key==='field-0'&&(key==='field-1'||key==='oshi-1')){
        const m=legal(s,0).find(m=>m.key==='attack'&&m.u===selection.uid&&(key==='oshi-1'?m.v===undefined:m.v===uid));
        if(m){dispatch(m);return;}
    }
    selection={key,uid};render();
    const current=$('match-view').querySelector('[data-pick="'+key+'"][data-uid="'+uid+'"]');
    current?.focus({preventScroll:true});
});
setup();
