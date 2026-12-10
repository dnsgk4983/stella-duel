import { cards } from '../data/starter-cards-v07.mjs';

const id = (n) => 'STL-' + String(n).padStart(3, '0');
const hasOshi = (player, n) => player.oshi?.id === id(n);
const hasNamedOshi = (ctx, n) => hasOshi(ctx.mine, n) || hasOshi(ctx.other, n);
const onOwnTurn = (ctx) => ctx.state.active === ctx.actor;
const callPhase = (ctx) => ctx.state.phase === 'call' || ctx.state.phase === 1;
const free = (zone) => zone.flatMap((card, i) => card ? [] : [i]);
const stella = (ctx) => [ctx.mine, ctx.other].flatMap((p, i) => p.stage.flatMap((card, column) => card ? [{
    card, side: i === 0 ? ctx.actor : ctx.enemy, column,
}] : []));
const discard = (ctx) => ctx.moveCard(ctx.source.uid, 'waiting');
const exile = (ctx) => ctx.moveCard(ctx.source.uid, 'lobby');

function active(options, resolve) {
    return { active: { options: (ctx) => ctx.zone === 'support' && !fandomSuppressed(ctx.state, ctx.actor, ctx.column) ? options(ctx) : [], resolve } };
}

function assignments(items, slots, limit) {
    const out = [];
    const fill = (chosen, leftItems, leftSlots) => {
        if (chosen.length > 0) out.push({ placements: chosen });
        if (chosen.length >= limit) return;
        // Fix slot order to avoid emitting the same placement in a different resolution order.
        for (const i of leftSlots.keys()) {
            const column = leftSlots[i];
            for (const j of leftItems.keys()) {
                fill([...chosen, { target: leftItems[j].uid, column }],
                    leftItems.filter((_, k) => k !== j), leftSlots.slice(i + 1));
            }
        }
    };
    fill([], items, slots);
    return out;
}

function refill(ctx, candidates, limit) {
    // The source vacates its own slot before the chosen fan cards enter.
    const slots = [...free(ctx.mine.support), ctx.column].sort((a, b) => a - b);
    return assignments(candidates, slots, limit);
}

function setFandomModifier(target, key, data) {
    target.fandomModifiers = { ...target.fandomModifiers, [key]: data };
}

const definitions = {
    'STL-016': active(
        (ctx) => onOwnTurn(ctx) && hasNamedOshi(ctx, 1)
            ? refill(ctx, ctx.mine.waiting.filter((c) => c.id !== id(16) && cards[c.id]?.type === 'fandom'), 1) : [],
        (ctx, move) => { discard(ctx); for (const p of move.placements) ctx.moveCard(p.target, 'support', ctx.actor, p.column); },
    ),
    'STL-017': active(
        (ctx) => !onOwnTurn(ctx) && hasNamedOshi(ctx, 2) ? stella(ctx)
            .filter(({ card, side }) => ctx.atk(side, card) <= 2).map(({ card }) => ({ target: card.uid })) : [],
        (ctx, move) => { discard(ctx); ctx.moveCard(move.target, 'waiting'); },
    ),
    'STL-018': active(
        (ctx) => hasNamedOshi(ctx, 3) ? stella(ctx).map(({ card }) => ({ target: card.uid })) : [],
        (ctx, move) => {
            const target = stella(ctx).find(({card}) => card.uid === move.target).card;
            exile(ctx);
            target.pierce = true;
            target.buffExpiresTurn = ctx.state.turn;
        },
    ),
    'STL-019': active(
        (ctx) => onOwnTurn(ctx) && callPhase(ctx) && hasNamedOshi(ctx, 4) &&
            ctx.source.fandomModifiers?.shift?.turn !== ctx.state.turn
            ? free(ctx.mine.support).map((column) => ({ column })) : [],
        (ctx, move) => {
            const token = ctx.source;
            ctx.moveCard(token.uid, 'support', ctx.actor, move.column);
            setFandomModifier(token, 'shift', { turn: ctx.state.turn });
        },
    ),
    'STL-020': active(
        (ctx) => !onOwnTurn(ctx) && hasNamedOshi(ctx, 5) ? [{}] : [],
        (ctx) => { discard(ctx); ctx.damage(ctx.enemy, 2); },
    ),
    'STL-021': active(
        (ctx) => onOwnTurn(ctx) && hasNamedOshi(ctx, 6) ? [{}] : [],
        (ctx) => { discard(ctx); ctx.heal(ctx.actor, 3); },
    ),
    'STL-022': active(
        (ctx) => onOwnTurn(ctx) && hasNamedOshi(ctx, 7)
            ? refill(ctx, [...ctx.mine.deck, ...ctx.mine.waiting].filter((c) => c.id === id(22)), 2) : [],
        (ctx, move) => { discard(ctx); for (const p of move.placements) ctx.moveCard(p.target, 'support', ctx.actor, p.column); },
    ),
    'STL-023': active(
        (ctx) => !onOwnTurn(ctx) && hasNamedOshi(ctx, 8) &&
            stella(ctx).some(({ column }) => column === ctx.column) ? [{}] : [],
        (ctx) => {
            const targets = stella(ctx).filter(({ column }) => column === ctx.column);
            discard(ctx);
            for (const { card } of targets) ctx.moveCard(card.uid, 'waiting');
        },
    ),
    'STL-024': active(
        (ctx) => onOwnTurn(ctx) && hasNamedOshi(ctx, 9) ? stella(ctx)
            .filter(({ card, side, column }) => column === ctx.column && ctx.atk(side, card) <= 3)
            .map(({ card }) => ({ target: card.uid })) : [],
        (ctx, move) => { ctx.moveCard(move.target, 'lobby'); discard(ctx); },
    ),
    'STL-025': active(
        (ctx) => onOwnTurn(ctx) && callPhase(ctx) && hasOshi(ctx.mine, 10)
            ? free(ctx.other.support).map((column) => ({ column })) : [],
        (ctx, move) => { ctx.moveCard(ctx.source.uid, 'support', ctx.enemy, move.column); },
    ),
    'STL-026': active(
        (ctx) => hasOshi(ctx.mine, 11) ? ctx.mine.waiting.filter((c) => cards[c.id]?.type === 'event')
            .map((c) => ({ target: c.uid })) : [],
        (ctx, move) => { exile(ctx); ctx.moveCard(move.target, 'hand'); },
    ),
    'STL-027': active(
        (ctx) => hasOshi(ctx.mine, 12) ? refill(ctx, [...ctx.mine.hand, ...ctx.mine.waiting]
            .filter((c) => c.id !== id(27) && cards[c.id]?.type === 'fandom'), 3) : [],
        (ctx, move) => { exile(ctx); for (const p of move.placements) ctx.moveCard(p.target, 'support', ctx.actor, p.column); },
    ),
    'STL-029': active(
        (ctx) => onOwnTurn(ctx) && hasNamedOshi(ctx, 14) ? [{}] : [],
        (ctx) => {
            exile(ctx);
            for (const p of [ctx.mine, ctx.other]) if (hasOshi(p, 14)) {
                setFandomModifier(p.oshi, 'damageToOne', { until: ctx.state.turn + 1 });
            }
        },
    ),
    'STL-030': active(
        (ctx) => hasNamedOshi(ctx, 15) && ctx.mine.stage.some((c) => c && cards[c.id]?.atk <= 2) ? [{}] : [],
        (ctx) => {
            discard(ctx);
            for (const target of ctx.mine.stage) if (target && cards[target.id]?.atk <= 2) {
                target.atkBonus = (target.atkBonus ?? 0) + 2;
                target.buffExpiresTurn = ctx.state.turn;
            }
        },
    ),
};

// Direct opposition: neither Arnyang suppresses the rival until a rulings policy exists.
export function fandomSuppressed(state, side, column) {
    const own = state.players[side].support[column];
    const rival = state.players[1 - side].support[column];
    return rival?.id === id(16) && own?.id !== id(16);
}

function fandomStats(ctx) {
    const { state, actor, zone, source, column, target, targetSide, targetColumn } = ctx;
    if (zone !== 'support' || column !== targetColumn || fandomSuppressed(state, actor, column)) return {};
    const own = actor === targetSide;
    switch (source.id) {
        case 'STL-017':
        case 'STL-021':
        case 'STL-030':
            return own ? { atk: 1 } : {};
        case 'STL-019':
            return { atk: 1, def: -1 };
        case 'STL-023':
            return target.fandomModifiers?.inaris?.includes(source.uid) ? { atk: -2 } : {};
        case 'STL-024':
            return own ? {} : { atk: -1 };
        case 'STL-025':
            return { def: -1 };
        case 'STL-026':
        case 'STL-027':
            return own ? { def: 1 } : {};
        default:
            return {};
    }
}

export function markFandomEntrance(state, card, column) {
    const inaris = state.players.flatMap((p, side) => {
        const fan = p.support[column];
        return fan?.id === id(23) && !fandomSuppressed(state, side, column) ? [fan.uid] : [];
    });
    card.fandomModifiers = inaris.length ? { inaris } : {};
}

export function fandomDamage(state, side, amount, isEffect, oshiColumn) {
    if (amount <= 0) return amount;
    const p = state.players[side];
    if (p.oshi?.fandomModifiers?.damageToOne?.until >= state.turn) return 1;
    if (isEffect && Number.isInteger(oshiColumn)) for (const s of [0, 1]) {
        if (state.players[s].support[oshiColumn]?.id === id(20) && !fandomSuppressed(state, s, oshiColumn)) amount++;
    }
    const reductions = p.support.filter((c, column) => c?.id === id(29) && !fandomSuppressed(state, side, column)).length;
    return Math.max(1, amount - reductions);
}

export function fandomDestination(state, side, column, card, to) {
    return to === 'waiting' && card.id === id(18) &&
        (!Number.isInteger(column) || !fandomSuppressed(state, side, column)) ? 'lobby' : to;
}

export function fandomTributeWeight(state, side, column) {
    const p = state.players[side];
    if (p.support[column]?.id !== id(28) || fandomSuppressed(state, side, column)) return 0;
    return hasOshi(p, 13) ? 2 : 1;
}

const auraIds = [17, 19, 21, 23, 24, 25, 26, 27, 30];
for (const n of auraIds) definitions[id(n)] = { ...definitions[id(n)], stats: fandomStats };

definitions[id(18)].redirectWaiting = (ctx) =>
    fandomDestination(ctx.state, ctx.actor, ctx.zone === 'support' ? ctx.column : undefined, ctx.source, 'waiting') === 'lobby' ? 'lobby' : undefined;
definitions[id(22)].supportReaction = {
    options: (ctx) => ctx.state.pending?.kind === 'attack' &&
        ctx.mine.fandomReactionTurn !== ctx.state.turn &&
        !fandomSuppressed(ctx.state, ctx.actor, ctx.column) ? [{}] : [],
    resolve: (ctx) => {
        ctx.mine.fandomReactionTurn = ctx.state.turn;
        ctx.moveCard(ctx.source.uid, 'hand', ctx.actor);
        ctx.state.pending.cancelled = true;
    },
};
definitions[id(28)] = {
    support: {},
    tributeWeight: (ctx) => fandomTributeWeight(ctx.state, ctx.actor, ctx.column),
};
definitions[id(29)].damageTaken = (ctx, { side, amount }) => {
    if (side !== ctx.actor || amount <= 0 || fandomSuppressed(ctx.state, ctx.actor, ctx.column)) return amount;
    return Math.max(1, amount - 1);
};

export const fandomEffects = Object.freeze(definitions);

// These remain explicitly partial until the corresponding timing/window hooks are wired.
export const fandomCoverage = Object.freeze({
    requiresReactionWindow: [id(17), id(20), id(23)],
    requiresSummonSubstitution: [id(28)],
    requiresOshiColumn: [id(20)],
    requiresRuling: [id(16)],
});


// IDs whose workbook effects have hooks in the starter core under its phase policy.
export const verifiedFandomIds = Object.freeze([18, 19, 21, 22, 24, 25, 26, 27, 30].map(id));
