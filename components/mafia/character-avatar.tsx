import { cn } from "@/lib/utils";

export interface CharacterVisualConfig {
  suit: string;
  suitDark: string;
  suitHighlight: string;
  band: string;
  tie: string;
  skin: string;
  skinShadow: string;
  hair: string;
  hat: string;
  hatDark: string;
  accentDot: string;
  glasses?: "round" | "rect" | "shades";
  facialHair?: "mustache" | "beard" | "goatee" | "pencil";
  hairStyle?: "wavy" | "bob" | "long" | "short";
  hatTilt?: number;
  earrings?: boolean;
  pocketSquare?: string;
}

const DEFAULT_CONFIG: CharacterVisualConfig = {
  suit: "#445063",
  suitDark: "#2E3847",
  suitHighlight: "#5A677D",
  band: "#C9A063",
  tie: "#171B26",
  skin: "#D9AE88",
  skinShadow: "#C2926A",
  hair: "#231B18",
  hat: "#20242E",
  hatDark: "#14171F",
  accentDot: "#C9A063",
  hairStyle: "short",
  pocketSquare: "#C9A063",
};

export const CHARACTER_VISUALS: Record<string, CharacterVisualConfig> = {
  // Human player (slate suit + gold trim) — distinct from all AI seats in Play 6 & Play 7
  you: {
    suit: "#445063",
    suitDark: "#2D3645",
    suitHighlight: "#59677E",
    band: "#C9A063",
    tie: "#151924",
    skin: "#DDA982",
    skinShadow: "#C38D66",
    hair: "#1F1917",
    hat: "#1B202C",
    hatDark: "#11151E",
    accentDot: "#C9A063",
    hairStyle: "short",
    pocketSquare: "#C9A063",
  },
  // Egyptian · Analytical (amber)
  youssef: {
    suit: "#8F5E1E",
    suitDark: "#694312",
    suitHighlight: "#A8722B",
    band: "#E3B86D",
    tie: "#261B12",
    skin: "#CFA078",
    skinShadow: "#B6855E",
    hair: "#1E1714",
    hat: "#251E19",
    hatDark: "#17120F",
    accentDot: "#E0A44D",
    glasses: "round",
    facialHair: "goatee",
    hairStyle: "short",
    pocketSquare: "#E8D7B7",
  },
  // Gulf · Calm (teal)
  noura: {
    suit: "#1B646F",
    suitDark: "#124851",
    suitHighlight: "#267B88",
    band: "#D4C6AA",
    tie: "#14262B",
    skin: "#E2BA95",
    skinShadow: "#C99D77",
    hair: "#1E1615",
    hat: "#1C2428",
    hatDark: "#12171A",
    accentDot: "#38A8B8",
    hairStyle: "wavy",
    earrings: true,
    pocketSquare: "#D4C6AA",
  },
  // Jordanian · Direct (crimson)
  tariq: {
    suit: "#7E292D",
    suitDark: "#5A1B1E",
    suitHighlight: "#99363B",
    band: "#D7B48A",
    tie: "#1A1112",
    skin: "#CFA27B",
    skinShadow: "#B58761",
    hair: "#1B1615",
    hat: "#22191A",
    hatDark: "#150F10",
    accentDot: "#E05D64",
    facialHair: "mustache",
    hairStyle: "short",
    hatTilt: -3,
    pocketSquare: "#E5D5BC",
  },
  // Lebanese · Sarcastic (plum)
  maya: {
    suit: "#60376D",
    suitDark: "#452650",
    suitHighlight: "#794889",
    band: "#DCA7BB",
    tie: "#1E1424",
    skin: "#E6C1A0",
    skinShadow: "#CE9E7B",
    hair: "#2A1817",
    hat: "#221A26",
    hatDark: "#151018",
    accentDot: "#B878CC",
    glasses: "shades",
    hairStyle: "bob",
    hatTilt: 4,
    earrings: true,
    pocketSquare: "#DCA7BB",
  },
  // Iraqi · Defensive (emerald)
  omar: {
    suit: "#225A43",
    suitDark: "#163D2E",
    suitHighlight: "#2F7256",
    band: "#C9A063",
    tie: "#111F19",
    skin: "#C9966E",
    skinShadow: "#AD7B55",
    hair: "#171412",
    hat: "#1B211E",
    hatDark: "#111513",
    accentDot: "#44B883",
    facialHair: "beard",
    hairStyle: "short",
    pocketSquare: "#C9A063",
  },
  // Palestinian · Cautious (cobalt)
  salma: {
    suit: "#284A80",
    suitDark: "#1B335B",
    suitHighlight: "#375F9E",
    band: "#C8A878",
    tie: "#141D2E",
    skin: "#E4BC99",
    skinShadow: "#CA9E7A",
    hair: "#221816",
    hat: "#191E2A",
    hatDark: "#10141C",
    accentDot: "#5B91E6",
    glasses: "rect",
    hairStyle: "long",
    pocketSquare: "#DCE4F2",
  },
  // Moroccan · Elusive (slate — used in Watch 7 when human is absent)
  karim: {
    suit: "#445063",
    suitDark: "#2E3847",
    suitHighlight: "#5A677E",
    band: "#C98552",
    tie: "#191D26",
    skin: "#C48F68",
    skinShadow: "#A97550",
    hair: "#191513",
    hat: "#1E2129",
    hatDark: "#13151B",
    accentDot: "#C98552",
    facialHair: "pencil",
    hairStyle: "short",
    hatTilt: 5,
    pocketSquare: "#C98552",
  },
};

export function getCharacterAccentDot(characterId: string): string {
  return (CHARACTER_VISUALS[characterId] ?? DEFAULT_CONFIG).accentDot;
}

interface CharacterAvatarProps {
  characterId: string;
  name?: string;
  showChair?: boolean;
  dimmed?: boolean;
  speaking?: boolean;
  selectedTone?: "gold" | "crimson" | null;
  className?: string;
}

export function CharacterAvatar({
  characterId,
  name,
  showChair = true,
  dimmed = false,
  speaking = false,
  selectedTone = null,
  className,
}: CharacterAvatarProps) {
  const c = CHARACTER_VISUALS[characterId] ?? DEFAULT_CONFIG;
  const chairStroke =
    selectedTone === "crimson"
      ? "#F43F5E"
      : selectedTone === "gold"
        ? "#C9A063"
        : speaking
          ? "#E0A94E"
          : "#5A3924";

  return (
    <span
      className={cn(
        "relative inline-block shrink-0 select-none transition-opacity duration-200 motion-reduce:transition-none",
        dimmed && "opacity-45 grayscale",
        className,
      )}
      aria-hidden={name ? undefined : true}
    >
      <svg
        viewBox="0 0 80 86"
        className="block h-full w-full overflow-visible"
        role={name ? "img" : undefined}
        aria-label={name}
      >
        {/* Dark wooden chair back behind character */}
        {showChair ? (
          <g>
            <rect
              x="12"
              y="18"
              width="56"
              height="64"
              rx="18"
              fill="#352014"
              stroke={chairStroke}
              strokeWidth={speaking || selectedTone ? "2.4" : "1.8"}
            />
            <rect
              x="18"
              y="24"
              width="44"
              height="52"
              rx="13"
              fill="#26160D"
              stroke="#4B2F1D"
              strokeWidth="1"
            />
            {/* Top subtle wood rim highlight */}
            <path
              d="M24 21.5h32"
              stroke="#7A4E32"
              strokeWidth="1.2"
              strokeLinecap="round"
              opacity="0.55"
            />
          </g>
        ) : null}

        {/* Back hair silhouettes for long/wavy/bob characters */}
        {c.hairStyle === "wavy" ? (
          <path
            d="M21 38c-2.5 8-3 18 1 25h36c4-7 3.5-17 1-25z"
            fill={c.hair}
          />
        ) : null}
        {c.hairStyle === "long" ? (
          <path
            d="M23 36c-2 9-2 20-0.5 27h35c1.5-7 1.5-18-0.5-27z"
            fill={c.hair}
          />
        ) : null}
        {c.hairStyle === "bob" ? (
          <path
            d="M22 36c-1.5 7-1 14 2.5 18h31c3.5-4 4-11 2.5-18z"
            fill={c.hair}
          />
        ) : null}

        {/* Suit shoulders & coat */}
        <path
          d="M11 86c0-15.5 9.5-25 29-25s29 9.5 29 25z"
          fill={c.suit}
        />
        {/* Subtle shoulder highlight */}
        <path
          d="M14 82c1.5-11.5 9.5-18.5 26-18.5 16.5 0 24.5 7 26 18.5"
          fill="none"
          stroke={c.suitHighlight}
          strokeWidth="1.4"
          opacity="0.45"
        />

        {/* White shirt V-front */}
        <polygon points="31,61 49,61 40,83" fill="#F0EBE1" />
        {/* Dark knotted tie */}
        <polygon points="38,63 42,63 40.9,66.5 39.1,66.5" fill={c.tie} />
        <polygon points="39.1,66.5 40.9,66.5 42.5,80.5 40,84 37.5,80.5" fill={c.tie} />

        {/* Suit lapels */}
        <path d="M31 61l-7 8 12.5 15 3.5-1-9-22z" fill={c.suitDark} />
        <path d="M49 61l7 8-12.5 15-3.5-1 9-22z" fill={c.suitDark} />

        {/* Pocket square */}
        {c.pocketSquare ? (
          <polygon points="51.5,73 57.5,73 56.5,70.2 53,71.2" fill={c.pocketSquare} />
        ) : null}

        {/* Neck */}
        <rect x="35" y="53" width="10" height="10" rx="4" fill={c.skinShadow} />

        {/* Ears */}
        <circle cx="23.5" cy="40" r="3.4" fill={c.skinShadow} />
        <circle cx="56.5" cy="40" r="3.4" fill={c.skinShadow} />
        {c.earrings ? (
          <>
            <circle cx="23.3" cy="44.2" r="1.4" fill="#E6D5B8" />
            <circle cx="56.7" cy="44.2" r="1.4" fill="#E6D5B8" />
          </>
        ) : null}

        {/* Head */}
        <rect x="24" y="25" width="32" height="31" rx="14.5" fill={c.skin} />
        {/* Subtle under-brim shadow */}
        <path
          d="M25.5 33.5h29c0-2-2-3.5-4.5-3.5H30c-2.5 0-4.5 1.5-4.5 3.5z"
          fill={c.skinShadow}
          opacity="0.5"
        />

        {/* Hair peek at temples */}
        {c.hairStyle === "short" ? (
          <>
            <rect x="24.2" y="32" width="3" height="6" rx="1.5" fill={c.hair} />
            <rect x="52.8" y="32" width="3" height="6" rx="1.5" fill={c.hair} />
          </>
        ) : null}

        {/* Eyebrows */}
        <path
          d="M30 35.8c2-1.1 4.2-1.1 6 0"
          stroke={c.hair}
          strokeWidth="1.6"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M44 35.8c1.8-1.1 4-1.1 6 0"
          stroke={c.hair}
          strokeWidth="1.6"
          strokeLinecap="round"
          fill="none"
        />

        {/* Eyes */}
        {c.glasses === "shades" ? (
          <g>
            <rect x="28.5" y="37.2" width="9.8" height="6.4" rx="2.5" fill="#14161F" />
            <rect x="41.7" y="37.2" width="9.8" height="6.4" rx="2.5" fill="#14161F" />
            <path d="M38.3 39.4h3.4" stroke="#C9A063" strokeWidth="1.4" />
            <path d="M30.5 38.8l3.5 3" stroke="#FFFFFF" strokeWidth="0.9" opacity="0.28" />
            <path d="M43.7 38.8l3.5 3" stroke="#FFFFFF" strokeWidth="0.9" opacity="0.28" />
          </g>
        ) : (
          <g>
            <circle cx="33.5" cy="40.2" r="1.9" fill="#18151A" />
            <circle cx="46.5" cy="40.2" r="1.9" fill="#18151A" />
            <circle cx="34.1" cy="39.6" r="0.6" fill="#FFFFFF" opacity="0.7" />
            <circle cx="47.1" cy="39.6" r="0.6" fill="#FFFFFF" opacity="0.7" />
          </g>
        )}

        {/* Glasses frames */}
        {c.glasses === "round" ? (
          <g fill="none" stroke="#D9B878" strokeWidth="1.35">
            <circle cx="33.5" cy="40.2" r="4.6" />
            <circle cx="46.5" cy="40.2" r="4.6" />
            <path d="M38.1 40.2h3.8" />
          </g>
        ) : null}
        {c.glasses === "rect" ? (
          <g fill="none" stroke="#CBD5E1" strokeWidth="1.25">
            <rect x="28.6" y="37" width="9.4" height="6.2" rx="1.6" />
            <rect x="42" y="37" width="9.4" height="6.2" rx="1.6" />
            <path d="M38 39.6h4" />
          </g>
        ) : null}

        {/* Subtle nose line */}
        <path
          d="M40 41.2v3.6c0 .8.6 1.2 1.3 1.2"
          stroke={c.skinShadow}
          strokeWidth="1.3"
          strokeLinecap="round"
          fill="none"
        />

        {/* Facial hair variations */}
        {c.facialHair === "beard" ? (
          <path
            d="M25.2 44.5c0 8.5 6 12.6 14.8 12.6s14.8-4.1 14.8-12.6h-3.4c-.5 4.2-4.6 5.6-11.4 5.6s-10.9-1.4-11.4-5.6h-3.4z"
            fill={c.hair}
          />
        ) : null}
        {c.facialHair === "mustache" ? (
          <path
            d="M32.5 48.2c2.2-1.8 5.2-1.8 7.5-.4 2.3-1.4 5.3-1.4 7.5.4-1.5 2.4-4.7 2.2-7.5.9-2.8 1.3-6 1.5-7.5-.9z"
            fill={c.hair}
          />
        ) : null}
        {c.facialHair === "pencil" ? (
          <path
            d="M33.8 48.6c2.1-1 4.2-1 6.2 0 2-1 4.1-1 6.2 0"
            stroke={c.hair}
            strokeWidth="1.7"
            strokeLinecap="round"
            fill="none"
          />
        ) : null}
        {c.facialHair === "goatee" ? (
          <>
            <path
              d="M34.8 48c1.8-1 3.6-1 5.2 0 1.6-1 3.4-1 5.2 0"
              stroke={c.hair}
              strokeWidth="1.5"
              strokeLinecap="round"
              fill="none"
            />
            <path d="M36 51.8h8c-.4 3.2-1.8 4.8-4 4.8s-3.6-1.6-4-4.8z" fill={c.hair} />
          </>
        ) : null}

        {/* Calm mouth */}
        {!c.facialHair ? (
          <path
            d="M36.5 49.4c2.1 1.1 4.9 1.1 7 0"
            stroke="#8C5947"
            strokeWidth="1.4"
            strokeLinecap="round"
            fill="none"
          />
        ) : null}

        {/* Classic Mafia Fedora hat with band */}
        <g transform={`rotate(${c.hatTilt ?? 0} 40 24)`}>
          {/* Crown */}
          <path
            d="M23.5 28.5l2.2-13.8c.5-3.2 3.2-5 6.4-4.4l7.9 1.3 7.9-1.3c3.2-.6 5.9 1.2 6.4 4.4l2.2 13.8z"
            fill={c.hat}
          />
          {/* Subtle crown crease shadow */}
          <path
            d="M33.5 11.4c3.8 1.5 9.2 1.5 13 0"
            stroke={c.hatDark}
            strokeWidth="2.4"
            strokeLinecap="round"
            fill="none"
          />
          {/* Hat band */}
          <rect x="23.5" y="24.2" width="33" height="4.4" rx="1" fill={c.band} />
          {/* Brim */}
          <ellipse cx="40" cy="29.4" rx="23.5" ry="4.4" fill={c.hatDark} />
          <path
            d="M17.5 29c4.8 2.4 13.1 3.6 22.5 3.6S57.7 31.4 62.5 29"
            stroke="#464E60"
            strokeWidth="1"
            strokeLinecap="round"
            fill="none"
            opacity="0.45"
          />
        </g>
      </svg>
    </span>
  );
}
