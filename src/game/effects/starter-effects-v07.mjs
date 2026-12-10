import { cards, cardIds } from "../data/starter-cards-v07.mjs";
import * as oshi from "./starter-oshi-effects.mjs";
import * as fandom from "./starter-fandom-effects.mjs";
import * as stella from "./starter-stella-effects.mjs";
import * as event from "./starter-event-effects.mjs";

const implementation = {
    ...oshi.oshiEffects ?? oshi.starterOshiEffects ?? {},
    ...fandom.fandomEffects ?? {},
    ...stella.stellaEffects ?? {},
    ...event.eventEffects ?? event.starterEventEffects ?? {}
};

const candidates = new Set([
    ...(oshi.verifiedOshiIds ?? []),
    ...(fandom.verifiedFandomIds ?? []),
    ...(stella.verifiedStellaIds ?? []),
    ...(event.verifiedEventIds ?? [])
]);

function confirmed(id) {
    const card = cards[id];
    const behavior = implementation[id];
    if (card.type === "stella" && !card.text && !behavior) return true;
    if (!candidates.has(id) || !behavior || behavior.unsupported === true) return false;
    if (card.type === "oshi") return Boolean(behavior.skill && behavior.ultimate);
    if (card.type === "event") return Boolean(behavior.event || behavior.reaction);
    return true;
}

export const verifiedCardIds = Object.freeze(cardIds.filter(confirmed));
const verified = new Set(verifiedCardIds);
export const unsupportedCardIds = Object.freeze(cardIds.filter((id) => !verified.has(id)));

export const effects = Object.freeze(Object.fromEntries(
    Object.entries(implementation).filter(([id]) => verified.has(id))
));

