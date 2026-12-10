import { ai, apply, attackPower, cards, currentActor, defaults, kinds, legal, newDuel, phases, provisional, validate } from "../game/core/oshi-rules.mjs";

const oshi_ids = Object.keys(cards).filter((id) => cards[id].type === "oshi");

export function new_show({ first, deck = defaults, oshi, rng = Math.random }) {
    const rivals = oshi_ids.filter((id) => id !== oshi);
    return newDuel({ first, decks: [deck, defaults], oshis: [oshi, rivals[Math.floor(rng() * rivals.length)]], rng });
}

export function show_plan(state, pick) {
    const moves = legal(state, 0);
    const attacks = pick?.side === 0 && pick.zone === "field" ? moves.filter((move) => move.key === "attack" && move.u === pick.uid) : [];
    const options = moves.filter((move) => {
        if (move.key === "next" || move.key === "pass" || move.key === "attack") return false;
        if (state.pending) return true;
        if (pick?.side !== 0) return false;
        return pick.zone === "oshi" ? ["skill", "ult"].includes(move.key) : move.u === pick.uid;
    });
    return { moves, attacks, options, phase: moves.find((move) => move.key === "next" || move.key === "pass") };
}

export function target_move(state, pick, target) {
    if (target?.side !== 1 || !["oshi", "field"].includes(target.zone)) return null;
    return show_plan(state, pick).attacks.find((move) => move.v === (target.zone === "oshi" ? undefined : target.uid)) || null;
}

export function mount_theater(doc) {
    const $ = (id) => doc.getElementById(id);
    const collections = { ...defaults };
    let state = null;
    let first = null;
    let selection = null;
    let timer = 0;
    let last_focus = null;
    const el = (tag, class_name, content) => {
        const node = doc.createElement(tag);
        if (class_name) node.className = class_name;
        if (content != null) node.textContent = content;
        return node;
    };
    const make_button = (label, listener, class_name) => {
        const button = el("button", class_name, label);
        button.type = "button";
        button.addEventListener("click", listener);
        return button;
    };
    const image = (card) => {
        if (!card.art) return null;
        const node = el("img");
        node.src = `art/${card.art}.webp`;
        node.alt = "";
        node.draggable = false;
        return node;
    };

    function setup() {
        const former = $("oshi-choice").querySelector("input:checked")?.value;
        const choices = oshi_ids.filter((id) => collections[id] > 0);
        const active = choices.includes(former) ? former : choices[0];
        $("oshi-choice").replaceChildren(...oshi_ids.map((id) => {
            const label = el("label");
            const radio = el("input");
            radio.type = "radio";
            radio.name = "oshi";
            radio.value = id;
            radio.checked = active === id;
            radio.disabled = !choices.includes(id);
            const text = el("span", "", cards[id].name);
            text.append(el("small", "", `HP ${cards[id].hp}`));
            label.append(radio);
            const art = image(cards[id]);
            if (art) label.append(art);
            label.append(text);
            return label;
        }));
        $("deck-count").textContent = `${Object.values(collections).reduce((sum, n) => sum + n, 0)}장`;
        try {
            validate(collections);
            $("open-curtain").disabled = first === null || !active;
            $("setup-error").textContent = "";
        } catch (error) {
            $("open-curtain").disabled = true;
            $("setup-error").textContent = error.message;
        }
    }

    function picked_card() {
        if (!selection || !state) return null;
        const player = state.players[selection.side];
        return selection.zone === "oshi" ? player.oshi : player[selection.zone]?.find((item) => item.uid === selection.uid);
    }

    function select(target) {
        const hit = target_move(state, selection, target);
        if (hit) {
            perform(hit);
            return;
        }
        const repeat = selection?.uid === target.uid && selection.zone === target.zone && selection.side === target.side;
        selection = repeat ? null : target;
        last_focus = target;
        render(true);
    }

    function card_button(item, target, class_name, plan) {
        const definition = cards[item.id];
        const alternate = target_move(state, selection, target);
        const focused = selection?.uid === target.uid && selection.side === target.side && selection.zone === target.zone;
        const ready = target.side === 0 && (plan.moves.some((move) => move.u === item.uid) ||
            (target.zone === "oshi" && plan.moves.some((move) => move.key === "skill" || move.key === "ult")));
        const button = make_button("", () => select(target), class_name);
        if (ready) button.classList.add("is-ready");
        if (alternate) button.classList.add("is-target");
        const label = target.zone === "oshi" ? `${target.side ? "상대" : "내"} 오시 · ${definition.name}` : definition.name;
        button.setAttribute("aria-label", alternate ? `공격 대상 · ${label}` : label);
        button.setAttribute("aria-pressed", String(focused));
        button.dataset.focusKey = `${target.side}-${target.zone}-${item.uid}`;
        return button;
    }

    function render_side(side, plan) {
        const player = state.players[side];
        const definition = cards[player.oshi.id];
        const name = side ? "rival" : "my";
        const oshi = card_button(player.oshi, { side, zone: "oshi", uid: player.oshi.uid }, "heart", plan);
        const art = image(definition);
        if (art) oshi.append(art);
        oshi.append(el("small", "", side ? "별그림자의 오시" : "내 오시"), el("strong", "", definition.name));
        oshi.append(el("span", "", `HP ${player.hp} / ${player.cap}${player.layers.length ? ` · ${player.layers.length}겹` : ""}`));
        const meter = el("meter");
        meter.max = player.cap;
        meter.value = player.hp;
        meter.setAttribute("aria-label", "오시 체력");
        oshi.append(meter);
        $(""+name+"-emblem").replaceChildren(oshi, el("p", "resources", `덱 ${player.deck.length} · 묘지 ${player.grave.length}${side ? ` · 손패 ${player.hand.length}` : ""}`));

        const lineup = el("div", "lineup");
        for (const [zone, title] of [["field", "스테이지"], ["support", "응원석"]]) {
            const lane = el("div");
            lane.append(el("h3", "", title));
            const slots = el("div", "slots");
            for (let index = 0; index < 3; index++) {
                const item = player[zone][index];
                if (!item) {
                    const absent = el("span", "slot empty");
                    absent.setAttribute("aria-label", "빈 자리");
                    slots.append(absent);
                    continue;
                }
                const def = cards[item.id];
                const button = card_button(item, { side, zone, uid: item.uid }, "slot", plan);
                const art = zone === "field" ? image(def) : null;
                if (art) button.append(art);
                button.append(el("b", "", def.name));
                if (zone === "field") button.append(el("strong", "", `ATK ${attackPower(player, item)}`));
                slots.append(button);
            }
            lane.append(slots);
            lineup.append(lane);
        }
        $(name + "-lanes").replaceChildren(lineup);
    }

    function render(restore_focus = false) {
        if (!state) return;
        if (selection && !picked_card()) selection = null;
        const plan = show_plan(state, selection);
        const acting = currentActor(state) === 0;
        const active_side = state.active === 0 ? "내 턴" : "별그림자 턴";
        $("phase-title").textContent = `${String(state.turn).padStart(2, "0")}막 · ${active_side}`;
        $("steps").replaceChildren(...phases.map((name, index) => {
            const item = el("li", "", name);
            if (index === state.phase) item.setAttribute("aria-current", "step");
            return item;
        }));
        $("table").toggleAttribute("data-aiming", plan.attacks.length > 0);
        $("stage-call").textContent = state.winner !== null ? "결투 종료" :
            plan.attacks.length ? "표시된 공격 대상을 선택하세요" : state.pending ? (acting ? "상대 공격 · 대응 또는 통과" : "상대가 대응 중") :
                !acting ? "별그림자의 행동을 기다리는 중" : state.phase === 2 ? (state.turn === 1 ? "첫 턴은 공격할 수 없어요" : "공격할 스텔라를 선택하세요") : `${phases[state.phase]} 페이즈`;
        render_side(1, plan);
        render_side(0, plan);
        const hand = state.players[0].hand;
        $("hand-count").textContent = `손패 ${hand.length}`;
        $("hand").replaceChildren(...hand.map((item, index) => {
            const def = cards[item.id];
            const button = card_button(item, { side: 0, zone: "hand", uid: item.uid }, "hand-card", plan);
            const art = image(def);
            if (art) button.append(art);
            button.append(el("small", "", kinds[def.type]), el("strong", "", def.name));
            button.style.setProperty("--fan", Math.max(-4, Math.min(4, (index - (hand.length - 1) / 2) * 1.5)) + "deg");
            return button;
        }));
        const picked = picked_card();
        const readout = el("div", "card-copy");
        if (picked) {
            const def = cards[picked.id];
            readout.append(el("strong", "", def.name), el("small", "", def.text));
        } else {
            readout.append(el("small", "", acting ? "카드를 선택하면 효과와 가능한 행동을 볼 수 있어요." : ""));
        }
        const commands = el("div", "cue-moves");
        for (const move of [...plan.options, ...(plan.phase ? [plan.phase] : [])]) {
            const action = make_button(move.label, () => perform(move));
            if (["next", "pass"].includes(move.key)) action.dataset.primary = "";
            commands.append(action);
        }
        $("cue").replaceChildren(readout, commands);
        $("show-log").replaceChildren(...state.log.map((line) => el("li", "", line)));
        if (restore_focus && last_focus) {
            const { side, zone, uid } = last_focus;
            $("theater").querySelector(`[data-focus-key="${side}-${zone}-${uid}"]`)?.focus({ preventScroll: true });
        }
        if (state.winner !== null) {
            $("ending-title").textContent = state.winner === 0 ? "무대의 승리" : "별그림자의 승리";
            if (!$("end-show").open) $("end-show").showModal();
        } else if (!acting && !timer) {
            timer = setTimeout(() => {
                timer = 0;
                if (state && currentActor(state) === 1) {
                    const next = ai(state);
                    if (next) perform(next, 1);
                }
            }, 340);
        }
    }

    function perform(move, actor = 0) {
        if (!state) return;
        try {
            state = apply(state, actor, move);
            selection = null;
            last_focus = null;
            render();
            if (actor === 0 && state.winner === null) $("phase-title").focus({ preventScroll: true });
        } catch (error) {
            $("stage-call").textContent = error.message;
        }
    }

    function restart() {
        clearTimeout(timer);
        timer = 0;
        state = null;
        first = null;
        selection = null;
        last_focus = null;
        $("end-show").close();
        $("theater").hidden = true;
        $("casting").hidden = false;
        $("roll").disabled = false;
        $("oshi-cast").hidden = true;
        $("roll-result").textContent = "결투의 선공을 결정하세요.";
        setup();
        $("roll").focus();
    }

    $("assumptions").textContent = provisional;
    $("deck-grid").replaceChildren(...Object.keys(cards).map((id) => {
        const label = el("label", "", cards[id].name);
        const input = el("input");
        input.type = "number";
        input.min = 0;
        input.max = 3;
        input.step = 1;
        input.value = collections[id];
        input.setAttribute("aria-label", `${cards[id].name} 카드 수`);
        input.addEventListener("input", () => { collections[id] = input.value === "" ? 0 : Number(input.value); setup(); });
        label.append(input);
        return label;
    }));
    $("roll").addEventListener("click", () => {
        first = Math.random() < .5 ? 0 : 1;
        $("roll-result").textContent = first === 0 ? "내가 먼저 시작해요." : "별그림자가 먼저 시작해요.";
        $("roll").disabled = true;
        $("oshi-cast").hidden = false;
        setup();
        $("oshi-choice").querySelector("input:checked")?.focus();
    });
    $("cast-form").addEventListener("submit", (event) => {
        event.preventDefault();
        if (first === null) return;
        try {
            const selected = new FormData(event.currentTarget).get("oshi");
            state = new_show({ first, deck: collections, oshi: selected });
            $("casting").hidden = true;
            $("theater").hidden = false;
            render();
            $("phase-title").focus();
        } catch (error) {
            $("setup-error").textContent = error.message;
        }
    });
    $("restart").addEventListener("click", restart);
    $("again").addEventListener("click", restart);
    $("end-show").addEventListener("cancel", (event) => event.preventDefault());
    setup();
}

if (typeof document !== "undefined") mount_theater(document);