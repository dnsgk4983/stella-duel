export const phases=['드로우','콜','액션','앵콜','엔드'];
export const kinds={oshi:'오시',stella:'스텔라',fandom:'팬덤',event:'이벤트'};
const card=(name,type,text,more={})=>({name,type,text,...more});
export const cards={
    yuni:card('아야츠노 유니','oshi','일반: HP 2 회복. 얼티밋: HP 4 회복하고 1장 드로우.',{hp:24,art:'yuni',skill:'heal'}),
    mary:card('토키노 메리','oshi','일반: 1장 드로우한 뒤, 뽑은 카드를 포함해 손패 1장을 골라 묘지로 보냅니다. 얼티밋: 묘지의 스텔라 1장을 특별 출연시키고 HP 2 회복.',{hp:23,art:'mary',skill:'sew'}),
    shibuki:card('텐코 시부키','oshi','일반: 내 스텔라 1장의 공격력 +1 (이 턴). 얼티밋: 내 스텔라 전원의 공격력 +2 (이 턴).',{hp:25,art:'shibuki',skill:'boost'}),
    hina:card('시라유키 히나','stella','일반 출연.',{atk:3,art:'hina'}),
    mashiro:card('네네코 마시로','stella','일반 출연.',{atk:2,art:'mashiro'}),
    tabi:card('아라하시 타비','stella','일반 출연.',{atk:3,art:'tabi'}),
    nana:card('하나코 나나','stella','일반 출연.',{atk:2,art:'nana'}),
    rin:card('아오쿠모 린','stella','내 스텔라가 없을 때 손패에서 특별 출연 가능. 일반 출연도 가능합니다. 이 이름의 특별 출연은 턴당 1회.',{atk:2,art:'rin',special:true}),
    lize:card('아카네 리제','stella','출연하려면 내 스텔라 1장을 묘지로 보내세요.',{atk:5,art:'lize',tribute:1}),
    toa:card('시즈키 토아','stella','출연하려면 내 스텔라 1장을 묘지로 보내세요.',{atk:5,art:'toa',tribute:1}),
    duet:card('별빛 듀엣','stella','내 스텔라 2종을 소재로 묘지에 보내면 손패에서 융합 출연. 이 방식은 턴당 1회.',{atk:6,art:'huya',fusion:true}),
    banner:card('빛의 응원석','fandom','지속: 내 스텔라의 공격력 +1. 같은 응원은 중복 적용되지 않습니다.'),
    chorus:card('함께 부르는 노래','fandom','발동: 내 오시 HP 2 회복. 이 이름의 효과는 턴당 1회.'),
    lights:card('무대 조명','event','내 스텔라 하나의 공격력 +2 (이 턴). 이 이름의 효과는 턴당 1회.'),
    recall:card('다시, 무대 위로','event','묘지의 스텔라 1장을 빈 칸에 특별 출연시킵니다. 이 이름의 효과는 턴당 1회.'),
    shield:card('커튼 콜','event','상대가 공격을 선언했을 때 손패에서 발동해 그 공격을 취소합니다. 이 이름의 효과는 턴당 1회.'),
    rookie:card('신인 무대','stella','일반 출연.',{atk:2,practice:true}),
    lead:card('오프닝 솔로','stella','일반 출연.',{atk:3,practice:true}),
    guest:card('피날레 게스트','stella','출연하려면 내 스텔라 1장을 묘지로 보내세요.',{atk:4,tribute:1,practice:true}),
    spare:card('깜짝 게스트','stella','내 스텔라가 없을 때 손패에서 특별 출연 가능. 일반 출연도 가능합니다. 이 이름의 특별 출연은 턴당 1회.',{atk:2,special:true,practice:true}),
    gift:card('응원 선물','event','내 오시 HP 2 회복. 이 이름의 효과는 턴당 1회.',{practice:true}),
    flare:card('별빛 탄환','event','상대 오시에게 직접 피해 2. 이 이름의 효과는 턴당 1회.',{practice:true})
};
export const defaults=Object.fromEntries(Object.keys(cards).map(id=>[id,cards[id].type==='oshi'?1:cards[id].practice?0:3]));
export const provisional='시연용 세부 규칙: 오시는 기존 오시 위에만 겹치고 누적 피해는 유지합니다. 스테이지·응원석은 각각 3칸입니다. 선공 첫 턴에는 추가 드로우와 공격을 하지 않습니다. 스텔라가 있으면 일반 직접 공격을 막고, 스텔라끼리는 공격력이 낮은 쪽이 퇴장합니다(동률은 둘 다 퇴장, 오시 피해 없음). 필수 드로우 때 덱이 비어도 패배합니다. 카드와 수치는 테스트용입니다.';
const require=(ok,msg)=>{if(!ok)throw Error(msg);};
export function validate(counts) {
    require(counts!==null&&typeof counts==='object'&&!Array.isArray(counts),'덱 목록을 확인해 주세요.');
    const entries=Object.entries(counts);
    require(entries.every(([id,n])=>Object.hasOwn(cards,id)&&Number.isInteger(n)&&n>=0&&n<=3),'카드별로 0~3장을 넣어 주세요.');
    const size=entries.reduce((n,[,c])=>n+c,0);
    require(size>=40&&size<=60,'덱은 40~60장이어야 해요.');
    require(entries.some(([id,n])=>n&&cards[id].type==='oshi'),'오시 카드를 한 장 이상 넣어 주세요.');
    require(entries.reduce((sum,[id,n])=>sum+(cards[id].type==='oshi'?n:0),0)<=3,'오시 카드는 덱 전체에서 최대 3장이에요.');
    return size;
}
const other=a=>1-a;
const cardDef=c=>cards[c?.id];
const note=(s,message)=>{s.log.unshift(message);s.log.length=Math.min(s.log.length,45);};
const meter=(g,n)=>g.hp=Math.max(0,Math.min(g.cap,g.hp+n));
const nextId=(s,id)=>({id,uid:++s.seq});
const has=(p,k)=>p.used.includes(k);
function take(arr,id){
    const index=arr.findIndex(c=>c.uid===id);
    require(index>=0,'이 카드는 해당 영역에 없어요.');
    return arr.splice(index,1)[0];
}
const named=(p,id)=>p.field.find(c=>c.uid===id);
const inHand=(p,id)=>p.hand.find(c=>c.uid===id);
const canRevive=c=>cardDef(c)?.type==='stella';
const cap=(p,z)=>p[z].length<3;
const action=(key,label,params={})=>({key,label,...params});
const actorName=a=>a===0?'나':'상대';
const call=s=>s.phase===1||s.phase===3;
const power=(p,c)=>cardDef(c).atk+(c.buff??0)+(p.support.some(c=>c.id==='banner')?1:0);
export function attackPower(p,c){return power(p,c);}
export function attackPreview(state,source,u,v){
    const player=state.players[source],rival=state.players[other(source)];
    const attacker=named(player,u),target=named(rival,v);
    if(!attacker||v!==undefined&&!target)return null;
    const attacking=power(player,attacker),defending=target?power(rival,target):null;
    return {attacking,defending,damage:defending===null?attacking:0};
}
function shuffle(v,rng){for(let i=v.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[v[i],v[j]]=[v[j],v[i]];}return v;}
function draw(s,a,mandatory=false){
    const p=s.players[a];
    if(p.deck.length){p.hand.push(p.deck.pop());return true;}
    if(mandatory){s.winner=other(a);note(s,actorName(a)+'의 덱이 비어 결투가 끝났습니다.');}
    return false;
}
export function newDuel({decks=[defaults,defaults], oshis=['yuni','mary'],rng=Math.random,first}={}) {
    require(decks.length===2&&oshis.length===2,'두 플레이어가 필요해요.');
    const lead=first??(rng()<.5?0:1);
    require(lead===0||lead===1,'선공 값이 올바르지 않아요.');
    const s={players:[],active:lead,turn:1,phase:0,winner:null,pending:null,log:[],seq:0};
    s.players=decks.map((list,a)=>{
        validate(list);
        const selected=oshis[a], def=cards[selected];
        require(Boolean(list[selected]&&def?.type==='oshi'),'덱에 들어 있는 오시를 골라 주세요.');
        const deck=Object.entries(list).flatMap(([id,n])=>Array.from({length:n-(id===selected?1:0)},()=>nextId(s,id)));
        return {oshi:nextId(s,selected),layers:[],deck:shuffle(deck,rng),hand:[],grave:[],field:[],support:[],hp:def.hp,cap:def.hp,used:[],ultimate:false};
    });
    for(const a of [0,1])for(let i=0;i<5;i++)draw(s,a);
    note(s,actorName(lead)+' 선공 · 오시 배치 · 손패 5장');
    return s;
}
export const currentActor=s=>s.pending?.actor??s.pending?.defender??s.active;
export function legal(s,a) {
    if(s.winner!==null||a!==currentActor(s))return [];
    const p=s.players[a],r=s.players[other(a)];
    if(s.pending?.kind==='discard'){
        return p.hand.map(c=>action('discard',cardDef(c).name+' · 묘지로',{u:c.uid}));
    }
    if(s.pending){
        return [
            ...p.hand.filter(c=>c.id==='shield'&&!has(p,'shield')).map(c=>action('react','커튼 콜로 방어',{u:c.uid})),
            action('pass','공격 통과')
        ];
    }
    const moves=[action('next',s.phase===4?'턴 넘기기':(s.phase===0?(s.turn===1?'선공 첫 턴 · 드로우 없이 콜':'1장 드로우 · 콜 시작'):phases[s.phase+1]+' 페이즈'))];
    if(call(s)) {
        const revivals=p.grave.filter(canRevive);
        const kind=cardDef(p.oshi).skill;
        if(!has(p,'skill')){
            if(kind==='heal'&&p.hp<p.cap)moves.push(action('skill','일반 스킬로 회복'));
            if(kind==='sew'&&p.deck.length)moves.push(action('skill','일반 스킬 · 드로우 후 1장 버리기'));
            if(kind==='boost')moves.push(...p.field.map(c=>action('skill','일반 스킬 · '+cardDef(c).name+' 강화',{v:c.uid})));
        }
        if(!p.ultimate){
            if(kind==='heal'&&(p.hp<p.cap||p.deck.length))moves.push(action('ult','얼티밋 · 회복과 드로우'));
            if(kind==='sew'&&cap(p,'field'))moves.push(...revivals.map(c=>action('ult','얼티밋 · '+cardDef(c).name+' 소생',{v:c.uid})));
            if(kind==='boost'&&p.field.length)moves.push(action('ult','얼티밋 · 전원 강화'));
        }
        for(const c of p.hand){
            const d=cardDef(c),u=c.uid;
            if(d.type==='oshi'&&d.hp>(p.cap-p.hp))moves.push(action('overlay','오시 위에 겹치기',{u}));
            if(d.type==='fandom'&&cap(p,'support')&&!has(p,'fandom:'+s.phase))moves.push(action('support','응원석에 놓기',{u}));
            if(d.type==='stella'){
                if(d.fusion&&!has(p,'fusion')){
                    p.field.forEach((m,i)=>p.field.slice(i+1).filter(n=>n.id!==m.id).forEach(n=>moves.push(action('fusion','융합 · '+cardDef(m).name+' / '+cardDef(n).name,{u,v:m.uid,w:n.uid}))));
                } else if(!d.fusion&&!has(p,'stella:'+s.phase)){
                    if(d.tribute)p.field.forEach(m=>moves.push(action('summon','출연 · '+cardDef(m).name+'를 소재로',{u,v:m.uid})));
                    else if(cap(p,'field'))moves.push(action('summon','일반 출연',{u}));
                }
                if(d.special&&!has(p,'special:'+c.id)&&!p.field.length)moves.push(action('special','특별 출연',{u}));
            }
            if(!has(p,c.id)&&c.id==='recall'&&cap(p,'field'))moves.push(...revivals.map(x=>action('event','소생 · '+cardDef(x).name,{u,v:x.uid})));
            if(!has(p,c.id)&&c.id==='lights')moves.push(...p.field.map(x=>action('event','조명 · '+cardDef(x).name,{u,v:x.uid})));
            if(!has(p,c.id)&&c.id==='gift'&&p.hp<p.cap)moves.push(action('event','응원 선물 · 오시 HP 2 회복',{u}));
            if(!has(p,c.id)&&c.id==='flare')moves.push(action('event','별빛 탄환 · 상대 오시 피해 2',{u}));
        }
        for(const c of p.support)if(c.id==='chorus'&&!has(p,'chorus')&&p.hp<p.cap)moves.push(action('supportSkill','응원 효과 · HP 2 회복',{u:c.uid}));
    }
    if(s.phase===2&&s.turn!==1)for(const c of p.field.filter(c=>!c.attacked)){
        if(r.field.length)for(const d of r.field)moves.push(action('attack','공격 · '+cardDef(d).name,{u:c.uid,v:d.uid,preview:attackPreview(s,a,c.uid,d.uid)}));
        else moves.push(action('attack','상대 오시 직접 공격',{u:c.uid,preview:attackPreview(s,a,c.uid)}));
    }
    return moves;
}
const same=(x,y)=>Boolean(y)&&x.key===y.key&&x.u===y.u&&x.v===y.v&&x.w===y.w;
function bury(p,u){p.grave.push(take(p.field,u));}
function enter(p,c){p.field.push({...c,buff:0,attacked:false});}
function addBuff(c,amount){c.buff=(c.buff??0)+amount;}
function hurtOshi(s,source,amount){
    const rival=s.players[other(source)],before=rival.hp;
    meter(rival,-amount);
    if(!rival.hp)s.winner=source;
    return {before,after:rival.hp};
}
function hit(s,pending){
    const {source,defender,u,v}=pending,p=s.players[source],r=s.players[defender],attacker=named(p,u);
    const {attacking,defending,damage}=attackPreview(s,source,u,v);
    if(v===undefined){
        const hp=hurtOshi(s,source,damage);
        note(s,cardDef(attacker).name+' · 상대 오시 피해 '+damage+' (HP '+hp.before+' → '+hp.after+')');
        return;
    }
    const target=named(r,v),delta=attacking-defending;
    if(delta>=0)bury(r,v);
    if(delta<=0)bury(p,u);
    const result=delta===0?'동률 · 두 스텔라 퇴장':(delta>0?cardDef(target).name:cardDef(attacker).name)+' 퇴장';
    note(s,'ATK '+attacking+' 대 '+defending+' · '+result);
}
export function apply(state,a,move) {
    require(legal(state,a).some(m=>same(m,move)),'지금은 사용할 수 없는 행동이에요.');
    const s=structuredClone(state),p=s.players[a],r=s.players[other(a)],{key,u,v,w}=move;
    const c=inHand(p,u);
    if(key==='next'){
        if(s.phase===4){s.turn++;s.phase=0;s.active=other(a);for(const g of s.players){g.used=[];for(const m of g.field){m.buff=0;m.attacked=false;}}note(s,'턴 '+s.turn+' · '+actorName(s.active));}
        else {if(s.phase===0&&s.turn!==1)draw(s,a,true);s.phase++;}
    }
    if(key==='overlay'){
        const wound=p.cap-p.hp;p.layers.push(p.oshi);p.oshi=take(p.hand,u);p.cap=cardDef(p.oshi).hp;p.hp=p.cap-wound;note(s,cardDef(p.oshi).name+' · 오시 겹쳐 내기');
    }
    if(key==='summon'||key==='special'||key==='fusion'){
        if(v!==undefined)bury(p,v);if(w!==undefined)bury(p,w);
        p.used.push(key==='summon'?'stella:'+s.phase:key==='special'?'special:'+c.id:key);
        enter(p,take(p.hand,u));note(s,(key==='fusion'?'융합':key==='special'?'특별 출연':'출연')+' · '+cardDef(c).name);
    }
    if(key==='support'){p.used.push('fandom:'+s.phase);p.support.push(take(p.hand,u));note(s,cardDef(c).name+' · 응원석');}
    if(key==='supportSkill'){
        p.used.push('chorus');
        const before=p.hp;
        meter(p,2);
        note(s,'응원 효과 · 오시 HP +'+(p.hp-before));
    }
    if(key==='event'){
        p.used.push(c.id);p.grave.push(take(p.hand,u));
        if(c.id==='recall')enter(p,take(p.grave,v));
        if(c.id==='lights')addBuff(named(p,v),2);
        if(c.id==='gift')meter(p,2);
        if(c.id==='flare'){
            const hp=hurtOshi(s,a,2);
            note(s,'별빛 탄환 · 상대 오시 피해 2 (HP '+hp.before+' → '+hp.after+')');
        }else note(s,'이벤트 · '+cardDef(c).name);
    }
    if(key==='skill'||key==='ult'){
        if(key==='skill')p.used.push('skill');else p.ultimate=true;
        const kind=cardDef(p.oshi).skill;
        if(kind==='heal'){meter(p,key==='skill'?2:4);if(key==='ult')draw(s,a);}
        if(kind==='sew'){
            if(key==='skill'){
                draw(s,a);
                s.pending={kind:'discard',actor:a};
            }else{
                enter(p,take(p.grave,v));
                meter(p,2);
            }
        }
        if(kind==='boost'){if(key==='skill')addBuff(named(p,v),1);else for(const m of p.field)addBuff(m,2);}
        note(s,cardDef(p.oshi).name+' · '+(key==='skill'?'일반 스킬':'얼티밋'));
    }
    if(key==='discard'){
        const discarded=take(p.hand,u);
        p.grave.push(discarded);
        s.pending=null;
        note(s,cardDef(discarded).name+' · 손패에서 묘지로');
    }
    if(key==='attack'){
        named(p,u).attacked=true;
        const pending={kind:'attack',source:a,defender:other(a),u,v};
        note(s,cardDef(named(p,u)).name+' · 공격 선언');
        if(r.hand.some(c=>c.id==='shield')&&!has(r,'shield'))s.pending=pending;
        else hit(s,pending);
    }
    if(key==='pass'){const pending=s.pending;s.pending=null;hit(s,pending);}
    if(key==='react'){p.grave.push(take(p.hand,u));p.used.push('shield');s.pending=null;note(s,'커튼 콜 · 공격 취소');}
    return s;
}
export function ai(s) {
    const a=currentActor(s),p=s.players[a],r=s.players[other(a)];
    const all=legal(s,a);
    const rank=m=>{
        if(m.key==='react')return s.pending.v===undefined?20:12;
        if(m.key==='attack'){const t=named(r,m.v);return t?power(p,named(p,m.u))>power(r,t)?17:power(p,named(p,m.u))===power(r,t)?1:-5:24;}
        if(m.key==='overlay')return p.cap-p.hp>4&&cardDef(inHand(p,m.u)).hp>p.cap?12:-5;
        if(m.key==='discard'){
            const d=cardDef(inHand(p,m.u));
            return d.type==='oshi'?8:d.type==='stella'?7-d.atk:0;
        }
        if(m.key==='event'&&inHand(p,m.u)?.id==='flare'&&r.hp<=2)return 100;
        if(m.key==='skill'&&cardDef(p.oshi).skill==='sew')return 4;
        if(m.key==='ult')return p.hp< p.cap*.6||s.turn>=6?12:-1;
        return {next:0,pass:0,fusion:8,summon:12,special:15,support:10,skill:8,supportSkill:7,event:5}[m.key]??0;
    };
    return all.sort((x,y)=>rank(y)-rank(x))[0];
}
