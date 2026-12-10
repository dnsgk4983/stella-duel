export const phases = ['드로우', '콜', '액션', '앵콜', '엔드'];
export const kinds = {oshi: '오시', stella: '스텔라', fandom: '팬덤', event: '이벤트'};

// Workbook v0.7 does not establish the exact board dimensions or generic combat rules.
export const provisional = Object.freeze({
    columns: 5,
    firstTurnAttack: false,
    firstTurnDraw: false,
    defenderWinsTie: true,
    directWhenGuarded: false,
    deckOutLoses: true,
    placementLimit: 1
});
export const uncertainties = Object.freeze([
    '열 수: STL-044의 상대 응원석 팬덤 4장 조건을 수용하기 위해 시연은 5열을 사용합니다.',
    '오시 +5는 공식 적용 조건이 정해질 때까지 카드 데이터에만 보존합니다.',
    '동률, 직접 공격, 첫 턴 공방, 덱 소진, 페이즈별 배치 제한은 잠정 규칙입니다.'
]);

const flat = ['hand', 'deck', 'waiting', 'lobby'];
const board = ['stage', 'support'];
const ids = ['summon', 'support', 'skill', 'ultimate', 'event', 'active'];
const nameOf = (state, card) => state.catalog[card.id].name;
const effectFor = (effects, source) => effects[source.id] ?? {};
const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

function requireRule(ok, message) {
    if (!ok) throw new Error(message);
}

export function validateDeck(catalog, counts, oshi) {
    requireRule(counts && typeof counts === 'object' && !Array.isArray(counts), '덱을 확인해 주세요.');
    let size = 0;
    let oshiTotal = 0;
    for (const [id, count] of Object.entries(counts)) {
        requireRule(own(catalog, id) && Number.isInteger(count) && count >= 0 && count <= 3, '카드 종류와 장수를 확인해 주세요. 같은 카드는 최대 3장입니다.');
        size += count;
        if (catalog[id].type === 'oshi') oshiTotal += count;
    }
    requireRule(size >= 40 && size <= 60, '덱은 40~60장이어야 해요.');
    requireRule(oshiTotal >= 1 && oshiTotal <= 3, '오시 카드는 덱에 1~3장까지 넣을 수 있어요.');
    requireRule(catalog[oshi]?.type === 'oshi' && counts[oshi] > 0, '덱에 들어 있는 오시 카드를 골라 주세요.');
    return true;
}

export function starterDeck(catalog, oshi, effects = {}) {
    const vanilla = Object.values(catalog).filter(card => card.type === 'stella' && !effects[card.id]?.disabled).sort((a, b) => Number(Boolean(a.text)) - Number(Boolean(b.text))).map(card => card.id);
    requireRule(catalog[oshi]?.type === 'oshi' && vanilla.length >= 13, '기본 스타터 덱에 필요한 일반 카드가 부족합니다.');
    return { [oshi]: 1, ...Object.fromEntries(vanilla.slice(0, 13).map(id => [id, 3])) };
}

function nextRandom(state) {
    state.rng = (Math.imul(state.rng, 1664525) + 1013904223) >>> 0;
    return state.rng / 4294967296;
}

function shuffle(state, cards) {
    for (let i = cards.length - 1; i > 0; i--) {
        const j = Math.floor(nextRandom(state) * (i + 1));
        [cards[i], cards[j]] = [cards[j], cards[i]];
    }
}

function log(state, message) {
    state.log.unshift(message);
    if (state.log.length > 80) state.log.length = 80;
}

export function newDuel({catalog, decks, oshis, first = 0, seed = Date.now(), rules = {}}, effects = {}) {
    requireRule(catalog && typeof catalog === 'object', '스타터 덱 카드 데이터가 필요합니다.');
    requireRule((first === 0 || first === 1) && Array.isArray(oshis) && oshis.length === 2, '두 플레이어와 선공을 지정해 주세요.');
    const policy = {...provisional, ...rules};
    requireRule(Number.isInteger(policy.columns) && policy.columns >= 4 && policy.columns <= 8, '시연에는 4~8열을 사용합니다.');
    requireRule(Number.isInteger(policy.placementLimit) && policy.placementLimit >= 1 && policy.placementLimit <= 3, '페이즈별 배치 한도는 1~3입니다.');
    const state = {catalog, rules: policy, rng: Number(seed) >>> 0, first, turn: 1, phase: 0, active: first, pending: null, winner: null, log: [], players: []};
    let uid = 1;
    for (const [owner, id] of oshis.entries()) {
        const counts = decks?.[owner] ?? starterDeck(catalog, id, effects);
        validateDeck(catalog, counts, id);
        const card = id => ({id, uid: uid++, owner, attacks: 0, placedTurn: null});
        const oshi = card(id);
        const cap = catalog[id].hp;
        requireRule(Number.isInteger(cap) && cap > 0, '오시 HP 값이 올바르지 않습니다.');
        const deck = Object.keys(counts).sort().flatMap(key => Array.from({length: counts[key] - Number(key === id)}, () => card(key)));
        shuffle(state, deck);
        state.players.push({oshi, hp: cap, cap, deck, hand: deck.splice(0, 5), waiting: [], lobby: [], stage: Array(policy.columns).fill(null), support: Array(policy.columns).fill(null), normalUsed: false, attackedThisTurn: false, eventsThisTurn: 0, ultimateUsed: false, summonCount: 0, handSummonsThisTurn: 0, supportCount: 0});
    }
    log(state, `플레이어 ${first + 1}의 드로우 페이즈`);
    return state;
}

export function currentActor(state) {
    return state.pending?.actor ?? state.active;
}

function locate(state, uid) {
    for (const [side, player] of state.players.entries()) {
        if (player.oshi.uid === uid) return {side, zone: 'oshi', index: -1, card: player.oshi};
        for (const zone of [...flat, ...board]) {
            const index = player[zone].findIndex(card => card?.uid === uid);
            if (index !== -1) return {side, zone, index, card: player[zone][index]};
        }
    }
    return null;
}

function moveCard(state, uid, to, side, column, effects = {}) {
    const item = locate(state, uid);
    if (!item || item.zone === 'oshi' || ![...flat, ...board].includes(to)) return null;
    const {card, zone, index} = item;
    if (to === "waiting" && effectFor(effects, card).redirectWaiting?.(context(state, item.side, card, effects)) === "lobby") to = "lobby";
    const receiving = state.players[side ?? card.owner]?.[to];
    if (!receiving) return null;
    if (board.includes(to) && (to === 'stage' ? state.catalog[card.id].type !== 'stella' : state.catalog[card.id].type !== 'fandom')) return null;
    if (board.includes(to) && (!Number.isInteger(column) || column < 0 || column >= receiving.length || receiving[column])) return null;
    const sending = state.players[item.side][zone];
    if (board.includes(zone)) sending[index] = null;
    else sending.splice(index, 1);
    if (board.includes(to)) {
        if (zone !== to) {
            for (const key of ['atkBonus', 'defBonus', 'pierce', 'attackLimit', 'directBlocked', 'buffExpiresTurn', 'effectProtected', 'cannotAttackThrough']) delete card[key];
        }
        card.attacks = zone === to ? card.attacks : 0;
        card.placedTurn = zone === to ? card.placedTurn : state.turn;
        receiving[column] = card;
    } else {
        if (board.includes(zone)) {
            for (const key of ['atkBonus', 'defBonus', 'pierce', 'attackLimit', 'directBlocked', 'buffExpiresTurn', 'effectProtected', 'cannotAttackThrough', 'stageArrival']) delete card[key];
        }
        receiving.push(card);
    }
    return card;
}

function draw(state, side, amount = 1) {
    const player = state.players[side];
    const drawn = [];
    for (let n = 0; n < Math.max(0, amount); n++) {
        const next = player.deck.shift();
        if (!next) {
            if (state.rules.deckOutLoses) state.winner ??= 1 - side;
            break;
        }
        player.hand.push(next);
        drawn.push(next);
    }
    return drawn;
}

function damage(state, side, amount, effects = {}, kind = "effect") {
    const player = state.players[side];
    if (!Number.isFinite(amount) || amount <= 0 || state.winner !== null) return;
    for (const [actor, owner] of state.players.entries()) {
        for (const source of [owner.oshi, ...owner.support, ...owner.stage].filter(Boolean)) {
            const handler = effectFor(effects, source).damageTaken;
            if (!handler) continue;
            const candidate = handler(context(state, actor, source, effects), {side, amount, kind});
            if (Number.isFinite(candidate) && candidate >= 0) amount = candidate;
        }
    }
    player.hp = Math.max(0, player.hp - Math.floor(amount));
    if (player.hp === 0) state.winner = 1 - side;
}

function heal(state, side, amount) {
    const player = state.players[side];
    if (!Number.isFinite(amount) || amount <= 0 || state.winner !== null) return;
    player.hp = Math.min(player.cap, player.hp + Math.floor(amount));
}

export function cardStats(state, side, target, effects = {}, defending = null) {
    const definition = state.catalog[target.id];
    const targetColumn = state.players[side].stage.findIndex(card => card?.uid === target.uid);
    const gains = {atk: target.atkBonus ?? 0, def: target.defBonus ?? 0};
    for (const [actor, player] of state.players.entries()) {
        for (const zone of ['oshi', ...board]) {
            for (const [column, source] of (zone === 'oshi' ? [player.oshi] : player[zone]).entries()) {
                if (!source) continue;
                const rule = effectFor(effects, source);
                if (!rule.stats) continue;
                const ctx = {state, actor, enemy: 1 - actor, mine: player, other: state.players[1 - actor], source, definition: state.catalog[source.id], zone, column: zone === 'oshi' ? -1 : column, target, targetSide: side, targetColumn, defending};
                const change = rule.stats(ctx) ?? {};
                for (const key of ['atk', 'def']) if (Number.isFinite(change[key])) gains[key] += change[key];
            }
        }
    }
    return {atk: Math.max(0, definition.atk + gains.atk), def: Math.max(0, definition.def + gains.def)};
}

export function attackPower(state, side, card, effects = {}) {
    return cardStats(state, side, card, effects).atk;
}

export function attackPreview(state, actor, attacker, target = null, effects = {}) {
    const attacking = cardStats(state, actor, attacker, effects, target).atk;
    const defending = target ? cardStats(state, 1 - actor, target, effects).def : null;
    return {attacking, defending, destroys: defending !== null && (state.rules.defenderWinsTie ? attacking > defending : attacking >= defending), damage: defending === null ? attacking : (attacker.pierce || effectFor(effects, attacker).pierce) ? Math.max(0, attacking - defending) : 0};
}

function context(state, actor, source, effects, writable = false) {
    const item = locate(state, source.uid);
    const action = (name, fn) => (...args) => {
        requireRule(writable, name + ': legal()중 카드 상태를 변경할 수 없습니다.');
        return fn(state, ...args);
    };
    return {
        state, actor, enemy: 1 - actor, mine: state.players[actor], other: state.players[1 - actor], source,
        definition: state.catalog[source.id], column: item?.index ?? -1, zone: item?.zone,
        moveCard: action('moveCard', (s, uid, to, side, col) => moveCard(s, uid, to, side, col, effects)), damage: action('damage', (s, side, amount) => damage(s, side, amount, effects)),
        destroy: action('destroy', (s, uid) => {
            const target = locate(s, uid);
            if (!target || !board.includes(target.zone) || (target.side !== actor && target.card.effectProtected)) return null;
            return moveCard(s, uid, 'waiting', undefined, undefined, effects);
        }),
        defer: action('defer', (s, chooser, details) => {
            requireRule(s.pending === null && (chooser === 0 || chooser === 1), '선택 창이 이미 진행 중입니다.');
            const handler = effectFor(effects, source).choices?.[details?.step];
            requireRule(handler?.options && handler.resolve, '선택 내용을 처리할 수 없습니다.');
            s.pending = {...structuredClone(details), kind: 'choice', actor: chooser, sourceActor: actor, sourceUid: source.uid};
            if (!choiceMoves(s, chooser, effects).length) s.pending = null;
        }),
        specialSummon: action('specialSummon', (s, uid, column, side = actor) => specialSummon(s, side, uid, column, effects)),
        payHP: action('payHP', (s, side, amount) => {
            if (!Number.isInteger(amount) || amount < 0 || s.players[side].hp <= amount) return false;
            s.players[side].hp -= amount;
            if (amount && s.players[side].starterEvent066Turn === s.turn) damage(s, 1 - side, amount, effects);
            return true;
        }), pending: state.pending, choice: state.pending?.kind === 'choice' ? state.pending : null,
        heal: action('heal', heal), draw: action('draw', draw), shuffle: action('shuffle', (state, side) => shuffle(state, state.players[side].deck)),
        atk: (side, card) => cardStats(state, side, card, effects).atk,
        def: (side, card) => cardStats(state, side, card, effects).def,
        find: uid => locate(state, uid)
    };
}

function combinations(cards, count, base = 0) {
    if (count === 0) return [[]];
    const sets = [];
    for (let i = base; i <= cards.length - count; i++) {
        for (const rest of combinations(cards, count - 1, i + 1)) sets.push([cards[i].uid, ...rest]);
    }
    return sets;
}

function extensionChoices(effect, ctx) {
    if (!effect?.resolve || effect.disabled) return [];
    const options = effect.options ? effect.options(ctx) : [{}];
    return Array.isArray(options) ? options : [];
}

function optionsFor(out, key, handler, ctx, fields) {
    for (const extra of extensionChoices(handler, ctx)) out.push({...extra, ...fields, key});
}

function choiceMoves(state, actor, effects) {
    const item = locate(state, state.pending.sourceUid);
    const result = [];
    if (item) optionsFor(result, 'choose', effectFor(effects, item.card).choices?.[state.pending.step], context(state, actor, item.card, effects), {u: item.card.uid});
    return result;
}

function moveList(state, actor, effects) {
    if (state.winner !== null || actor !== currentActor(state)) return [];
    const mine = state.players[actor];
    const other = state.players[1 - actor];
    if (state.pending?.kind === 'choice') return choiceMoves(state, actor, effects);
    if (state.pending) {
        const moves = [{key: 'pass'}];
        for (const card of mine.hand) {
            const rule = effectFor(effects, card);
            if (rule.disabled || (mine.oshi.oshiNoEventThrough ?? 0) >= state.turn) continue;
            const handler = rule.reaction;
            optionsFor(moves, 'react', handler, context(state, actor, card, effects), {u: card.uid});
        }
        for (const card of mine.support.filter(Boolean)) {
            optionsFor(moves, 'react', effectFor(effects, card).supportReaction, context(state, actor, card, effects), {u: card.uid});
        }
        return moves;
    }
    const moves = [{key: 'next'}];
    if (state.phase === 1 || state.phase === 3) {
        if (!mine.normalUsed) optionsFor(moves, 'skill', effectFor(effects, mine.oshi).skill, context(state, actor, mine.oshi, effects), {u: mine.oshi.uid});
        if (!mine.ultimateUsed) optionsFor(moves, 'ultimate', effectFor(effects, mine.oshi).ultimate, context(state, actor, mine.oshi, effects), {u: mine.oshi.uid});
        for (const card of mine.hand) {
            const spec = state.catalog[card.id];
            const handler = effectFor(effects, card);
            if (handler.disabled) continue;
            const ctx = context(state, actor, card, effects);
            if (spec.type === 'event' && (mine.oshi.oshiNoEventThrough ?? 0) < state.turn) optionsFor(moves, 'event', handler.event, ctx, {u: card.uid});
            if (spec.type === 'fandom' && mine.supportCount < state.rules.placementLimit && (!spec.text || handler.stats || handler.active || handler.support)) {
                for (const [column, value] of mine.support.entries()) if (!value) moves.push({key: 'support', u: card.uid, column});
            }
            const raisedCap = (mine.oshi.oshiSummonLimitThrough ?? 0) >= state.turn;
            const capped = raisedCap ? mine.handSummonsThisTurn >= Math.max(2, state.rules.placementLimit) : mine.summonCount >= state.rules.placementLimit;
            if (spec.type !== 'stella' || capped || (spec.text && !handler.placement && !handler.stats && !handler.summon && !handler.attack)) continue;
            const tribute = handler.placement ?? {};
            if (mine.hp <= (tribute.hp ?? 0)) continue;
            for (const fromStage of combinations(mine.stage.filter(Boolean), tribute.tributeStage ?? 0)) {
                for (const fromSupport of combinations(mine.support.filter(Boolean), tribute.tributeSupport ?? 0)) {
                    for (const [column, value] of mine.stage.entries()) {
                        if (value && !fromStage.includes(value.uid)) continue;
                        const fields = {u: card.uid, column, costs: [...fromStage, ...fromSupport]};
                        if (handler.summon) optionsFor(moves, 'summon', handler.summon, {...ctx, ...fields}, fields);
                        else moves.push({key: 'summon', ...fields});
                    }
                }
            }
        }
        for (const zone of board) {
            for (const card of mine[zone].filter(Boolean)) {
                optionsFor(moves, 'active', effectFor(effects, card).active, context(state, actor, card, effects), {u: card.uid});
            }
        }
    }
    if (state.phase === 2 && (state.turn > 1 || state.rules.firstTurnAttack)) {
        for (const card of mine.stage.filter(Boolean)) {
            if (card.attacks >= (card.attackLimit ?? 1) || (card.cannotAttackThrough ?? 0) >= state.turn) continue;
            const targets = other.stage.filter(Boolean);
            if (!card.directBlocked && (!targets.length || state.rules.directWhenGuarded)) targets.push(null);
            const handler = effectFor(effects, card).attack;
            for (const target of targets) {
                const fields = {u: card.uid, v: target?.uid ?? null};
                if (handler) optionsFor(moves, 'attack', handler, {...context(state, actor, card, effects), target}, fields);
                else moves.push({key: 'attack', ...fields});
            }
        }
    }
    return moves;
}

export function legal(state, actor = currentActor(state), effects = {}) {
    return moveList(state, actor, effects);
}

function same(a, b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every(k => own(b, k) && same(a[k], b[k]));
}

function attack(state, actor, effects, move) {
    const from = locate(state, move.u);
    const to = locate(state, move.v);
    if (from?.zone !== 'stage' || from.side !== actor || (move.v !== null && (to?.zone !== 'stage' || to.side === actor))) return;
    const attacker = from.card;
    const victim = to?.card ?? null;
    const {destroys, damage: dealt} = attackPreview(state, actor, attacker, victim, effects);
    if (victim && destroys) moveCard(state, victim.uid, 'waiting', undefined, undefined, effects);
    if (dealt) damage(state, 1 - actor, dealt, effects, 'battle');
    log(state, `${nameOf(state, attacker)} 공격${victim ? ' · ' + nameOf(state, victim) + (destroys ? ' 파괴' : ' 방어') : ' · 오시 ' + dealt + ' 피해'}`);
}

function specialSummon(state, actor, uid, column, effects) {
    // Single-placement continuations only; do not interrupt another mandatory choice.
    const item = locate(state, uid);
    if (!item || state.pending || state.winner !== null || item.zone === 'stage' || effectFor(effects, item.card).noSpecial) return null;
    const card = moveCard(state, uid, 'stage', actor, column, effects);
    if (!card) return null;
    const pending = {kind: 'special', actor: 1 - actor, sourceActor: actor, sourceUid: uid, column};
    state.pending = pending;
    if (!moveList(state, 1 - actor, effects).some(option => option.key === 'react')) {
        state.pending = null;
        settleSignal(state, pending, effects);
    }
    return card;
}

function settleSignal(state, pending, effects) {
    if (!pending || pending.cancelled || state.winner !== null) return;
    if (pending.kind === 'attack') attack(state, pending.sourceActor, effects, pending.move);
    else if (pending.kind === 'skill') resolve(state, pending.sourceActor, pending.move, effects, false);
    else if (pending.kind === 'special') {
        const item = locate(state, pending.sourceUid);
        if (item?.zone === 'stage' && item.side === pending.sourceActor) {
            effectFor(effects, item.card).onSpecial?.(context(state, item.side, item.card, effects, true));
        }
    }
}

function resolve(state, actor, move, effects, allowSignal = true) {
    const mine = state.players[actor];
    if (move.key === 'next') {
        if (state.phase === 0 && (state.turn > 1 || state.rules.firstTurnDraw)) draw(state, actor);
        if (state.winner !== null) return;
        if (state.phase === 4) {
            for (const source of [mine.oshi, ...mine.stage, ...mine.support].filter(Boolean)) {
                effectFor(effects, source).onEnd?.(context(state, actor, source, effects, true));
                if (state.winner !== null) return;
            }
            for (const player of state.players) {
                for (const card of [...player.stage, ...player.support].filter(Boolean)) {
                    if (Number.isInteger(card.buffExpiresTurn) && card.buffExpiresTurn <= state.turn) {
                        for (const key of ['atkBonus', 'defBonus', 'pierce', 'attackLimit', 'directBlocked', 'buffExpiresTurn', 'effectProtected']) delete card[key];
                    }
                }
            }
            state.active = 1 - actor;
            state.turn++;
            state.phase = 0;
            const next = state.players[state.active];
            next.normalUsed = false;
            next.attackedThisTurn = false;
            next.eventsThisTurn = 0;
            next.handSummonsThisTurn = 0;
            for (const card of next.stage.filter(Boolean)) card.attacks = 0;
        } else {
            state.phase++;
        }
        const p = state.players[state.active];
        p.summonCount = 0;
        p.supportCount = 0;
        log(state, `플레이어 ${state.active + 1} · ${phases[state.phase]}`);
        return;
    }
    if (move.key === 'pass') {
        const pending = state.pending;
        state.pending = null;
        return settleSignal(state, pending, effects);
    }
    const {card: source} = locate(state, move.u);
    const handler = effectFor(effects, source);
    const ctx = context(state, actor, source, effects, true);
    if (move.key === 'choose') {
        const choice = state.pending;
        state.pending = null;
        handler.choices[choice.step].resolve({...ctx, choice, pending: choice}, move);
        return;
    }
    if (move.key === 'react') {
        ctx.pending = state.pending;
        const respondingFromSupport = ctx.zone === 'support';
        (respondingFromSupport ? handler.supportReaction : handler.reaction).resolve(ctx, move);
        const pending = state.pending;
        state.pending = null;
        if (!respondingFromSupport && locate(state, source.uid)?.zone === 'hand') moveCard(state, source.uid, 'waiting', undefined, undefined, effects);
        return settleSignal(state, pending, effects);
    }
    if (move.key === 'attack') {
        handler.attack?.resolve(ctx, move);
        if (state.winner !== null) return;
        source.attacks++;
        mine.attackedThisTurn = true;
        for (const [side, owner] of state.players.entries()) {
            for (const card of owner.stage.filter(Boolean)) {
                effectFor(effects, card).onAttackDeclared?.(context(state, side, card, effects, true), {actor, attacker: source, target: locate(state, move.v)?.card ?? null});
                if (state.winner !== null) return;
            }
        }
        state.pending = {kind: 'attack', actor: 1 - actor, sourceActor: actor, move};
        if (moveList(state, 1 - actor, effects).some(option => option.key === 'react')) return;
        state.pending = null;
        return attack(state, actor, effects, move);
    }
    if (move.key === 'summon' || move.key === 'support') {
        if (move.key === 'summon') {
            for (const uid of move.costs) moveCard(state, uid, 'waiting', undefined, undefined, effects);
            ctx.payHP(actor, handler.placement?.hp ?? 0);
            mine.summonCount++;
            mine.handSummonsThisTurn++;
        } else {
            mine.supportCount++;
        }
        moveCard(state, source.uid, move.key === 'summon' ? 'stage' : 'support', actor, move.column, effects);
        handler[move.key]?.resolve?.(context(state, actor, source, effects, true), move);
    } else if (ids.includes(move.key)) {
        if (move.key === 'skill') {
            mine.normalUsed = true;
            if (allowSignal) {
                state.pending = {kind: 'skill', actor: 1 - actor, sourceActor: actor, sourceUid: source.uid, move};
                if (moveList(state, 1 - actor, effects).some(option => option.key === 'react')) return;
                state.pending = null;
            }
        }
        if (move.key === 'ultimate') mine.ultimateUsed = true;
        handler[move.key].resolve(ctx, move);
        if (move.key === 'event') {
            mine.eventsThisTurn++;
            const position = locate(state, source.uid);
            if (position?.zone === 'hand') moveCard(state, source.uid, 'waiting', undefined, undefined, effects);
        }
    }
    log(state, nameOf(state, source));
}

export function apply(state, actor, move, effects = {}) {
    const allowed = legal(state, actor, effects).find(entry => same(move, entry));
    requireRule(allowed, '현재 단계에서 실행할 수 없는 행동입니다.');
    const next = {...structuredClone({...state, catalog: null}), catalog: state.catalog};
    resolve(next, actor, allowed, effects);
    if (next.winner !== null || (next.pending?.kind === "choice" && !choiceMoves(next, currentActor(next), effects).length)) next.pending = null;
    return next;
}
