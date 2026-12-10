import { cards } from '../data/starter-cards-v07.mjs';

const typeOf = (card) => cards[card?.id]?.type;
const item = (slots, uid) => slots.find((card) => card?.uid === uid);
const top = (deck, n) => deck.slice(0, n);
const defOf = (ctx, card) => ctx.def(ctx.actor, card);
const reveal = (ctx, uids) => {
    if (!uids.length) return;
    const revealed = uids.map((uid) => {
        const card = ctx.find(uid)?.card;
        return cards[card?.id]?.name ?? card?.id;
    });
    ctx.state.log.unshift(`공개: ${revealed.join(', ')}`);
};
const alive = (slots) => slots.filter(Boolean);
const empty = (slots) => slots.flatMap((card, i) => card ? [] : [i]);
const ownedBy = (card, side) => card.owner ?? side;
const exact = (items, n, start = 0, prefix = []) => {
    if (n === 0) return [prefix];
    const choices = [];
    for (let i = start; i <= items.length - n; i++) {
        choices.push(...exact(items, n - 1, i + 1, [...prefix, items[i]]));
    }
    return choices;
};
const upTo = (items, n, min = 0) => Array.from(
    { length: Math.min(n, items.length) - min + 1 },
    (_, i) => exact(items, i + min),
).flatMap((choice) => choice);
const permutations = (items) => items.length ? items.flatMap(
    (value, i) => permutations(items.filter((_, index) => index !== i)).map((tail) => [value, ...tail]),
) : [[]];
const event = (options, resolve) => ({ event: { options, resolve } });
const targets = (cards) => cards.map((card) => ({ targetUid: card.uid }));
const hasHook = (ctx, ...names) => names.every((name) => typeof ctx[name] === 'function');
const ownWaiting = (ctx, type) => ctx.mine.waiting.filter((card) => typeOf(card) === type);
const toOwnerHand = (ctx, card, side) => ctx.moveCard(card.uid, 'hand', ownedBy(card, side));
const shelfIds = (list) => list.map((card) => card.uid);

export const starterEventEffects = {
    'STL-061': {
        ...event(
            (ctx) => ctx.mine.deck.length ? [{}] : [],
            (ctx) => ctx.defer(ctx.actor, { step: 'choose-top-card', inspectedUids: shelfIds(top(ctx.mine.deck, 3)) }),
        ),
        choices: {
            'choose-top-card': {
                options: (ctx) => {
                    const valid = ctx.choice.inspectedUids.map((uid) => item(ctx.mine.deck, uid)).filter(
                        (card) => typeOf(card) === 'oshi' || typeOf(card) === 'stella',
                    );
                    return valid.length ? targets(valid) : [{}];
                },
                resolve: (ctx, { targetUid }) => {
                    if (targetUid !== undefined) reveal(ctx, [targetUid]);
                    for (const uid of ctx.choice.inspectedUids) {
                        ctx.moveCard(uid, uid === targetUid ? 'hand' : 'waiting', ctx.actor);
                    }
                },
            },
        },
    },
    'STL-062': event(
        (ctx) => hasHook(ctx, 'destroy') ? targets([...alive(ctx.other.stage), ...alive(ctx.other.support)]) : [],
        (ctx, { targetUid }) => ctx.destroy(targetUid),
    ),
    'STL-063': event(
        (ctx) => alive(ctx.mine.stage).flatMap(
            (card) => alive(ctx.mine.support).map((payment) => ({ targetUid: card.uid, paymentUids: [payment.uid] })),
        ),
        (ctx, { targetUid, paymentUids }) => {
            ctx.moveCard(paymentUids[0], 'lobby');
            const card = ctx.find(targetUid).card;
            card.effectProtected = true;
            card.buffExpiresTurn = ctx.state.turn;
        },
    ),
    'STL-064': event(
        (ctx) => targets(alive(ctx.mine.stage)),
        (ctx, { targetUid }) => {
            const card = ctx.find(targetUid).card;
            card.atkBonus = (card.atkBonus ?? 0) + 1;
            card.pierce = true;
            card.buffExpiresTurn = ctx.state.turn;
        },
    ),
    'STL-065': event(
        (ctx) => exact(shelfIds(ownWaiting(ctx, 'event')), 2).map((paymentUids) => ({ paymentUids })),
        (ctx, { paymentUids }) => {
            for (const uid of paymentUids) ctx.moveCard(uid, 'lobby', ctx.actor);
            ctx.damage(ctx.enemy, 3);
        },
    ),
    'STL-066': event(
        () => [{}],
        (ctx) => { ctx.mine.starterEvent066Turn = ctx.state.turn; },
    ),
    'STL-067': event(
        (ctx) => hasHook(ctx, 'shuffle') ? upTo(shelfIds([...ctx.mine.lobby, ...ctx.other.lobby]), 3)
            .map((selectedUids) => ({ selectedUids })) : [],
        (ctx, { selectedUids }) => {
            const owners = new Set();
            for (const uid of selectedUids) {
                const ours = item(ctx.mine.lobby, uid);
                const card = ours ?? item(ctx.other.lobby, uid);
                const owner = ownedBy(card, ours ? ctx.actor : ctx.enemy);
                owners.add(owner);
                ctx.moveCard(uid, 'deck', owner);
            }
            for (const owner of owners) ctx.shuffle(owner);
            ctx.draw(ctx.actor, 1);
        },
    ),
    'STL-068': {
        ...event(
            (ctx) => ctx.mine.deck.length ? [{}] : [],
            (ctx) => {
                const inspected = top(ctx.mine.deck, 5);
                const shown = shelfIds(inspected.filter((card) => typeOf(card) === 'oshi'));
                reveal(ctx, shown);
                for (const uid of shown) ctx.moveCard(uid, 'hand', ctx.actor);
                ctx.defer(ctx.actor, { step: 'order-deck-bottom', inspectedUids: shelfIds(inspected.filter(
                    (card) => typeOf(card) !== 'oshi',
                )) });
            },
        ),
        choices: {
            'order-deck-bottom': {
                options: (ctx) => permutations(ctx.choice.inspectedUids).map((orderedUids) => ({ orderedUids })),
                resolve: (ctx, { orderedUids }) => {
                    for (const uid of orderedUids) ctx.moveCard(uid, 'deck', ctx.actor);
                },
            },
        },
    },
    'STL-069': event(
        (ctx) => upTo(shelfIds(alive(ctx.other.support)), 2, 1).map((selectedUids) => ({ selectedUids })),
        (ctx, { selectedUids }) => {
            for (const uid of selectedUids) toOwnerHand(ctx, item(ctx.other.support, uid), ctx.enemy);
        },
    ),
    'STL-070': event(
        (ctx) => {
            const pets = [...ctx.mine.hand, ...ctx.mine.waiting].filter((card) => card.id === 'STL-025');
            return empty(ctx.other.support).flatMap((column) => pets.flatMap(
                (card) => ctx.mine.hand.filter(
                    (payment) => payment.uid !== card.uid && payment.uid !== ctx.source.uid,
                ).map((payment) => ({ targetUid: card.uid, paymentUids: [payment.uid], column })),
            ));
        },
        (ctx, { targetUid, paymentUids, column }) => {
            ctx.moveCard(paymentUids[0], 'lobby', ctx.actor);
            ctx.moveCard(targetUid, 'support', ctx.enemy, column);
        },
    ),
    'STL-071': event(
        (ctx) => ctx.mine.starterEvent071Turn !== ctx.state.turn && ctx.mine.deck.length >= 2
            ? targets(ownWaiting(ctx, 'event')) : [],
        (ctx, { targetUid }) => {
            ctx.mine.starterEvent071Turn = ctx.state.turn;
            for (const card of top(ctx.mine.deck, 2)) ctx.moveCard(card.uid, 'lobby', ctx.actor);
            ctx.moveCard(targetUid, 'hand', ctx.actor);
        },
    ),
    'STL-072': event(
        (ctx) => targets([...ctx.mine.waiting, ...ctx.mine.lobby].filter((card) => typeOf(card) === 'oshi')),
        (ctx, { targetUid }) => ctx.moveCard(targetUid, 'hand', ctx.actor),
    ),
    'STL-073': event(
        (ctx) => hasHook(ctx, 'shuffleDeck') ? exact(shelfIds(ownWaiting(ctx, 'stella')), 3)
            .map((selectedUids) => ({ selectedUids })) : [],
        (ctx, { selectedUids }) => {
            for (const uid of selectedUids) ctx.moveCard(uid, 'deck', ctx.actor);
            ctx.shuffle(ctx.actor);
            ctx.draw(ctx.actor, 1);
        },
    ),
    'STL-074': event(
        () => [{}],
        (ctx) => ctx.heal(ctx.actor, alive(ctx.mine.stage).some((card) => defOf(ctx, card) >= 5) ? 6 : 4),
    ),
    'STL-075': event(
        (ctx) => upTo(shelfIds(ownWaiting(ctx, 'stella').filter((card) => cards[card.id].atk <= 2)), 2, 1)
            .map((selectedUids) => ({ selectedUids })),
        (ctx, { selectedUids }) => {
            for (const uid of selectedUids) ctx.moveCard(uid, 'hand', ctx.actor);
        },
    ),
    'STL-076': {
        reaction: {
            options: (ctx) => ctx.pending?.kind === 'special'
                && ctx.pending.sourceActor === ctx.enemy
                && ctx.find(ctx.pending.sourceUid)?.zone === 'stage' ? [{}] : [],
            resolve: (ctx) => ctx.moveCard(ctx.pending.sourceUid, 'hand'),
        },
    },
    'STL-078': {
        reaction: {
            options: (ctx) => ctx.pending?.kind === 'skill' && ctx.pending.sourceActor === ctx.enemy
                ? ctx.mine.hand.filter((card) => card.uid !== ctx.source.uid).map((card) => ({ paymentUids: [card.uid] }))
                : [],
            resolve: (ctx, { paymentUids }) => {
                ctx.moveCard(paymentUids[0], 'lobby', ctx.actor);
                ctx.pending.cancelled = true;
            },
        },
    },
};

export const eventRequirements = Object.freeze({
    'STL-077': 'Stat modification response window and stat sign inversion',
    'STL-079': 'Incoming damage response window and next own-turn skill restriction',
    'STL-080': 'Pending effect destruction set and delayed special appearance',
});
export const eventEffects = starterEventEffects;
export const verifiedEventIds = Object.freeze(Object.keys(eventEffects).filter((id) => !Object.hasOwn(eventRequirements, id)));