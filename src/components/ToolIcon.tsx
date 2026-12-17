import { useId, type CSSProperties } from "react";
import type { Category } from "@/lib/labels";

/**
 * Animated category icons. Each icon acts out what its tool does, using SVG path animation
 * (stroke-dashoffset draws, clip-path flutes, per-path transforms). It plays when the parent
 * `.t-card` is hovered or focused. With reduced motion, the finished icon shows.
 */
export type IconKind = "drill" | "plant" | "whisk" | "tent" | "saw" | "washer" | "stove" | "ladder";

export function iconFor(category: Category, name = ""): IconKind {
  if (/saw/i.test(name)) return "saw";
  if (/pressure|washer|hose/i.test(name)) return "washer";
  if (/stove|grill|bbq/i.test(name)) return "stove";
  if (/ladder/i.test(name)) return "ladder";
  switch (category) {
    case "power_tools":
      return "drill";
    case "garden":
      return "plant";
    case "kitchen":
      return "whisk";
    case "camping":
      return "tent";
    case "cleaning":
      return "washer";
    default:
      return "ladder";
  }
}

const v = (x: string, y: string, delay?: string) => ({ "--x": x, "--y": y, animationDelay: delay }) as CSSProperties;

export function ToolIcon({ kind, size = 30 }: { kind: IconKind; size?: number }) {
  const uid = useId().replace(/:/g, "");
  const common = { className: "ic", viewBox: "0 0 32 32", width: size, height: size, "aria-hidden": true } as const;
  switch (kind) {
    case "drill":
      return (
        <svg {...common}>
          <defs>
            <clipPath id={`dr-${uid}`}>
              <rect x="22.6" y="11" width="5.6" height="3" />
            </clipPath>
          </defs>
          <path className="dr-wall" d="M30.5 6v13" stroke="#9DB3A3" strokeDasharray="2 2" />
          <g className="dr-push">
            <g className="dr-shake">
              <path d="M5 9.5h12.5a2.5 2.5 0 0 1 2.5 2.5v1a2.5 2.5 0 0 1-2.5 2.5H5a1.5 1.5 0 0 1-1.5-1.5v-3A1.5 1.5 0 0 1 5 9.5z" />
              <path d="M8 15.5l-1.5 7.5h5l1.5-7.5" />
              <path d="M5.5 23h8v3.5h-8z" />
              <path d="M20 11h2.5v3H20" />
              <path d="M22.5 12.5h5.5" />
              <g clipPath={`url(#dr-${uid})`}>
                <path className="dr-flute" strokeWidth="1.1" d="M21 14l1.2-3M23 14l1.2-3M25 14l1.2-3M27 14l1.2-3M29 14l1.2-3M31 14l1.2-3" />
              </g>
            </g>
          </g>
          <circle className="dr-chip" cx="29.5" cy="12.5" r=".9" style={v("-3px", "-5px")} />
          <circle className="dr-chip" cx="29.5" cy="12.5" r=".8" style={v("-4px", "3.5px", "220ms")} />
          <circle className="dr-chip" cx="29.5" cy="12.5" r=".7" style={v("-1px", "-6px", "430ms")} />
        </svg>
      );
    case "plant":
      return (
        <svg {...common}>
          <path d="M7 27h18" />
          <g className="pl-all">
            <path className="pl-stem dash" pathLength={1} d="M16 27V11" />
            <path className="pl-leaf pl-l1" d="M16 22c-1-3.6-3.8-5.4-8-5.4.8 3.9 3.6 5.6 8 5.4z" />
            <path className="pl-leaf pl-l2" d="M16 17.5c1-3.6 3.8-5.4 8-5.4-.8 3.9-3.6 5.6-8 5.4z" />
            <path className="pl-leaf pl-l3" d="M16 11c-1.6-1.6-1.8-3.8-.2-6 1.9 1.7 2 4 .2 6z" />
          </g>
        </svg>
      );
    case "whisk":
      return (
        <svg {...common}>
          <defs>
            <clipPath id={`wk-${uid}`}>
              <path d="M4.5 17h23c0 6-5.1 10-11.5 10S4.5 23 4.5 17z" />
            </clipPath>
          </defs>
          <g className="wk-move">
            <g className="wk-tilt">
              <g transform="rotate(28 16 20)">
                <path d="M16 2v8" />
                <path d="M16 10c-3 1.5-4.2 5-3.2 7.6.7 1.8 2 2.4 3.2 2.4s2.5-.6 3.2-2.4c1-2.6-.2-6.1-3.2-7.6z" />
                <path d="M16 10c-1.2 1.8-1.6 5.6-.9 8.2.3.9.6 1.8.9 1.8s.6-.9.9-1.8c.7-2.6.3-6.4-.9-8.2z" strokeWidth="1.3" />
              </g>
            </g>
          </g>
          <path d="M4.5 17h23c0 6-5.1 10-11.5 10S4.5 23 4.5 17z" fill="#E7F0E7" stroke="none" />
          <g clipPath={`url(#wk-${uid})`}>
            <path className="wk-wave" d="M-2 19.6q1.5-1.2 3 0t3 0 3 0 3 0 3 0 3 0 3 0 3 0 3 0 3 0 3 0 3 0" />
          </g>
          <path d="M3.5 17h25M4.5 17c0 6 5.1 10 11.5 10s11.5-4 11.5-10M12 27h8" />
          <circle className="wk-drop" cx="13" cy="18" r=".8" style={v("-3px", "-4px")} />
          <circle className="wk-drop" cx="19" cy="18" r=".7" style={v("3px", "-4.5px", "260ms")} />
        </svg>
      );
    case "tent":
      return (
        <svg {...common}>
          <path d="M2.5 26.5h27" />
          <g className="tn-all">
            <path className="tn-fab" d="M5.5 26.5L16 7l10.5 19.5z" />
            <path className="tn-side dash" pathLength={1} d="M5.5 26.5L16 7" />
            <path className="tn-side dash" pathLength={1} d="M26.5 26.5L16 7" />
            <path className="tn-door dash" pathLength={1} d="M12.5 26.5L16 18.5l3.5 8" />
            <path className="tn-tip" d="M16 7V4.5" />
          </g>
          <path className="tn-s1" d="M4 26.5l-1.6 1.8" />
          <path className="tn-s2" d="M28 26.5l1.6 1.8" />
        </svg>
      );
    case "saw":
      return (
        <svg {...common}>
          <path d="M2 24.5h28M2 29h28" />
          <path className="cs-kerf dash" pathLength={1} d="M2 26.8h11" stroke="#8A5A2B" strokeWidth="1.4" />
          <g className="cs-saw">
            <circle className="cs-teeth" pathLength={30} cx="13" cy="17" r="7.6" />
            <circle cx="13" cy="17" r="5" strokeWidth="1.2" />
            <circle cx="13" cy="17" r="1.2" fill="currentColor" stroke="none" />
            <path d="M3 15.5a10 10 0 0 1 20 0" />
            <path d="M20.5 8.5l4-3.5h4" />
          </g>
          <circle className="cs-dust" cx="20" cy="24" r=".8" style={v("4px", "-4px")} />
          <circle className="cs-dust" cx="20" cy="24" r=".7" style={v("6px", "-1.5px", "180ms")} />
          <circle className="cs-dust" cx="20" cy="24" r=".6" style={v("3px", "-6px", "340ms")} />
        </svg>
      );
    case "washer":
      return (
        <svg {...common}>
          <g className="ws-gun">
            <path d="M4 10h8.5a1.5 1.5 0 0 1 1.5 1.5v2H4z" />
            <path d="M7 13.5l-1.8 7h3.6l1.4-7" />
            <path d="M14 11.75h6.5" />
            <path d="M6.6 20.5c0 4 2.8 6.5 7.4 6.5" />
          </g>
          <path className="ws-jet" d="M20.5 11.75L29 8" />
          <path className="ws-jet" d="M20.5 11.75H30" />
          <path className="ws-jet" d="M20.5 11.75L29 15.5" />
          <circle className="ws-drop" cx="29.5" cy="11.75" r=".8" style={v("1.5px", "-4px")} />
          <circle className="ws-drop" cx="29.5" cy="11.75" r=".7" style={v("2px", "3.5px", "300ms")} />
        </svg>
      );
    case "stove":
      return (
        <svg {...common}>
          <path className="st-heat dash" pathLength={1} d="M13.5 7.5c-.9-.9.9-1.8 0-2.7" />
          <path className="st-heat st-heat2 dash" pathLength={1} d="M18.5 7.5c-.9-.9.9-1.8 0-2.7" />
          <path className="st-fl st-f1" d="M12.6 18c-1.3 0-2-.9-2-1.9 0-1.4 1.2-2.2 2-4 .8 1.8 2 2.6 2 4 0 1-.7 1.9-2 1.9z" />
          <path className="st-fl st-f3" d="M19.4 18c-1.3 0-2-.9-2-1.9 0-1.4 1.2-2.2 2-4 .8 1.8 2 2.6 2 4 0 1-.7 1.9-2 1.9z" />
          <g className="st-f2">
            <path className="st-fl" d="M16 18c-2 0-3.1-1.3-3.1-2.9 0-2.1 1.8-3.4 3.1-6.1 1.3 2.7 3.1 4 3.1 6.1 0 1.6-1.1 2.9-3.1 2.9z" />
            <path className="st-core" d="M16 18c-.9 0-1.4-.6-1.4-1.3 0-.9.8-1.5 1.4-2.8.6 1.3 1.4 1.9 1.4 2.8 0 .7-.5 1.3-1.4 1.3z" />
          </g>
          <path d="M11 18.6h10" />
          <path d="M5.5 20h21" />
          <path d="M7 20v5.5A1.5 1.5 0 0 0 8.5 27h15a1.5 1.5 0 0 0 1.5-1.5V20" />
          <circle cx="11" cy="23.5" r="1.2" />
          <circle cx="21" cy="23.5" r="1.2" />
        </svg>
      );
    case "ladder":
      return (
        <svg {...common}>
          <path d="M10 4L7 28M22 4l3 24" />
          <path className="ld-r dash" pathLength={1} d="M7.7 23.5h16.6" />
          <path className="ld-r ld-r2 dash" pathLength={1} d="M8.3 19h15.4" />
          <path className="ld-r ld-r3 dash" pathLength={1} d="M8.85 14.5h14.3" />
          <path className="ld-r ld-r4 dash" pathLength={1} d="M9.4 10h13.2" />
          <path className="ld-r ld-r5 dash" pathLength={1} d="M10 5.5h12" />
          <path className="ld-up" d="M27 8.5l2-2.5 2 2.5" />
        </svg>
      );
  }
}
