import { cards } from "../data/starter-cards-v07.mjs";

const list = (zone) => zone.filter(Boolean);
const index_cards = (zone) => list(zone).map((card) => ({ target: card.uid }));
const is_fandom = (card) => cards[card.id]?.type === "fandom";
const halloween = (card) => cards[card.id]?.raw.E?.includes("할로윈 나이트");
const placement = (tributeStage, tributeSupport = 0, hp = 0) =>
    ({ ...(tributeStage && { tributeStage }), ...(tributeSupport && { tributeSupport }), ...(hp && { hp }) });

const draw_on_appearance = ({ actor, draw }) => draw(actor, 1);

export const stellaEffects = {
    "STL-032": {
        placement: placement(1),
        summon: {
            options: ({ mine }) => {
                const options = index_cards(list(mine.waiting).filter(is_fandom));
                return options.length ? options : [{}];
            },
            resolve: ({ mine, actor, moveCard }, { target }) => {
                if (target) moveCard(target, "hand", actor);
                const top = mine.deck[0];
                if (top) moveCard(top.uid, "lobby", actor);
            }
        }
    },
    "STL-034": { placement: placement(2) },
    "STL-035": { placement: placement(0, 1) },
    "STL-036": { placement: placement(1) },
    "STL-037": { stats: ({ other, source, target }) => target.uid === source.uid ? { atk: list(other.stage).length } : {} },
    "STL-040": { placement: {}, onAttackDeclared: ({ actor, damage }, declaration) => {
        if (declaration.actor !== actor) damage(declaration.actor, 1);
    } },
    "STL-041": { placement: placement(1, 0, 1) },
    "STL-042": { placement: placement(2) },
    "STL-044": { placement: placement(2) },
    "STL-045": { stats: ({ mine, other, source, target }) => target.uid === source.uid ? { def: [...list(mine.stage), ...list(other.stage)].filter(halloween).length } : {} },
    "STL-046": { placement: placement(1) },
    "STL-048": {
        placement: placement(1),
        summon: {
            options: ({ other, enemy, def }) => {
                const options = index_cards(list(other.stage).filter((card) => def(enemy, card) <= 3));
                return options.length ? options : [{}];
            },
            resolve: ({ moveCard }, { target }) => {
                if (target) moveCard(target, "hand");
            }
        }
    },
    "STL-050": { placement: placement(2) },
    "STL-051": { stats: ({ source, target, defending }) => source.uid === target.uid && defending && cards[defending.id]?.atk > cards[source.id].atk ? { atk: 3 } : {} },
    "STL-054": { placement: placement(2), pierce: true },
    "STL-056": {
        placement: placement(2),
        summon: { options: () => [{}], resolve: draw_on_appearance },
        onSpecial: draw_on_appearance
    },
    "STL-058": { placement: placement(1) },
    "STL-059": { placement: placement(1), stats: ({ target }) => cards[target.id]?.atk <= 2 ? { atk: 1 } : {} },
    "STL-060": { attack: {
        options: ({ mine, source, target }) => target ? list(mine.stage)
            .filter((card) => card.uid !== source.uid).map((card) => ({ tribute: card.uid })) : [],
        resolve: ({ moveCard }, { tribute }) => moveCard(tribute, "waiting")
    } }
};

// These terms are not covered by the base summon/stat registry. Keep them visible
// to the engine/UI instead of presenting a conditional card as complete.
export const stellaUnsupported = Object.freeze({
    "STL-034": "optional special-summon board wipe (requires special summon origin and effect destruction)",
    "STL-036": "hand special summon if only opponent has a stage card",
    "STL-042": "forbid special summon and optional HP-3 destruction replacement",
    "STL-044": "reactive hand special summon on opponent Stella entering the stage",
    "STL-050": "hand special summon based on enemy support, and method-specific field wipe",
    "STL-058": "once-per-turn protection against effect destruction"
});

export const verifiedStellaIds = Object.freeze(
    Object.keys(cards).filter((id) => cards[id].type === "stella" && !Object.hasOwn(stellaUnsupported, id))
);

export default stellaEffects;
