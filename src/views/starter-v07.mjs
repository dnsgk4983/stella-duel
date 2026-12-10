import { cards, cardIds, starterSource } from '../game/data/starter-cards-v07.mjs';

const $ = (id) => document.getElementById(id);
const kinds = { oshi: '오시', fandom: '팬덤', stella: '스텔라', event: '이벤트' };
const actionNames = { next: '다음 페이즈', pass: '대응 없이 진행', skill: '일반 스킬', ultimate: '얼티밋', event: '이벤트', support: '응원석 배치', summon: '스테이지 출연', active: '효과 발동', attack: '공격', react: '대응 이벤트' };
let selected = cardIds[0];
let core, effects = {}, duel = null;
let verified = new Set();
let inspectId = null;
let aiTimer = null;
const artById = Object.fromEntries(['yuni','huya',null,'hina','mashiro','lize','tabi','shibuki','rin','nana','riko','toa','rang','hiyori','mary'].map((art, index) => ['STL-' + String(index + 1).padStart(3, '0'), art]));

const normalize = (value) => String(value ?? '').normalize('NFKC').toLocaleLowerCase('ko').trim();
const searchable = Object.fromEntries(cardIds.map(id => {
    const c = cards[id];
    return [id, normalize([id,c.name,c.concept,c.memberAttribution,c.effectName,c.skillText,c.ultimateText,c.text,c.relatedFandomText].join(' '))];
}));

function make(tag, text, className) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
}

function button(label, fn, className) {
    const node = make('button', label, className);
    node.type = 'button';
    node.addEventListener('click', fn);
    return node;
}

function effectSection(label, text) {
    const el = make('section', null, 'effect');
    el.append(make('h4', label), make('p', text));
    return el;
}

function showCard() {
    const detail = $('details');
    const c = cards[selected];
    detail.replaceChildren();
    if (!c) {
        detail.append(make('p', '검색 조건에 맞는 카드가 없어요.', 'muted'));
        return;
    }
    detail.append(make('p', c.id + ' · ' + kinds[c.type] + ' 카드', 'eyebrow'), make('h3', c.name));
    const facts = [c.concept, c.memberAttribution ? '등장 멤버: ' + c.memberAttribution : null, c.type === 'event' && !c.effectName ? '워크북에 이름 미기재' : null].filter(Boolean);
    if (facts.length) detail.append(make('p', facts.join(' · '), 'muted'));
    const stats = make('div', null, 'stats');
    for (const [label, value] of [['HP', c.hp], ['HP 보너스', c.hpBonus == null ? null : '+' + c.hpBonus], ['공격력', c.atk], ['수비력', c.def]]) {
        if (value !== null) stats.append(make('span', label + ' ' + value));
    }
    if (stats.childElementCount) detail.append(stats);
    const sections = [['일반 스킬', c.skillText], ['얼티밋 스킬', c.ultimateText], ['카드 효과', c.text], ['연관 팬덤 카드 효과 · 오시 효과 아님', c.relatedFandomText]].filter(([, text]) => text);
    for (const [label, text] of sections) detail.append(effectSection(label, text));
    if (!sections.length) detail.append(make('p', '워크북에 별도 효과 기재 없음', 'effect muted'));
    detail.append(make('p', starterSource.sheet + ' · ' + c.sourceRow + '행', 'effect eyebrow'));
}

function renderCatalog() {
    const words = normalize($('query').value).split(/\s+/).filter(Boolean);
    const kind = $('kind').value;
    const shown = cardIds.filter(id => (!kind || cards[id].type === kind) && words.every(word => searchable[id].includes(word)));
    if (!shown.includes(selected)) selected = shown[0];
    const list = $('card-list');
    list.replaceChildren(...shown.map(id => {
        const c = cards[id];
        const item = button(null, () => {
            selected = id;
            for (const entry of list.children) entry.setAttribute('aria-current', String(entry === item));
            showCard();
        }, 'card_choice');
        item.setAttribute('aria-current', String(id === selected));
        item.append(make('strong', c.name), make('small', id + ' · ' + kinds[c.type] + ' 카드'));
        return item;
    }));
    list.scrollTop = 0;
    $('count').textContent = shown.length + ' / ' + cardIds.length + '장';
    showCard();
}

function playable(c) {
    return verified.has(c.id);
}

function deckFor(oshi, side) {
    const candidates = cardIds.filter(id => cards[id].type !== 'oshi' && playable(cards[id]));
    if (candidates.length < 13) return null;
    const groups = [["stella", 8], ["fandom", 3], ["event", 2]];
    const selected = groups.flatMap(([type, count]) => {
        const pool = candidates.filter(id => cards[id].type === type);
        const shift = Math.min(side * 3, pool.length);
        return [...pool.slice(shift), ...pool.slice(0, shift)].slice(0, count);
    });
    for (const id of candidates) if (selected.length < 13 && !selected.includes(id)) selected.push(id);
    const deck = { [oshi]: 1, ...Object.fromEntries(selected.map(id => [id, 3])) };
    try {
        core.validateDeck(cards, deck, oshi);
        return deck;
    } catch {
        return null;
    }
}

function nameOf(instance) {
    return instance ? cards[instance.id].name : '빈 칸';
}

function instanceOf(uid) {
    for (const p of duel.players) {
        const found = [p.oshi, ...p.hand, ...p.stage, ...p.support, ...p.waiting, ...p.lobby].find(item => item?.uid === uid);
        if (found) return found;
    }
    return null;
}

function describeMove(move) {
    const { key, u, v, column, costs, ...extras } = move;
    const subject = u && instanceOf(u);
    const formatExtra = (value, field) => {
        if (Array.isArray(value)) return value.map(part => formatExtra(part, field)).join(', ');
        if (typeof value === 'number' && !/column|slot|count/i.test(field)) {
            const hit = instanceOf(value);
            if (hit) return nameOf(hit) + ' (' + hit.uid + ')';
        }
        if (typeof value === 'string' && cards[value]) return cards[value].name;
        if (value && typeof value === 'object' && 'v' in value && 'column' in value) {
            return formatExtra(value.v, 'v') + ' → ' + (value.column + 1) + '열';
        }
        return value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
    };
    const words = [actionNames[key] ?? key];
    if (subject) words.push(nameOf(subject) + ' (' + subject.uid + ')');
    if (key === 'attack') words.push(v == null ? '상대 오시 직접 공격' : nameOf(instanceOf(v)) + ' (' + v + ')');
    else if (v != null) words.push('대상: ' + formatExtra(v, 'v'));
    if (column != null) words.push((column + 1) + '열');
    if (costs?.length) words.push('코스트: ' + costs.map(uid => nameOf(instanceOf(uid)) + ' (' + uid + ')').join(', '));
    for (const [field, value] of Object.entries(extras)) {
        const shown = formatExtra(value, field);
        if (shown) words.push(shown);
    }
    return words.join(' · ');
}


function playCard(instance, side, zone, index = null) {
    if (!instance) return make('span', (index + 1) + '열 · 빈 칸', 'slot empty_slot');
    const c = cards[instance.id];
    const value = zone === 'stage' ? core.cardStats(duel, side, instance, effects) : c;
    const control = button(null, () => {
        inspectId = instance.uid;
        drawDuel();
        const detail_title = $('duel-card-title');
        detail_title.focus({ preventScroll: true });
        if (window.matchMedia('(max-width: 825px)').matches) {
            const bounds = detail_title.getBoundingClientRect();
            if (bounds.top < 0 || bounds.bottom > window.innerHeight) {
                detail_title.scrollIntoView({ block: 'start' });
            }
        }
    }, 'slot duel_card');
    control.dataset.kind = c.type;
    control.setAttribute('aria-pressed', String(instance.uid === inspectId));
    if (artById[c.id]) {
        const portrait = make('img', null, 'card_portrait');
        portrait.src = './art/' + artById[c.id] + '.webp';
        portrait.alt = '';
        portrait.dataset.portrait = artById[c.id];
        control.append(portrait);
    }
    const copy = make('span', null, 'duel_card_copy');
    copy.append(make('small', [index === null ? '' : (index + 1) + '열', c.id, kinds[c.type]].filter(Boolean).join(' · ')));
    copy.append(make('strong', c.name));
    const stats = zone === 'oshi' ? 'HP ' + duel.players[side].hp + ' / ' + duel.players[side].cap :
        [['공격', value.atk], ['수비', value.def]].filter(([, n]) => Number.isFinite(n)).map(([label, n]) => label + ' ' + n).join(' · ');
    if (stats) copy.append(make('span', stats, 'duel_card_stats'));
    control.append(copy);
    return control;
}

function renderBattleDetails(actor) {
    const detail = make('aside', null, 'battle_card_detail');
    let item = inspectId == null ? null : instanceOf(inspectId);
    if (item && duel.players[1 - actor].hand.some(card => card.uid === item.uid)) item = null;
    const c = item && cards[item.id];
    const heading = make('h3', c?.name ?? '카드 상세');
    heading.id = 'duel-card-title';
    heading.tabIndex = -1;
    detail.setAttribute('aria-labelledby', heading.id);
    if (c) detail.append(make('p', c.id + ' · ' + kinds[c.type] + ' 카드', 'eyebrow'));
    detail.append(heading);
    if (!c) {
        detail.append(make('p', '대국판이나 손패에서 카드를 선택하면 수치와 효과를 볼 수 있어요.', 'muted'));
        return detail;
    }
    const side = duel.players.findIndex(player => [player.oshi, ...player.stage, ...player.support, ...player.hand].some(card => card?.uid === item.uid));
    const value = side !== -1 && duel.players[side].stage.some(card => card?.uid === item.uid) ? core.cardStats(duel, side, item, effects) : c;
    const stats = make('div', null, 'stats');
    const hp = side >= 0 && c.type === 'oshi' ? duel.players[side].hp + ' / ' + duel.players[side].cap : c.hp;
    for (const [label, n] of [['HP', hp], ['공격력', value.atk], ['수비력', value.def]]) {
        if (n != null) stats.append(make('span', label + ' ' + n));
    }
    if (stats.childElementCount) detail.append(stats);
    const sections = [['일반 스킬', c.skillText], ['얼티밋 스킬', c.ultimateText], [c.effectName || '카드 효과', c.text], ['연관 팬덤 카드 효과 · 오시 효과 아님', c.relatedFandomText]].filter(([, text]) => text);
    for (const [label, value] of sections) detail.append(effectSection(label, value));
    if (!sections.length) detail.append(make('p', '별도 효과 없음', 'effect muted'));
    return detail;
}

function drawDuel() {
    clearTimeout(aiTimer);
    const table = $('table');
    const actor = core.currentActor(duel);
    const aiMode = $('duel-mode').value === 'ai';
    const thinking = aiMode && actor === 1 && duel.winner === null;
    const meta = make('div', null, 'duel_meta');
    const won = duel.winner !== null;
    meta.append(make('strong', won ? (aiMode ? (duel.winner === 0 ? '내 승리' : 'AI 승리') : '플레이어 ' + (duel.winner + 1) + ' 승리') : duel.turn + '턴 · ' + core.phases[duel.phase] + ' 페이즈 · ' + (aiMode ? (actor === 0 ? '내 차례' : 'AI 차례') : '플레이어 ' + (actor + 1)) + (duel.pending ? ' 대응' : '')));
    meta.append(button('대국 닫기', () => { clearTimeout(aiTimer); duel = null; inspectId = null; $('setup').hidden = false; table.replaceChildren(); table.hidden = true; $('start').focus(); }));
    const sides = make('div', null, 'duel_board');
    duel.players.forEach((p, index) => {
        const side = make('section', null, 'player');
        side.append(make('h3', aiMode ? (index === 0 ? '내 스테이지' : 'AI 스테이지') : '플레이어 ' + (index + 1)));
        side.append(playCard(p.oshi, index, 'oshi'));
        side.append(make('p', '덱 ' + p.deck.length + ' · 대기실 ' + p.waiting.length + ' · 로비 ' + p.lobby.length, 'muted'));
        for (const [zone, label] of [['stage','스테이지'], ['support','응원석'], ['hand','손패']]) {
            const row = make('section', null, 'row');
            row.append(make('h4', label, 'battle_zone_title'));
            const entries = make('div', null, 'battle_zone_cards');
            if (zone === 'hand' && (aiMode ? index !== 0 : actor !== index)) entries.append(make('span', p.hand.length + '장', 'slot'));
            else p[zone].forEach((v, slotIndex) => entries.append(playCard(v, index, zone, zone === 'hand' ? null : slotIndex)));
            row.append(entries);
            side.append(row);
        }
        sides.append(side);
    });
    const actions = make('div', null, 'duel_actions');
    const available = won ? [] : core.legal(duel, actor, effects);
    const applyMove = (move, focus = false) => {
        try {
            duel = core.apply(duel, actor, move, effects);
            drawDuel();
            if (focus) $('table').focus();
        } catch (error) {
            $('status').textContent = error.message;
        }
    };
    if (thinking) {
        actions.append(make('p', 'AI가 행동을 고르는 중…', 'muted'));
        const priority = ['choose','react','attack','summon','support','skill','active','event','ultimate','pass','next'];
        const move = priority.map(key => available.find(option => option.key === key)).find(Boolean) ?? available[0];
        if (move) aiTimer = setTimeout(() => applyMove(move), 325);
    } else {
        for (const move of available) {
            actions.append(button(describeMove(move), () => applyMove(move, true), move.key === 'next' || move.key === 'pass' ? 'primary' : ''));
        }
    }
    const fields = make('div', null, 'battle_workspace');
    fields.append(sides, renderBattleDetails(aiMode ? 0 : actor));
    const log = make('ol', null, 'duel_log');
    for (const line of duel.log.slice(0, 10)) log.append(make('li', line));
    table.replaceChildren(meta, fields, actions, log);
}

async function enableDuel() {
    try {
        const [loadedCore, registry] = await Promise.all([import('../game/core/starter-duel-core.mjs'), import('../game/effects/starter-effects-v07.mjs')]);
        core = loadedCore;
        effects = registry.effects;
        verified = new Set(registry.verifiedCardIds);
        const playableIds = cardIds.filter(id => playable(cards[id]));
        $('honest-count').textContent = '시연 지원 ' + playableIds.length + ' / ' + cardIds.length + '장';
        const oshis = playableIds.filter(id => cards[id].type === 'oshi' && deckFor(id, 0));
        if (!oshis.length) throw new Error('정식 범위(40~60장)를 충족하는 검증 덱이 아직 없어요.');
        $('status').textContent = '지원 확인된 카드만 넣은 40장 덱으로 AI 또는 같은 기기의 상대와 진행합니다. 전체 효과 구현이나 확정 룰은 아니에요.';
        const sides = [$('oshi-one'), $('oshi-two')];
        sides.forEach((select, side) => {
            for (const id of oshis) {
                const option = make('option', cards[id].name);
                option.value = id;
                select.append(option);
            }
            select.value = oshis[side % oshis.length];
        });
        const provisional = $('provisional');
        provisional.querySelector('ul').replaceChildren(...(core.uncertainties ?? []).map(rule => make('li', rule)));
        provisional.hidden = !(core.uncertainties ?? []).length;
        $('setup').hidden = false;
        $('start').addEventListener('click', () => {
            try {
                const oshis = sides.map(select => select.value);
                const decks = oshis.map(deckFor);
                if (decks.some(deck => !deck)) throw new Error('검증 가능한 40장 덱을 구성할 수 없어요.');
                duel = core.newDuel({ catalog: cards, oshis, decks }, effects);
                $('setup').hidden = true;
                $('table').hidden = false;
                drawDuel();
                $('table').focus();
            } catch (error) {
                $('status').textContent = error.message;
            }
        });
    } catch (error) {
        $('status').textContent = core
            ? error.message + ' 아래에서 80장 전체를 열람할 수 있어요.'
            : '검증 대국은 아직 준비되지 않았어요. 아래에서 80장 전체를 열람할 수 있어요.';
    }
}

$('table').tabIndex = -1;
$('duel-mode').value = new URLSearchParams(location.search).get('mode') === 'local' ? 'local' : 'ai';
$('query').addEventListener('input', renderCatalog);
$('kind').addEventListener('change', renderCatalog);
renderCatalog();
enableDuel();
