import { useEffect, useMemo, useRef, useState } from "react";

type ColumnId = "left" | "right";

type Card = {
    id: string;
    height: number;
    color: string;
    label: number;
};

type ColumnsState = {
    left: Card[];
    right: Card[];
};

type DragState = {
    card: Card;
    fromColumn: ColumnId;
    pointerClientX: number;
    pointerClientY: number;
    offsetXWithinCard: number;
    offsetYWithinCard: number;
    ghostWidth: number;
    ghostHeight: number;
};

type HighlightState = {
    targetColumn: ColumnId;
    index: number;
    top: number;
    left: number;
    width: number;
    height: number;
};

const GAP_PX = 12;
const CARD_MIN_HEIGHT = 70;
const CARD_MAX_HEIGHT = 120;

function randomInt(min: number, max: number): number {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomColor(): string {
    const hue = randomInt(0, 360);
    const sat = randomInt(55, 75);
    const light = randomInt(55, 70);
    return `hsl(${hue} ${sat}% ${light}%)`;
}

function generateInitialColumns(): ColumnsState {
    let counter = 1;
    const createCard = (prefix: string, i: number): Card => ({
        id: `${prefix}-${i}-${Math.random().toString(36).slice(2, 7)}`,
        height: randomInt(CARD_MIN_HEIGHT, CARD_MAX_HEIGHT),
        color: randomColor(),
        label: counter++,
    });
    const left = Array.from({ length: 4 }).map((_, i) => createCard("L", i));
    const right = Array.from({ length: 4 }).map((_, i) => createCard("R", i));
    return { left, right };
}

function App() {
    const [columns, setColumns] = useState<ColumnsState>(() => generateInitialColumns());
    const [drag, setDrag] = useState<DragState | null>(null);
    const [highlight, setHighlight] = useState<HighlightState | null>(null);

    const leftRef = useRef<HTMLDivElement | null>(null);
    const rightRef = useRef<HTMLDivElement | null>(null);

    const otherColumnOf = (col: ColumnId): ColumnId => (col === "left" ? "right" : "left");

    function getColumnRef(columnId: ColumnId): HTMLDivElement | null {
        return columnId === "left" ? leftRef.current : rightRef.current;
    }

    function calculateInsertIndex(
        cards: Card[],
        pointerYWithinColumn: number
    ): { index: number; offsetTop: number } {
        let offsetTop = 0;
        let index = 0;
        for (let i = 0; i < cards.length; i++) {
            const half = cards[i].height / 2;
            if (pointerYWithinColumn < offsetTop + half) {
                index = i;
                return { index, offsetTop };
            }
            offsetTop += cards[i].height + GAP_PX;
            index = i + 1;
        }
        return { index, offsetTop };
    }

    function moveCardToHighlight(
        current: ColumnsState,
        active: DragState,
        place: HighlightState
    ): ColumnsState {
        const next: ColumnsState = { left: [...current.left], right: [...current.right] };
        const fromArr = next[active.fromColumn];
        const targetArr = next[place.targetColumn];
        const idx = fromArr.findIndex((c) => c.id === active.card.id);
        if (idx !== -1) {
            const [moved] = fromArr.splice(idx, 1);
            const safeIndex = Math.min(Math.max(place.index, 0), targetArr.length);
            targetArr.splice(safeIndex, 0, moved);
        }
        return next;
    }

    useEffect(() => {
        if (!drag) return;
        const activeDrag = drag;

        function onPointerMove(e: PointerEvent) {
            e.preventDefault();
            setDrag((prev) =>
                prev ? { ...prev, pointerClientX: e.clientX, pointerClientY: e.clientY } : prev
            );

            const targetColumn: ColumnId = otherColumnOf(activeDrag.fromColumn);
            const refEl = getColumnRef(targetColumn);
            if (!refEl) return setHighlight(null);

            const rect = refEl.getBoundingClientRect();
            const inside =
                e.clientX >= rect.left &&
                e.clientX <= rect.right &&
                e.clientY >= rect.top &&
                e.clientY <= rect.bottom;
            if (!inside) {
                setHighlight(null);
                return;
            }

            const cardsInTarget = columns[targetColumn];
            const pointerYWithinColumn = e.clientY - rect.top;
            const { index, offsetTop } = calculateInsertIndex(cardsInTarget, pointerYWithinColumn);

            setHighlight({
                targetColumn,
                index,
                top: Math.round(rect.top + offsetTop),
                left: Math.round(rect.left),
                width: Math.round(rect.width),
                height: activeDrag.ghostHeight,
            });
        }

        function onPointerUp() {
            if (highlight) {
                setColumns((prev) => moveCardToHighlight(prev, activeDrag, highlight));
            }

            setHighlight(null);
            setDrag(null);
            window.removeEventListener("pointermove", onPointerMove);
            window.removeEventListener("pointerup", onPointerUp);
        }

        window.addEventListener("pointermove", onPointerMove, { passive: false });
        window.addEventListener("pointerup", onPointerUp);
        return () => {
            window.removeEventListener("pointermove", onPointerMove);
            window.removeEventListener("pointerup", onPointerUp);
        };
    }, [drag, columns, highlight]);

    function handlePointerDown(
        e: React.PointerEvent<HTMLDivElement>,
        card: Card,
        fromColumn: ColumnId
    ) {
        const el = e.currentTarget;
        const rect = el.getBoundingClientRect();
        setDrag({
            card,
            fromColumn,
            pointerClientX: e.clientX,
            pointerClientY: e.clientY,
            offsetXWithinCard: e.clientX - rect.left,
            offsetYWithinCard: e.clientY - rect.top,
            ghostWidth: rect.width,
            ghostHeight: rect.height,
        });
    }

    const spotlightOverlayStyle = useMemo(() => {
        if (!drag) return undefined;
        const x = drag.pointerClientX;
        const y = drag.pointerClientY;
        const size = 140; // radius of the light area
        const bg = `radial-gradient(${size}px ${size}px at ${x}px ${y}px, rgba(0,0,0,0), rgba(0,0,0,0.6))`;
        return { background: bg } as React.CSSProperties;
    }, [drag]);

    return (
        <div className="min-h-screen bg-slate-50 text-slate-800">
            <header className="p-4 border-b bg-white sticky top-0 z-30">
                <h1 className="text-xl font-bold font-mono">Shuffle Board</h1>
                <p className="text-sm text-slate-500">
                    Drag a card to the other column. Drop over the blue highlight to place it.
                </p>
            </header>

            <main className="max-w-5xl mx-auto p-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Left Column */}
                    <div>
                        <h2 className="mb-2 font-semibold">Left</h2>
                        <div
                            ref={leftRef}
                            className="relative rounded-lg border bg-white p-3 min-h-[400px]"
                            style={{}}
                        >
                            <div className="flex flex-col" style={{ gap: `${GAP_PX}px` }}>
                                {columns.left.map((card) => {
                                    const isHidden =
                                        drag?.card.id === card.id && drag?.fromColumn === "left";
                                    return (
                                        <div
                                            key={card.id}
                                            onPointerDown={(e) =>
                                                handlePointerDown(e, card, "left")
                                            }
                                            className="rounded-md shadow-sm cursor-grab active:cursor-grabbing select-none grid place-items-center text-slate-800 font-bold"
                                            style={{
                                                height: card.height,
                                                background: card.color,
                                                opacity: isHidden ? 0 : 1,
                                            }}
                                        >
                                            <span className="text-xl">{card.label}</span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    {/* Right Column */}
                    <div>
                        <h2 className="mb-2 font-semibold">Right</h2>
                        <div
                            ref={rightRef}
                            className="relative rounded-lg border bg-white p-3 min-h-[400px]"
                        >
                            <div className="flex flex-col" style={{ gap: `${GAP_PX}px` }}>
                                {columns.right.map((card) => {
                                    const isHidden =
                                        drag?.card.id === card.id && drag?.fromColumn === "right";
                                    return (
                                        <div
                                            key={card.id}
                                            onPointerDown={(e) =>
                                                handlePointerDown(e, card, "right")
                                            }
                                            className="rounded-md shadow-sm cursor-grab active:cursor-grabbing select-none grid place-items-center text-slate-800 font-bold"
                                            style={{
                                                height: card.height,
                                                background: card.color,
                                                opacity: isHidden ? 0 : 1,
                                            }}
                                        >
                                            <span className="text-xl">{card.label}</span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                </div>
            </main>

            {/* Darkness + spotlight overlay (below dragged card and highlight) */}
            {drag && (
                <div
                    className="fixed inset-0 z-40 pointer-events-none"
                    style={spotlightOverlayStyle}
                />
            )}

            {/* Blue highlight overlay (above darkness) */}
            {drag && highlight && (
                <div
                    className="fixed z-50 rounded-md border border-blue-400 bg-blue-200/60 pointer-events-none transition-all duration-200 ease-out"
                    style={{
                        top: highlight.top,
                        left: highlight.left,
                        width: highlight.width,
                        height: highlight.height,
                    }}
                />
            )}

            {/* Drag ghost card (above highlight) */}
            {drag && (
                <div
                    className="fixed z-[60] rounded-md shadow-lg pointer-events-none"
                    style={{
                        top: drag.pointerClientY - drag.offsetYWithinCard,
                        left: drag.pointerClientX - drag.offsetXWithinCard,
                        width: drag.ghostWidth,
                        height: drag.ghostHeight,
                        background: drag.card.color,
                        opacity: 0.9,
                        display: "grid",
                        placeItems: "center",
                        color: "#1f2937",
                        fontWeight: 700,
                        fontSize: "1.25rem",
                    }}
                >
                    {drag.card.label}
                </div>
            )}
        </div>
    );
}

export default App;
