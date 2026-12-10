const move = (options, resolve) => ({ options, resolve });
const single = resolve => move(() => [{}], resolve);
const occupied = row => row.filter(Boolean);
const slots = row => row.flatMap((card, index) => card ? [] : [index]);
const type = (ctx, card) => ctx.state.catalog[card.id]?.type;
const of = (ctx, zone, kind) => occupied(zone).filter(card => type(ctx, card) === kind);
const uid = card => card.uid;
const picks = (cards, field = 'v') => cards.map(card => ({ [field]: uid(card) }));
const pairs = (from, targets) => from.flatMap(card => targets.map(target => ({ cost: uid(card), v: uid(target) })));
const summons = (cards, row) => cards.flatMap(card => slots(row).map(column => ({ v: uid(card), column })));
const original = (ctx, card) => ctx.state.catalog[card.id]?.atk;
const place = (ctx, v, zone, column) => ctx.moveCard(v, zone, ctx.actor, column);
const cardAt = (ctx, v) => ctx.find(v).card;
const destroy = (ctx, card) => ctx.moveCard(uid(card), 'waiting');
const end = ctx => ctx.state.turn;
const nextEnd = ctx => end(ctx) + 1;

function cardStatus(ctx, v, change, through) {
    const card = cardAt(ctx, v);
    if (change.noAttack) card.cannotAttackThrough = Math.max(card.cannotAttackThrough ?? 0, through);
    for (const key of ['pierce', 'attackLimit', 'directBlocked']) {
        if (change[key] !== undefined) {
            card[key] = change[key];
            card.buffExpiresTurn = through;
        }
    }
    if (change.atk !== undefined || change.def !== undefined) {
        addStats(ctx, { uid: v, atk: change.atk, def: change.def, through });
    }
}

function addStats(ctx, status) {
    ctx.source.oshiStats = [...(ctx.source.oshiStats ?? []).filter(s => s.through >= end(ctx)), status];
}

function oshiStats(ctx) {
    if (ctx.targetSide !== ctx.actor || ctx.targetColumn < 0) return {};
    const statuses = (ctx.source.oshiStats ?? []).filter(s => s.through >= end(ctx) && (s.uid === undefined || s.uid === uid(ctx.target)));
    const sum = key => statuses.reduce((n, status) => n + (status[key] ?? 0), 0);
    return { atk: sum('atk'), def: sum('def') };
}

function groups(cards, count, start = 0) {
    if (count === 0) return [[]];
    return cards.slice(start).flatMap((card, index) =>
        groups(cards, count - 1, start + index + 1).map(tail => [uid(card), ...tail]));
}

const capacity = (ctx, cards) => Math.min(cards.length, slots(ctx.mine.stage).length);
const weak = (ctx, zone) => of(ctx, zone, 'stella').filter(card => original(ctx, card) <= 2);

export const starterOshiEffects = Object.freeze({
    'STL-001': {
        skill: move(ctx => {
            const duplicate = new Set(occupied(ctx.mine.support).map(card => card.id));
            const candidates = of(ctx, [...ctx.mine.hand, ...ctx.mine.waiting], 'fandom').filter(card => !duplicate.has(card.id));
            return summons(candidates, ctx.mine.support);
        }, (ctx, a) => place(ctx, a.v, 'support', a.column)),
        ultimate: move(ctx => groups(occupied(ctx.mine.support), 3).map(costs => ({ costs })), (ctx, a) => {
            for (const cost of a.costs) ctx.moveCard(cost, 'lobby');
            for (const target of occupied(ctx.other.stage)) ctx.moveCard(uid(target), 'hand');
        }),
    },
    'STL-002': {
        skill: move(ctx => pairs(of(ctx, ctx.mine.hand, 'event'), occupied(ctx.other.stage).filter(card => ctx.def(ctx.enemy, card) <= 3)),
            (ctx, a) => {
                ctx.moveCard(a.cost, 'lobby');
                destroy(ctx, cardAt(ctx, a.v));
            }),
        ultimate: single(ctx => {
            for (const target of occupied([...ctx.mine.stage, ...ctx.other.stage])) destroy(ctx, target);
            ctx.draw(ctx.actor, 2);
        }),
    },
    'STL-003': {
        stats: oshiStats,
        skill: move(ctx => pairs(of(ctx, ctx.mine.hand, 'fandom'), occupied(ctx.mine.stage)), (ctx, a) => {
            ctx.moveCard(a.cost, 'lobby');
            cardStatus(ctx, a.v, { attackLimit: 2 }, end(ctx));
        }),
        ultimate: move(ctx => picks(occupied(ctx.mine.stage)), (ctx, a) => {
            const threshold = original(ctx, cardAt(ctx, a.v));
            for (const side of [ctx.actor, ctx.enemy]) {
                for (const target of occupied(ctx.state.players[side].stage)) {
                    if (uid(target) !== a.v && ctx.atk(side, target) < threshold) destroy(ctx, target);
                }
            }
            cardStatus(ctx, a.v, { atk: threshold, directBlocked: true }, end(ctx));
        }),
    },
    'STL-004': {
        stats: oshiStats,
        skill: move(ctx => pairs(ctx.mine.waiting, occupied(ctx.mine.stage)), (ctx, a) => {
            ctx.moveCard(a.cost, 'lobby');
            cardStatus(ctx, a.v, { atk: 1 }, end(ctx));
        }),
        ultimate: single(ctx => addStats(ctx, { atk: 2, through: end(ctx) })),
    },
    'STL-005': {
        onEnd: ctx => {
            if (!ctx.mine.attackedThisTurn) {
                ctx.mine.normalUsed = true;
                ctx.damage(ctx.enemy, 2);
            }
        },
        ultimate: single(ctx => {
            const count = ctx.state.players.reduce((s, p) => s + of(ctx, p.waiting, 'event').length, 0);
            ctx.damage(ctx.enemy, Math.min(count, 10));
        }),
    },
    'STL-006': {
        skill: move(ctx => ctx.mine.hp > 2 ? [{}] : [], ctx => {
            ctx.payHP(ctx.actor, 2);
            ctx.draw(ctx.actor, 1);
            if (ctx.state.winner === null) ctx.defer(ctx.actor, { step: 'rizeReturnCard' });
        }),
        choices: {
            rizeReturnCard: move(ctx => picks(ctx.mine.hand), (ctx, a) => ctx.moveCard(a.v, 'deck', ctx.actor)),
        },
        ultimate: move(ctx => ctx.mine.hp > 5 ? [{}] : [], ctx => {
            ctx.payHP(ctx.actor, 5);
            ctx.source.oshiSummonLimitThrough = end(ctx);
        }),
    },
    'STL-007': {
        skill: move(ctx => occupied(ctx.mine.support).length > occupied(ctx.other.stage).length ? [{}] : [], ctx =>
            (ctx.source.oshiDamageReductionThrough = nextEnd(ctx))),
        damageTaken: (ctx, incoming) => incoming.side === ctx.actor && ctx.source.oshiDamageReductionThrough >= end(ctx)
            ? Math.max(0, incoming.amount - 1) : incoming.amount,
        ultimate: move(ctx => {
            const support = occupied(ctx.mine.support);
            return [0, 1, 2].flatMap(count => groups(support, count).flatMap(costs => {
                const available = [...ctx.mine.lobby, ...support.filter(card => costs.includes(uid(card)))];
                return groups(available, 2).map(targets => ({ costs, targets }));
            }));
        }, (ctx, a) => {
            for (const cost of a.costs) ctx.moveCard(cost, 'lobby');
            for (const target of a.targets) ctx.moveCard(target, 'hand', ctx.actor);
        }),
    },
    'STL-008': {
        stats: oshiStats,
        ultimate: move(ctx => ctx.mine.deck.length ? [{}] : [], ctx => {
            const revealed = ctx.mine.deck.slice(0, 4);
            if (of(ctx, revealed, 'stella').length) {
                ctx.defer(ctx.actor, { step: 'shibukiReveal', revealed: revealed.map(uid) });
            } else {
                for (const card of revealed) ctx.moveCard(uid(card), 'waiting');
            }
        }),
        choices: {
            shibukiReveal: move(ctx => {
                const stella = of(ctx, ctx.choice.revealed.map(v => cardAt(ctx, v)), 'stella');
                return [...picks(stella), ...summons(stella, ctx.mine.stage)];
            }, (ctx, a) => {
                if (a.column === undefined) ctx.moveCard(a.v, 'hand', ctx.actor);
                else ctx.specialSummon(a.v, a.column);
                for (const v of ctx.choice.revealed) if (v !== a.v) ctx.moveCard(v, 'waiting');
            }),
        },
        skill: move(ctx => ctx.mine.hand.flatMap(cost => {
            if (ctx.mine.eventsThisTurn > 0 || !occupied(ctx.mine.stage).length) return [{ cost: uid(cost) }];
            return occupied(ctx.mine.stage).map(target => ({ cost: uid(cost), v: uid(target) }));
        }), (ctx, a) => {
            ctx.moveCard(a.cost, 'waiting');
            ctx.draw(ctx.actor, 1);
            if (a.v !== undefined) cardStatus(ctx, a.v, { def: 1 }, nextEnd(ctx));
        }),
    },
    'STL-009': {
        ultimate: single(ctx => {
            if (ctx.other.hand.length) ctx.defer(ctx.enemy, { step: 'rinDiscard' });
            else if (occupied(ctx.other.stage).length) ctx.defer(ctx.actor, { step: 'rinReturn' });
        }),
        choices: {
            rinDiscard: move(ctx => groups(ctx.mine.hand, Math.min(2, ctx.mine.hand.length)).map(targets => ({ targets })), (ctx, a) => {
                for (const v of a.targets) ctx.moveCard(v, 'waiting');
                if (occupied(ctx.mine.stage).length) ctx.defer(ctx.enemy, { step: 'rinReturn' });
            }),
            rinReturn: move(ctx => picks(occupied(ctx.other.stage)), (ctx, a) => ctx.moveCard(a.v, 'hand')),
        },
        skill: move(ctx => pairs(ctx.mine.hand, occupied(ctx.other.stage).filter(card => ctx.atk(ctx.enemy, card) <= 3)),
            (ctx, a) => {
                ctx.moveCard(a.cost, 'waiting');
                ctx.moveCard(a.v, 'hand');
            }),
    },
    'STL-011': {
        ultimate: move(ctx => picks(occupied(ctx.mine.stage), 'cost'), (ctx, a) => {
            ctx.moveCard(a.cost, 'lobby');
            ctx.other.oshi.oshiNoEventThrough = end(ctx);
        }),
    },
    'STL-013': {
        stats: oshiStats,
        skill: move(ctx => ctx.mine.deck.length >= 2 ? [{}] : [], ctx => {
            const revealed = ctx.mine.deck.slice(0, 2);
            for (const card of revealed) ctx.moveCard(uid(card), 'waiting');
            if (of(ctx, revealed, 'stella').length && occupied(ctx.mine.stage).length) ctx.defer(ctx.actor, { step: 'rangBoost' });
        }),
        choices: {
            rangBoost: move(ctx => picks(occupied(ctx.mine.stage)), (ctx, a) => cardStatus(ctx, a.v, { atk: 1 }, end(ctx))),
        },
        ultimate: move(ctx => {
            const recover = ctx.mine.waiting.filter(card => ['event', 'fandom'].includes(type(ctx, card)));
            return summons(of(ctx, ctx.mine.waiting, 'stella'), ctx.mine.stage)
                .flatMap(a => recover.map(card => ({ ...a, recover: uid(card) })));
        }, (ctx, a) => {
            ctx.specialSummon(a.v, a.column);
            cardStatus(ctx, a.v, { noAttack: true }, end(ctx));
            ctx.moveCard(a.recover, 'hand', ctx.actor);
        }),
    },
    'STL-010': {
        stats: oshiStats,
        skill: single(ctx => ctx.damage(ctx.enemy, Math.min(occupied(ctx.other.stage).length, occupied(ctx.other.support).length))),
        ultimate: single(ctx => {
            ctx.damage(ctx.enemy, occupied(ctx.other.stage).length + occupied(ctx.other.support).length);
            addStats(ctx, { atk: 1, through: end(ctx) });
        }),
    },
    'STL-012': {
        stats: oshiStats,
        skill: move(ctx => pairs(occupied(ctx.mine.support), occupied(ctx.other.stage)), (ctx, a) => {
            ctx.moveCard(a.cost, 'waiting');
            ctx.moveCard(a.v, 'hand');
        }),
        ultimate: move(ctx => picks(occupied(ctx.mine.stage)), (ctx, a) =>
            cardStatus(ctx, a.v, { atk: occupied(ctx.mine.support).length, pierce: true }, end(ctx))),
    },
    'STL-014': {
        stats: oshiStats,
        skill: move(ctx => picks(occupied(ctx.mine.stage)), (ctx, a) => {
            cardStatus(ctx, a.v, { def: 2 }, nextEnd(ctx));
            cardStatus(ctx, a.v, { noAttack: true }, end(ctx));
        }),
        ultimate: single(ctx => {
            ctx.heal(ctx.actor, 6);
            ctx.source.oshiDamageSetThrough = nextEnd(ctx);
        }),
        damageTaken: (ctx, incoming) => incoming.side === ctx.actor && ctx.source.oshiDamageSetThrough >= end(ctx) && incoming.amount > 0
            ? 1 : incoming.amount,
    },
    'STL-015': {
        skill: move(ctx => summons(weak(ctx, ctx.mine.hand), ctx.mine.stage), (ctx, a) => ctx.specialSummon(a.v, a.column)),
        ultimate: move(ctx => capacity(ctx, weak(ctx, ctx.mine.waiting)) ? [{}] : [], ctx => {
            ctx.defer(ctx.actor, { step: 'marySummons', remaining: capacity(ctx, weak(ctx, ctx.mine.waiting)) });
        }),
        choices: {
            marySummons: move(ctx => summons(weak(ctx, ctx.mine.waiting), ctx.mine.stage), (ctx, a) => {
                place(ctx, a.v, 'stage', a.column);
                const remaining = ctx.choice.remaining - 1;
                if (remaining > 0) ctx.defer(ctx.actor, { step: 'marySummons', remaining });
            }),
        },
    },
});

export const unsupportedOshiEffects = Object.freeze({
    'STL-011.skill': '다음 상대 엔드까지 발동한 스텔라 효과 2회 무효',
});

export const oshiEffects = starterOshiEffects;
export const verifiedOshiIds = Object.freeze(['STL-001', 'STL-002', 'STL-003', 'STL-004', 'STL-005', 'STL-006', 'STL-007', 'STL-008', 'STL-009', 'STL-010', 'STL-012', 'STL-013', 'STL-014', 'STL-015']);
