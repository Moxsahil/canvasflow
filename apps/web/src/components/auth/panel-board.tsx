'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { animate, motion, useReducedMotion } from 'framer-motion';

/**
 * A small board on the sign-in pages, in the editor's own look: a teammate
 * draws a plan, another drops a note on it, and then it is the visitor's to
 * rearrange, with the arrows keeping up. Drawn as SVG rather than run on the
 * real engine, which is too much to load beside a sign-in form.
 */

const VIEW = { width: 360, height: 500 };
const SURFACE = '#111113';
const HAND = { fontFamily: 'Excalifont, cursive' };

const BOX = { width: 150, height: 60 };
const NOTE = { width: 122, height: 108 };

interface Point {
  x: number;
  y: number;
}

/** `at` is when it is drawn, in seconds. */
const BOXES = {
  sketch: { text: 'Sketch the idea', stroke: '#1971c2', at: 0.4 },
  share: { text: 'Share the board', stroke: '#2f9e44', at: 1.5 },
  ship: { text: 'Ship it', stroke: '#f08c00', at: 2.6 },
} as const;

const NOTES = {
  review: { lines: ['Ask Sam to', 'review'], fill: '#ffec99', at: 3.3 },
  demo: { lines: ['Demo on', 'Friday'], fill: '#a5d8ff', at: 3.8 },
} as const;

type BoxId = keyof typeof BOXES;
type NoteId = keyof typeof NOTES;
type ItemId = BoxId | NoteId;

const ARROWS: { from: BoxId; to: BoxId; at: number }[] = [
  { from: 'sketch', to: 'share', at: 1.1 },
  { from: 'share', to: 'ship', at: 2.2 },
];

const PLACES: Record<ItemId, Point> = {
  sketch: { x: 8, y: 68 },
  share: { x: 200, y: 166 },
  ship: { x: 8, y: 264 },
  review: { x: 38, y: 372 },
  demo: { x: 206, y: 344 },
};
/** Where the last note is put down before Mahak carries it to its place. */
const DEMO_START: Point = { x: 226, y: 24 };
const CARRY = { delay: 4.5, duration: 1.1 };

/** A rounded box as a pen draws one: two passes that do not quite agree. */
const BOX_PATH = [
  'M14 1 C60 -1 100 2 135 0 Q150 1 149 15 C151 30 148 40 150 46 Q149 60 135 59 C90 61 50 58 14 60 Q0 59 1 45 C-1 30 2 22 0 14 Q1 0 16 1',
  'M12 0 C50 2 95 -1 137 1 Q149 0 150 13 C148 28 151 38 149 47 Q150 59 134 60 C95 58 55 61 13 59 Q1 60 0 46 C2 32 -1 24 1 13 Q0 1 12 0',
].join(' ');

const isNote = (id: ItemId): id is NoteId => id in NOTES;

/** Where the line from a box's middle towards `target` leaves the box, with a little air. */
function edgeOf(box: Point, target: Point): Point {
  const half = { x: BOX.width / 2 + 3, y: BOX.height / 2 + 3 };
  const dx = target.x - box.x;
  const dy = target.y - box.y;
  const reach = Math.min(1, 1 / Math.max(Math.abs(dx) / half.x, Math.abs(dy) / half.y, 0.001));
  return { x: box.x + dx * reach, y: box.y + dy * reach };
}

function arrowPath(from: Point, to: Point): string {
  const middle = (p: Point) => ({ x: p.x + BOX.width / 2, y: p.y + BOX.height / 2 });
  const start = edgeOf(middle(from), middle(to));
  const end = edgeOf(middle(to), middle(from));
  const angle = Math.atan2(end.y - start.y, end.x - start.x);
  const barb = (turn: number) =>
    `${end.x - 14 * Math.cos(angle + turn)} ${end.y - 14 * Math.sin(angle + turn)}`;
  return `M${start.x} ${start.y} L${end.x} ${end.y} M${barb(0.42)} L${end.x} ${end.y} L${barb(-0.42)}`;
}

export function PanelBoard({ className }: { className?: string }) {
  const still = useReducedMotion() ?? false;
  const svg = useRef<SVGSVGElement>(null);
  const [places, setPlaces] = useState({ ...PLACES, demo: DEMO_START });
  const [held, setHeld] = useState<ItemId | null>(null);
  const grip = useRef<Point>({ x: 0, y: 0 });
  const carry = useRef<{ stop: () => void } | null>(null);
  // Mahak's pointer rides on the carried note, and stays where it is let go.
  const [mahak, setMahak] = useState(DEMO_START);

  useEffect(() => {
    const move = (t: number) => {
      const at = {
        x: DEMO_START.x + (PLACES.demo.x - DEMO_START.x) * t,
        y: DEMO_START.y + (PLACES.demo.y - DEMO_START.y) * t,
      };
      setPlaces((now) => ({ ...now, demo: at }));
      setMahak(at);
    };
    const run = animate(0, 1, {
      ...(still ? { duration: 0 } : { ...CARRY, ease: 'easeInOut' }),
      onUpdate: move,
    });
    carry.current = run;
    return () => run.stop();
  }, [still]);

  /** The pointer, in the drawing's own units. */
  function pointer(event: PointerEvent): Point {
    const matrix = svg.current?.getScreenCTM();
    if (!matrix) return { x: 0, y: 0 };
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return { x, y };
  }

  function drag(id: ItemId) {
    const size = isNote(id) ? NOTE : BOX;
    return {
      onPointerDown(event: PointerEvent<SVGGElement>) {
        if (event.button !== 0) return;
        if (id === 'demo') carry.current?.stop();
        event.currentTarget.setPointerCapture(event.pointerId);
        const at = pointer(event);
        grip.current = { x: at.x - places[id].x, y: at.y - places[id].y };
        setHeld(id);
      },
      onPointerMove(event: PointerEvent<SVGGElement>) {
        if (held !== id) return;
        const at = pointer(event);
        const keep = (value: number, max: number) => Math.min(Math.max(value, 2), max - 2);
        setPlaces((now) => ({
          ...now,
          [id]: {
            x: keep(at.x - grip.current.x, VIEW.width - size.width),
            y: keep(at.y - grip.current.y, VIEW.height - size.height),
          },
        }));
      },
      onLostPointerCapture: () => setHeld(null),
      transform: `translate(${places[id].x} ${places[id].y})`,
      className: 'cursor-grab touch-none active:cursor-grabbing',
    };
  }

  const timed = (at: number, duration: number) =>
    still ? { duration: 0 } : { delay: at, duration, ease: 'easeOut' as const };
  const drawn = (at: number, duration = 0.6) => ({
    initial: { pathLength: 0, opacity: 0 },
    animate: { pathLength: 1, opacity: 1 },
    transition: { ...timed(at, duration), opacity: timed(at, 0.01) },
  });
  const shown = (at: number, duration = 0.25) => ({
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    transition: timed(at, duration),
  });

  return (
    <svg
      ref={svg}
      viewBox={`0 0 ${VIEW.width} ${VIEW.height}`}
      role="img"
      aria-label="A CanvasFlow board where two people plan a launch: sketch the idea, share the board, ship it."
      className={className}
      style={HAND}
    >
      <motion.text x={8} y={36} fontSize={26} fill="#fafafa" {...shown(0.1)}>
        Launch week
      </motion.text>

      {ARROWS.map(({ from, to, at }) => (
        <motion.path
          key={from}
          d={arrowPath(places[from], places[to])}
          fill="none"
          stroke="#e4e4e7"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          {...drawn(at, 0.4)}
        />
      ))}

      {(Object.keys(BOXES) as BoxId[]).map((id) => {
        const { text, stroke, at } = BOXES[id];
        return (
          <g key={id} {...drag(id)}>
            <rect {...BOX} rx={14} fill={SURFACE} fillOpacity={held === id ? 0.85 : 0} />
            <motion.path
              d={BOX_PATH}
              fill="none"
              stroke={stroke}
              strokeWidth={1.75}
              strokeLinecap="round"
              {...drawn(at)}
            />
            <motion.text
              x={BOX.width / 2}
              y={BOX.height / 2 + 6}
              textAnchor="middle"
              fontSize={16}
              fill="#fafafa"
              className="select-none"
              {...shown(at + 0.4)}
            >
              {text}
            </motion.text>
          </g>
        );
      })}

      {(Object.keys(NOTES) as NoteId[]).map((id) => {
        const { lines, fill, at } = NOTES[id];
        return (
          <g key={id} {...drag(id)}>
            <motion.g {...shown(at)}>
              <rect {...NOTE} rx={4} fill={fill} />
              {lines.map((line, index) => (
                <text
                  key={line}
                  x={NOTE.width / 2}
                  y={NOTE.height / 2 - 5 + index * 23}
                  textAnchor="middle"
                  fontSize={18}
                  fill="#1b1b1f"
                  className="select-none"
                >
                  {line}
                </text>
              ))}
            </motion.g>
          </g>
        );
      })}

      {/* Sahil goes from box to box as each is drawn, and ends beside a note. */}
      <motion.g
        className="pointer-events-none"
        initial={{ x: 60, y: 40, opacity: 0 }}
        animate={{
          x: [60, 150, 344, 344, 150, 150, 166],
          y: [40, 118, 200, 216, 300, 312, 466],
          opacity: 1,
        }}
        transition={
          still
            ? { duration: 0 }
            : {
                delay: 0.3,
                duration: 3.4,
                ease: 'easeInOut',
                times: [0, 0.2, 0.36, 0.52, 0.68, 0.82, 1],
                opacity: { delay: 0.2, duration: 0.2 },
              }
        }
      >
        <Cursor name="Sahil" colour="#a3e635" flip />
      </motion.g>
      <motion.g className="pointer-events-none" {...shown(3.7)}>
        <g transform={`translate(${mahak.x + 70} ${mahak.y + 84})`}>
          <Cursor name="Mahak" colour="#f87171" />
        </g>
      </motion.g>
    </svg>
  );
}

/** Somebody else's pointer, named as the editor names it. `flip` puts the name on its left. */
function Cursor({ name, colour, flip = false }: { name: string; colour: string; flip?: boolean }) {
  const width = name.length * 6.5 + 16;
  return (
    <g style={{ fontFamily: 'var(--font-inter-ui), sans-serif' }}>
      <path d="M0 0 L12 4.5 L6.8 6.8 L4.5 12 Z" fill={colour} />
      <g transform={`translate(${flip ? -width - 2 : 10} 12)`}>
        <rect width={width} height={18} rx={9} fill={SURFACE} />
        <rect width={width} height={18} rx={9} fill={colour} fillOpacity={0.25} />
        <text x={width / 2} y={12.8} textAnchor="middle" fontSize={11} fill={colour}>
          {name}
        </text>
      </g>
    </g>
  );
}
