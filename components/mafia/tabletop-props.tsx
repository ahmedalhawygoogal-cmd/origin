import { cn } from "@/lib/utils";

interface TableWoodDetailsProps {
  playerCount: number;
}

/**
 * Subtle brushed mahogany wood-grain curves rendered inside the oval table top.
 * Pure inline SVG stretched softly to follow the elliptical surface.
 */
export function TableWoodGrain() {
  return (
    <svg
      viewBox="0 0 400 260"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.22]"
    >
      <g fill="none" strokeLinecap="round">
        {/* Soft flowing mahogany grain lines */}
        <path
          d="M-20 42 C90 24, 210 58, 420 34"
          stroke="#2A160B"
          strokeWidth="2.2"
        />
        <path
          d="M-20 68 C110 48, 250 82, 420 58"
          stroke="#8C5D39"
          strokeWidth="1.2"
          opacity="0.55"
        />
        <path
          d="M-20 98 C80 84, 230 112, 420 88"
          stroke="#2A160B"
          strokeWidth="1.8"
        />
        <path
          d="M-20 128 C120 112, 260 144, 420 120"
          stroke="#7C5030"
          strokeWidth="1.3"
          opacity="0.5"
        />
        <path
          d="M-20 158 C100 146, 255 172, 420 152"
          stroke="#241209"
          strokeWidth="2"
        />
        <path
          d="M-20 188 C95 170, 240 202, 420 180"
          stroke="#8A5B37"
          strokeWidth="1.15"
          opacity="0.45"
        />
        <path
          d="M-20 218 C115 202, 265 232, 420 210"
          stroke="#26130A"
          strokeWidth="2.2"
        />
        {/* Subtle plank seams */}
        <path
          d="M0 92 L400 92"
          stroke="#221108"
          strokeWidth="0.9"
          opacity="0.42"
        />
        <path
          d="M0 168 L400 168"
          stroke="#221108"
          strokeWidth="0.9"
          opacity="0.42"
        />
      </g>
    </svg>
  );
}

/**
 * Understated antique-gold double hairline inlay framing the center card zone.
 */
export function TableGoldInlay() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-[10.5%] rounded-[50%] border border-[#C9A063]/35 shadow-[inset_0_0_0_1px_rgba(20,10,5,0.45)] sm:inset-[11%]"
    >
      <div className="absolute inset-[6px] rounded-[50%] border border-[#C9A063]/18 sm:inset-[8px]" />
      {/* Four tiny compass diamond inlays */}
      <span className="absolute left-1/2 top-0 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-[#C9A063]/65" />
      <span className="absolute bottom-0 left-1/2 h-1.5 w-1.5 -translate-x-1/2 translate-y-1/2 rotate-45 bg-[#C9A063]/65" />
      <span className="absolute left-0 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-[#C9A063]/65" />
      <span className="absolute right-0 top-1/2 h-1.5 w-1.5 translate-x-1/2 -translate-y-1/2 rotate-45 bg-[#C9A063]/65" />
    </div>
  );
}

/**
 * Tiny flat-SVG face-down dark role card with crisp antique-gold border.
 */
function MiniRoleCard({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 38"
      aria-hidden="true"
      className={cn("block overflow-visible", className)}
    >
      {/* Subtle grounded wood shadow */}
      <rect x="2" y="3" width="25" height="34" rx="4" fill="#180D07" opacity="0.55" />
      {/* Card body */}
      <rect
        x="1"
        y="1"
        width="25"
        height="34"
        rx="4"
        fill="#141A26"
        stroke="#141414"
        strokeWidth="1.6"
      />
      {/* Antique gold back frame */}
      <rect
        x="4"
        y="4"
        width="19"
        height="28"
        rx="2.2"
        fill="none"
        stroke="#C9A063"
        strokeWidth="1.15"
        opacity="0.82"
      />
      {/* Subtle back crest */}
      <polygon
        points="13.5,11 18,18 13.5,25 9,18"
        fill="#1E2636"
        stroke="#C9A063"
        strokeWidth="1"
        opacity="0.78"
      />
      <circle cx="13.5" cy="18" r="1.6" fill="#C9A063" opacity="0.85" />
    </svg>
  );
}

/**
 * Tiny stacked brass token / coaster resting on the mahogany table.
 */
function MiniBrassTokens({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 28"
      aria-hidden="true"
      className={cn("block overflow-visible", className)}
    >
      {/* Contact shadow */}
      <ellipse cx="18" cy="18" rx="12" ry="8" fill="#160B06" opacity="0.52" />
      {/* Back darker brass disc */}
      <g transform="translate(2, 1)">
        <ellipse cx="12" cy="14" rx="8.5" ry="6.2" fill="#6E4E24" stroke="#141414" strokeWidth="1.4" />
        <ellipse cx="12" cy="12" rx="8.5" ry="6.2" fill="#A97D3D" stroke="#141414" strokeWidth="1.3" />
        <ellipse cx="12" cy="12" rx="5.5" ry="3.8" fill="none" stroke="#E5C88B" strokeWidth="0.9" opacity="0.75" />
      </g>
      {/* Front slightly offset gold token */}
      <g transform="translate(10, 4)">
        <ellipse cx="12" cy="14" rx="8.5" ry="6.2" fill="#7D5829" stroke="#141414" strokeWidth="1.4" />
        <ellipse cx="12" cy="12" rx="8.5" ry="6.2" fill="#C9A063" stroke="#141414" strokeWidth="1.3" />
        <ellipse cx="12" cy="12" rx="5.3" ry="3.6" fill="none" stroke="#F4E2B8" strokeWidth="0.9" opacity="0.85" />
        <path d="M6.5 10.5 Q12 7.5 17 10" fill="none" stroke="#FFF4D8" strokeWidth="1" strokeLinecap="round" opacity="0.65" />
      </g>
    </svg>
  );
}

/**
 * Tiny crimson wax-sealed dossier note tucked quietly near the inner edge.
 */
function MiniSealedEnvelope({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 38 28"
      aria-hidden="true"
      className={cn("block overflow-visible", className)}
    >
      <rect x="2.5" y="4" width="33" height="21" rx="3" fill="#160B06" opacity="0.52" />
      <rect
        x="1.5"
        y="2"
        width="33"
        height="21"
        rx="3"
        fill="#231D1A"
        stroke="#141414"
        strokeWidth="1.5"
      />
      <rect
        x="3.8"
        y="4.2"
        width="28.4"
        height="16.6"
        rx="1.8"
        fill="none"
        stroke="#C9A063"
        strokeWidth="0.75"
        opacity="0.55"
      />
      <path
        d="M2.5 3 L18 14 L33.5 3"
        fill="#2E2622"
        stroke="#141414"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      {/* Tiny crimson wax seal */}
      <circle cx="18" cy="13.5" r="4" fill="#9E2A2B" stroke="#141414" strokeWidth="1.2" />
      <circle cx="16.9" cy="12.4" r="1.2" fill="#E05D52" opacity="0.65" />
    </svg>
  );
}

/**
 * Renders 3 quiet, balanced tabletop props nestled inside the oval wood rim
 * without crowding the center narrator card or player nameplates.
 */
export function TabletopProps({ playerCount }: TableWoodDetailsProps) {
  const isSeven = playerCount === 7;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-[50%]"
    >
      {/* Upper face-down card pair / top-center card */}
      <div
        className={cn(
          "absolute opacity-90",
          isSeven
            ? "left-1/2 top-[19.5%] -translate-x-1/2 -rotate-[8deg] sm:top-[16%]"
            : "left-[23%] top-[15.5%] -rotate-[14deg] sm:left-[24%] sm:top-[16.5%]",
        )}
      >
        <MiniRoleCard className="h-[28px] w-[21px] sm:h-[34px] sm:w-[25px]" />
      </div>

      {/* Lower-right paired face-down dark role cards */}
      <div
        className={cn(
          "absolute opacity-92",
          isSeven
            ? "bottom-[18%] right-[25%] sm:bottom-[15%] sm:right-[23%]"
            : "bottom-[16.5%] right-[22%] sm:bottom-[15%] sm:right-[22%]",
        )}
      >
        <div className="relative h-[30px] w-[30px] sm:h-[36px] sm:w-[36px]">
          <MiniRoleCard className="absolute left-0 top-0 h-[28px] w-[21px] -rotate-[18deg] sm:h-[34px] sm:w-[25px]" />
          <MiniRoleCard className="absolute bottom-0 right-0 h-[28px] w-[21px] rotate-[10deg] sm:h-[34px] sm:w-[25px]" />
        </div>
      </div>

      {/* Lower-left sealed note / brass tokens */}
      <div
        className={cn(
          "absolute opacity-88",
          isSeven
            ? "bottom-[19%] left-[25%] rotate-[10deg] sm:bottom-[16%] sm:left-[23%]"
            : "bottom-[17%] left-[22%] rotate-[8deg] sm:bottom-[16%] sm:left-[22%]",
        )}
      >
        {isSeven ? (
          <MiniBrassTokens className="h-[22px] w-[28px] sm:h-[26px] sm:w-[34px]" />
        ) : (
          <MiniSealedEnvelope className="h-[20px] w-[28px] sm:h-[24px] sm:w-[34px]" />
        )}
      </div>
    </div>
  );
}
