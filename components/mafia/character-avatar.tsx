import { cn } from "@/lib/utils";

export interface CharacterVisualConfig {
  /** Flat coat fill colour for this seat. */
  coat: string;
  coatDark: string;
  band: string;
  tie: string;
  skin: string;
  hair: string;
  hat: string;
  hatDark: string;
  accentDot: string;
  persona: "male" | "female" | "neutral";
  hairStyle: "short" | "wavy" | "bob" | "long";
  glasses?: "round" | "rect" | "shades";
  facialHair?: "mustache" | "beard" | "goatee" | "pencil";
  brows?: "calm" | "raised" | "stern" | "soft";
  mouth?: "smile" | "smirk" | "line";
  hatTilt?: number;
  earrings?: boolean;
  pocketSquare?: string;
}

const INK = "#141414";

const DEFAULT_CONFIG: CharacterVisualConfig = {
  coat: "#4B5B73",
  coatDark: "#35435A",
  band: "#C9A063",
  tie: "#171717",
  skin: "#DDA982",
  hair: "#1F1917",
  hat: "#222936",
  hatDark: "#151A23",
  accentDot: "#C9A063",
  persona: "neutral",
  hairStyle: "short",
  brows: "calm",
  mouth: "smile",
  pocketSquare: "#C9A063",
};

export const CHARACTER_VISUALS: Record<string, CharacterVisualConfig> = {
  // Human player — slate coat + gold trim.
  you: {
    coat: "#4B5B73",
    coatDark: "#35435A",
    band: "#C9A063",
    tie: "#171717",
    skin: "#DDA982",
    hair: "#1F1917",
    hat: "#222936",
    hatDark: "#151A23",
    accentDot: "#C9A063",
    persona: "neutral",
    hairStyle: "short",
    brows: "calm",
    mouth: "smile",
    pocketSquare: "#C9A063",
  },
  // Egyptian · Analytical — amber coat, round glasses, goatee.
  youssef: {
    coat: "#D19A2E",
    coatDark: "#9E6F1B",
    band: "#F7E3B5",
    tie: "#2A1D10",
    skin: "#D9A57C",
    hair: "#1B1410",
    hat: "#7A5218",
    hatDark: "#4B3110",
    accentDot: "#D19A2E",
    persona: "male",
    hairStyle: "short",
    glasses: "round",
    facialHair: "goatee",
    brows: "raised",
    mouth: "line",
    pocketSquare: "#F7E3B5",
  },
  // Gulf · Calm — teal coat, long wavy hair, earrings.
  noura: {
    coat: "#1F8A96",
    coatDark: "#14636D",
    band: "#F3C97B",
    tie: "#123037",
    skin: "#E6BC96",
    hair: "#2A1B15",
    hat: "#124C54",
    hatDark: "#0B3036",
    accentDot: "#2BB3C2",
    persona: "female",
    hairStyle: "wavy",
    brows: "soft",
    mouth: "smile",
    earrings: true,
    pocketSquare: "#F3E6D0",
  },
  // Jordanian · Direct — crimson coat, thick moustache, tilted hat.
  tariq: {
    coat: "#C0392B",
    coatDark: "#8A2620",
    band: "#F3E3C3",
    tie: "#1B1211",
    skin: "#D5A077",
    hair: "#17110F",
    hat: "#7C241D",
    hatDark: "#4D1511",
    accentDot: "#E05D52",
    persona: "male",
    hairStyle: "short",
    facialHair: "mustache",
    brows: "stern",
    mouth: "line",
    hatTilt: -5,
    pocketSquare: "#F3E3C3",
  },
  // Lebanese · Sarcastic — plum coat, bob hair, sunglasses, smirk.
  maya: {
    coat: "#8E44AD",
    coatDark: "#68317F",
    band: "#F4A6C0",
    tie: "#1F1424",
    skin: "#EFC8A6",
    hair: "#2B171B",
    hat: "#592C6C",
    hatDark: "#3A1B47",
    accentDot: "#C36BDB",
    persona: "female",
    hairStyle: "bob",
    glasses: "shades",
    brows: "soft",
    mouth: "smirk",
    hatTilt: 6,
    earrings: true,
    pocketSquare: "#F4A6C0",
  },
  // Iraqi · Defensive — emerald coat, full beard, heavy brows.
  omar: {
    coat: "#2E8B57",
    coatDark: "#1F6440",
    band: "#E6C27A",
    tie: "#12211A",
    skin: "#C9966E",
    hair: "#14110F",
    hat: "#1F5C3B",
    hatDark: "#123B25",
    accentDot: "#44B883",
    persona: "male",
    hairStyle: "short",
    facialHair: "beard",
    brows: "stern",
    mouth: "line",
    pocketSquare: "#E6C27A",
  },
  // Palestinian · Cautious — cobalt coat, long hair, rectangular glasses.
  salma: {
    coat: "#2F6BB0",
    coatDark: "#214F87",
    band: "#E8D9B8",
    tie: "#142033",
    skin: "#E8BF9C",
    hair: "#221715",
    hat: "#214B82",
    hatDark: "#14305A",
    accentDot: "#5B91E6",
    persona: "female",
    hairStyle: "long",
    glasses: "rect",
    brows: "soft",
    mouth: "smile",
    earrings: true,
    pocketSquare: "#DCE4F2",
  },
  // Moroccan · Elusive — burnt sienna coat, pencil moustache, tilted hat.
  karim: {
    coat: "#A65B2E",
    coatDark: "#7C4120",
    band: "#F0C36A",
    tie: "#1B1510",
    skin: "#C48F68",
    hair: "#191513",
    hat: "#6E3D1D",
    hatDark: "#44240F",
    accentDot: "#D08B4C",
    persona: "male",
    hairStyle: "short",
    facialHair: "pencil",
    brows: "raised",
    mouth: "smirk",
    hatTilt: 4,
    pocketSquare: "#F0C36A",
  },
};

export function getCharacterVisual(characterId: string): CharacterVisualConfig {
  return CHARACTER_VISUALS[characterId] ?? DEFAULT_CONFIG;
}

export function getCharacterAccentDot(characterId: string): string {
  return getCharacterVisual(characterId).accentDot;
}

export function getCharacterCoat(characterId: string): string {
  return getCharacterVisual(characterId).coat;
}

interface CharacterAvatarProps {
  characterId: string;
  name?: string;
  showChair?: boolean;
  dimmed?: boolean;
  className?: string;
}

export function CharacterAvatar({
  characterId,
  name,
  showChair = true,
  dimmed = false,
  className,
}: CharacterAvatarProps) {
  const c = getCharacterVisual(characterId);
  const hatTilt = c.hatTilt ?? 0;

  const browPaths: Record<NonNullable<CharacterVisualConfig["brows"]>, [string, string]> = {
    calm: ["M35.5 42 Q41 39.5 46 42", "M54 42 Q59 39.5 64.5 42"],
    raised: ["M35.5 40.5 Q41 37 46 41", "M54 43.5 Q59 41.5 64.5 43.5"],
    stern: ["M35.5 41 L46 44.5", "M64.5 41 L54 44.5"],
    soft: ["M36 42 Q41 38.5 46 41.5", "M54 41.5 Q59 38.5 64 42"],
  };
  const [leftBrow, rightBrow] = browPaths[c.brows ?? "calm"];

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
        viewBox="0 0 100 108"
        className="block h-full w-full overflow-visible"
        role={name ? "img" : undefined}
        aria-label={name}
      >
        {/* Rounded dark wooden chair back with inner rim highlight */}
        {showChair ? (
          <g>
            {/* Outer rounded mahogany backrest */}
            <path
              d="M17 30 C17 15.5 28 9 50 9 C72 9 83 15.5 83 30 L83 102 C83 106 80 108 76 108 L24 108 C20 108 17 106 17 102 Z"
              fill="#4E301F"
              stroke={INK}
              strokeWidth="3.2"
              strokeLinejoin="round"
            />
            {/* Right-side cel shadow on chair frame */}
            <path
              d="M72 13 C79 16.5 81.5 23 81.5 31 L81.5 102 C81.5 105.2 79 106.6 76 106.6 L66 106.6 L66 13 Z"
              fill="#3A2215"
              opacity="0.55"
            />
            {/* Recessed inner backrest panel */}
            <path
              d="M24 33 C24 21.5 33 17 50 17 C67 17 76 21.5 76 33 L76 98 L24 98 Z"
              fill="#633F29"
              stroke={INK}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {/* Inner curved wood shadow band */}
            <path
              d="M25.5 34 C25.5 23.5 33.5 18.8 50 18.8 C66.5 18.8 74.5 23.5 74.5 34"
              fill="none"
              stroke="#3B2214"
              strokeWidth="2.8"
              opacity="0.5"
            />
            {/* Warm upper rim highlight along chair arch */}
            <path
              d="M27 17.5 C34 12.8 42 11.4 50 11.4 C58 11.4 66 12.8 73 17.5"
              fill="none"
              stroke="#9D6C47"
              strokeWidth="2.2"
              strokeLinecap="round"
              opacity="0.72"
            />
            <path
              d="M32 23.5 Q50 19.5 68 23.5"
              fill="none"
              stroke="#8A5C3C"
              strokeWidth="1.6"
              strokeLinecap="round"
              opacity="0.65"
            />
          </g>
        ) : null}

        {/* Seated coat / shoulders */}
        <path
          d="M13 108 C13 94.5 20.5 84.5 35 79.5 L65 79.5 C79.5 84.5 87 94.5 87 108 Z"
          fill={c.coat}
          stroke={INK}
          strokeWidth="3.2"
          strokeLinejoin="round"
        />

        {/* Cel-shaded shoulder volume: warm lit upper-left rim + cool shadowed right side */}
        <path
          d="M15.5 106 C15.8 94.8 22.8 86 35.4 81.6 L39.2 82 C28 86.2 21.8 94 21 106 Z"
          fill="#FFFFFF"
          opacity="0.16"
        />
        <path
          d="M64.8 81.2 C77.6 86 84.8 95 85.2 106 L74 106 C74.5 96.5 71 88.5 61 81.6 Z"
          fill={c.coatDark}
          opacity="0.58"
        />
        <path
          d="M21 88 C24.5 84.6 29.5 82.2 35.5 80.8"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="1.6"
          strokeLinecap="round"
          opacity="0.22"
        />

        {/* Sleeve creases */}
        <path
          d="M23 86 C20.5 92 20.5 97.5 22 101"
          fill="none"
          stroke={INK}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M77 86 C79.5 92 79.5 97.5 78 101"
          fill="none"
          stroke={INK}
          strokeWidth="2.4"
          strokeLinecap="round"
        />

        {/* Suit lapels with cel-shaded under-shadow */}
        <path
          d="M38 80 L31 91 L44 107 L47.5 103.5 L40.5 91 Z"
          fill={c.coatDark}
          stroke={INK}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M38 81.5 L33.2 90.8 L36.6 95.5"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="1.2"
          strokeLinecap="round"
          opacity="0.18"
        />
        <path
          d="M62 80 L69 91 L56 107 L52.5 103.5 L59.5 91 Z"
          fill={c.coatDark}
          stroke={INK}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M62 81.5 L66.8 90.8 L63.4 95.5"
          fill="none"
          stroke="#000000"
          strokeWidth="1.6"
          strokeLinecap="round"
          opacity="0.2"
        />

        {/* Pocket square */}
        {c.pocketSquare ? (
          <path
            d="M64 96.5 L73.5 96.5 L71.5 92.5 L66.5 93.5 Z"
            fill={c.pocketSquare}
            stroke={INK}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        ) : null}

        {/* White shirt V + shaded collar + dark tie */}
        <polygon
          points="39,79.5 61,79.5 50,103"
          fill="#EDE7DC"
          stroke={INK}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        {/* Subtle cel-shadow on right side of shirt front */}
        <polygon points="50,82 59.5,80.5 50,101.5" fill="#D5CCB9" opacity="0.6" />
        <path
          d="M39 79.5 L50 86.5 L42 94 Z"
          fill="#FFFFFF"
          stroke={INK}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M61 79.5 L50 86.5 L58 94 Z"
          fill="#F4F0E8"
          stroke={INK}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <polygon
          points="46.5,86 53.5,86 52,91 48,91"
          fill={c.tie}
          stroke={INK}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <polygon
          points="48,91 52,91 54.5,102 50,106.5 45.5,102"
          fill={c.tie}
          stroke={INK}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M49.2 92 L50 104.2"
          stroke="#FFFFFF"
          strokeWidth="1"
          strokeLinecap="round"
          opacity="0.22"
        />

        {/* Back hair for long / wavy / bob styles */}
        {c.hairStyle === "wavy" ? (
          <>
            <path
              d="M28 36 C19 48 19 66 25 81 C29 85 35 83 37 77 L34 46 Z"
              fill={c.hair}
              stroke={INK}
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            <path
              d="M72 36 C81 48 81 66 75 81 C71 85 65 83 63 77 L66 46 Z"
              fill={c.hair}
              stroke={INK}
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            <path
              d="M26 44 C22 52 22 61 24.5 68"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="1.5"
              strokeLinecap="round"
              opacity="0.16"
            />
          </>
        ) : null}
        {c.hairStyle === "long" ? (
          <>
            <path
              d="M28 38 C24 54 24 70 27 82 L37 80 L35 46 Z"
              fill={c.hair}
              stroke={INK}
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            <path
              d="M72 38 C76 54 76 70 73 82 L63 80 L65 46 Z"
              fill={c.hair}
              stroke={INK}
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            <path
              d="M29 45 C27 56 27 66 28.5 73"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="1.4"
              strokeLinecap="round"
              opacity="0.16"
            />
          </>
        ) : null}
        {c.hairStyle === "bob" ? (
          <>
            <path
              d="M25 38 C22 49 23 61 28 67 C32 71 37.5 70 38.5 64 L36 42 Z"
              fill={c.hair}
              stroke={INK}
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            <path
              d="M75 38 C78 49 77 61 72 67 C68 71 62.5 70 61.5 64 L64 42 Z"
              fill={c.hair}
              stroke={INK}
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            <path
              d="M27 44 C25 51 25.5 57 28 62"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="1.4"
              strokeLinecap="round"
              opacity="0.16"
            />
          </>
        ) : null}

        {/* Neck with soft cast shadow under chin */}
        <rect
          x="42"
          y="64"
          width="16"
          height="13"
          rx="4"
          fill={c.skin}
          stroke={INK}
          strokeWidth="3"
        />
        <path
          d="M42.5 66 Q50 74.2 57.5 66 L57.5 71 Q50 76.5 42.5 71 Z"
          fill="#26130B"
          opacity="0.28"
        />

        {/* Ears + earrings */}
        <circle cx="27" cy="49" r="5.5" fill={c.skin} stroke={INK} strokeWidth="3" />
        <circle cx="73" cy="49" r="5.5" fill={c.skin} stroke={INK} strokeWidth="3" />
        <path d="M25.5 47.5 Q24.8 49 25.8 50.8" fill="none" stroke="#FFFFFF" strokeWidth="1" opacity="0.24" strokeLinecap="round" />
        {c.earrings ? (
          <>
            <circle cx="26" cy="57" r="2.4" fill="#F5C451" stroke={INK} strokeWidth="1.6" />
            <circle cx="74" cy="57" r="2.4" fill="#F5C451" stroke={INK} strokeWidth="1.6" />
          </>
        ) : null}

        {/* Head */}
        <rect
          x="27.5"
          y="24"
          width="45"
          height="47"
          rx="21.5"
          fill={c.skin}
          stroke={INK}
          strokeWidth="3.2"
        />

        {/* 2.5D Cel-shading on face: cool right-cheek/jaw shadow + subtle upper-left highlight */}
        <path
          d="M54 27 C65 28 70.8 36 70.8 48 C70.8 60 63.5 68.5 51 69.2 C58.5 66.5 64 59 64 47.5 C64 38 60.5 31 54 27 Z"
          fill="#3E2012"
          opacity="0.16"
        />
        {/* Soft cast shadow directly beneath the fedora brim */}
        <path
          d="M29 36 C38 40.5 62 40.5 71 36 L70.2 31.5 L29.8 31.5 Z"
          fill="#26130B"
          opacity="0.26"
        />
        {/* Subtle lit cheek crescent */}
        <path
          d="M32 51 Q33.2 58 37.5 62.5"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="1.8"
          strokeLinecap="round"
          opacity="0.2"
        />

        {/* Hair fringe / temple hair */}
        {c.hairStyle === "short" ? (
          <>
            <rect
              x="27.5"
              y="37"
              width="4.5"
              height="9"
              rx="2"
              fill={c.hair}
              stroke={INK}
              strokeWidth="1.8"
            />
            <rect
              x="68"
              y="37"
              width="4.5"
              height="9"
              rx="2"
              fill={c.hair}
              stroke={INK}
              strokeWidth="1.8"
            />
          </>
        ) : (
          <path
            d="M29 39 C30 31 40 28 50 29 C60 28 70 31 71 39 C66.5 35.5 61.5 35.5 57.5 37.5 C52.5 34.5 45.5 34.5 40.5 37.5 C36.5 35.5 32.5 35.5 29 39 Z"
            fill={c.hair}
            stroke={INK}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
        )}

        {/* Eyebrows */}
        <path
          d={leftBrow}
          fill="none"
          stroke={INK}
          strokeWidth={c.persona === "female" ? 2.2 : 2.8}
          strokeLinecap="round"
        />
        <path
          d={rightBrow}
          fill="none"
          stroke={INK}
          strokeWidth={c.persona === "female" ? 2.2 : 2.8}
          strokeLinecap="round"
        />

        {/* Eyes */}
        {c.glasses === "shades" ? (
          <g>
            <rect
              x="32"
              y="43.5"
              width="15.5"
              height="10.5"
              rx="3.2"
              fill={INK}
              stroke={INK}
              strokeWidth="2"
            />
            <rect
              x="52.5"
              y="43.5"
              width="15.5"
              height="10.5"
              rx="3.2"
              fill={INK}
              stroke={INK}
              strokeWidth="2"
            />
            <path d="M47.5 47.5 H52.5" stroke={INK} strokeWidth="2.8" />
            <path d="M35.5 46.5 L39.5 49.5" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" opacity="0.45" />
            <path d="M56 46.5 L60 49.5" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" opacity="0.45" />
          </g>
        ) : (
          <g>
            <circle cx="41" cy="49.5" r="2.8" fill={INK} />
            <circle cx="59" cy="49.5" r="2.8" fill={INK} />
            <circle cx="42" cy="48.5" r="0.9" fill="#FFFFFF" />
            <circle cx="60" cy="48.5" r="0.9" fill="#FFFFFF" />
            {c.persona === "female" ? (
              <>
                <path d="M38 47.5 L35.8 46" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
                <path d="M62 47.5 L64.2 46" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
              </>
            ) : null}
          </g>
        )}

        {/* Frames */}
        {c.glasses === "round" ? (
          <g fill="none" stroke={INK} strokeWidth="2.3">
            <circle cx="41" cy="49.5" r="6.4" />
            <circle cx="59" cy="49.5" r="6.4" />
            <path d="M47.4 49.5 H52.6" />
            <path d="M34.6 49 L29.5 47.5" />
            <path d="M65.4 49 L70.5 47.5" />
          </g>
        ) : null}
        {c.glasses === "rect" ? (
          <g>
            <rect
              x="33"
              y="44.5"
              width="14.5"
              height="9.5"
              rx="2.6"
              fill="#FFFFFF"
              fillOpacity="0.18"
              stroke={INK}
              strokeWidth="2.2"
            />
            <rect
              x="52.5"
              y="44.5"
              width="14.5"
              height="9.5"
              rx="2.6"
              fill="#FFFFFF"
              fillOpacity="0.18"
              stroke={INK}
              strokeWidth="2.2"
            />
            <path d="M47.5 49 H52.5" stroke={INK} strokeWidth="2.2" />
            <path d="M33 48.5 L29.5 47.5" stroke={INK} strokeWidth="2.2" />
            <path d="M67 48.5 L70.5 47.5" stroke={INK} strokeWidth="2.2" />
          </g>
        ) : null}

        {/* Simple nose */}
        <path
          d="M50 51 C51 53.5 51.5 55.5 49.5 56.2"
          fill="none"
          stroke={INK}
          strokeWidth="1.9"
          strokeLinecap="round"
        />

        {/* Facial hair behind mouth */}
        {c.facialHair === "beard" ? (
          <g fill={c.hair} stroke={INK} strokeWidth="2" strokeLinejoin="round">
            <path d="M29.5 52 C29 62 33.5 70 41 73.5 L42.5 66 L35 60 Z" />
            <path d="M70.5 52 C71 62 66.5 70 59 73.5 L57.5 66 L65 60 Z" />
            <path d="M42.5 69.5 C45 67.5 55 67.5 57.5 69.5 C56.5 73.5 53.5 75.5 50 75.5 C46.5 75.5 43.5 73.5 42.5 69.5 Z" />
            <path d="M42 58.5 C45 56 48 56.5 50 58 C52 56.5 55 56 58 58.5 C55 61 52 60.5 50 60.5 C48 60.5 45 61 42 58.5 Z" />
          </g>
        ) : null}

        {/* Mouth */}
        {c.persona === "female" ? (
          <path
            d={
              c.mouth === "smirk"
                ? "M45 62.5 Q51 64 56 60.5 Q51 67 45 62.5 Z"
                : "M45.5 62 Q50 60 54.5 62 Q50 66.5 45.5 62 Z"
            }
            fill="#C0564E"
            stroke={INK}
            strokeWidth="2"
            strokeLinejoin="round"
          />
        ) : (
          <path
            d={
              c.mouth === "smirk"
                ? "M45 62.5 Q51 65.5 56 60.5"
                : c.mouth === "line"
                  ? "M46 62.5 H54"
                  : "M45 61.5 Q50 65 55 61.5"
            }
            fill="none"
            stroke={INK}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        )}

        {/* Facial hair above/around mouth */}
        {c.facialHair === "mustache" ? (
          <path
            d="M42 59 C45 56.5 48 57 50 58.5 C52 57 55 56.5 58 59 C55.5 61.5 52.5 61.5 50 60.5 C47.5 61.5 44.5 61.5 42 59 Z"
            fill={c.hair}
            stroke={INK}
            strokeWidth="2"
            strokeLinejoin="round"
          />
        ) : null}
        {c.facialHair === "pencil" ? (
          <path
            d="M43.5 60 H56.5"
            fill="none"
            stroke={c.hair}
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        ) : null}
        {c.facialHair === "goatee" ? (
          <>
            <path
              d="M44.5 60 Q50 62.5 55.5 60"
              fill="none"
              stroke={c.hair}
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <path
              d="M45 66.5 C47 65 53 65 55 66.5 C54.5 70.5 52.5 72.5 50 72.5 C47.5 72.5 45.5 70.5 45 66.5 Z"
              fill={c.hair}
              stroke={INK}
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          </>
        ) : null}

        {/* Classic fedora with 2.5D cel-shading: crown highlight crescent & brim highlight */}
        <g transform={`rotate(${hatTilt} 50 30)`}>
          {/* Brim underside & base */}
          <ellipse
            cx="50"
            cy="32.5"
            rx="31.5"
            ry="7.2"
            fill={c.hatDark}
            stroke={INK}
            strokeWidth="3.2"
          />
          {/* Subtle upper brim highlight crescent */}
          <path
            d="M23.5 31.2 Q50 25.4 76.5 31.2"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.7"
            strokeLinecap="round"
            opacity="0.22"
          />
          {/* Crown body */}
          <path
            d="M31 31 L33.5 15 C34.5 9.5 39 7.5 44 9 L50 10.8 L56 9 C61 7.5 65.5 9.5 66.5 15 L69 31 Z"
            fill={c.hat}
            stroke={INK}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          {/* Right-side crown cel-shadow */}
          <path
            d="M54.5 10.5 L57 10.2 C61.2 9.4 64.5 11.4 65.2 15.8 L67 28.5 L57 28.5 Z"
            fill={INK}
            opacity="0.26"
          />
          {/* Crisp crown highlight crescent on left side */}
          <path
            d="M35.2 24.5 L36.6 15.8 C37.2 12.6 39.2 11.2 42.2 11.6"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.1"
            strokeLinecap="round"
            opacity="0.3"
          />
          {/* Coloured hat band + glint */}
          <path
            d="M32.2 25.5 C40 28 60 28 67.8 25.5 L68.6 30.5 C60 33 40 33 31.4 30.5 Z"
            fill={c.band}
            stroke={INK}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M34.5 27.6 Q43 29.4 49 29.4"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.4"
            strokeLinecap="round"
            opacity="0.35"
          />
          <path
            d="M42 11 Q50 13.5 58 11"
            fill="none"
            stroke={INK}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </g>

        {/* Forearms / cuffs & small hands resting neatly on the wooden table rim */}
        <g>
          {/* Contact shadow beneath both hands resting on the rim */}
          <ellipse cx="29" cy="107.2" rx="11" ry="2.6" fill="#0B0705" opacity="0.45" />
          <ellipse cx="71" cy="107.2" rx="11" ry="2.6" fill="#0B0705" opacity="0.45" />

          {/* Left cuff + hand */}
          <ellipse
            cx="21.5"
            cy="101.2"
            rx="8.4"
            ry="6.6"
            fill={c.coat}
            stroke={INK}
            strokeWidth="2.8"
          />
          <path
            d="M16.5 99 Q20.5 95.8 25.5 98"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.3"
            strokeLinecap="round"
            opacity="0.22"
          />
          <ellipse
            cx="29.5"
            cy="103.5"
            rx="7.2"
            ry="5.1"
            fill={c.skin}
            stroke={INK}
            strokeWidth="2.6"
          />
          <path
            d="M25.5 101 Q29.5 99.6 33.2 101.3"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.2"
            strokeLinecap="round"
            opacity="0.32"
          />
          <path
            d="M28.5 102.2 Q30.4 103.6 30.8 106.2 M32 102.4 Q33.4 103.8 33.5 105.8"
            fill="none"
            stroke={INK}
            strokeWidth="1.5"
            strokeLinecap="round"
          />

          {/* Right cuff + hand */}
          <ellipse
            cx="78.5"
            cy="101.2"
            rx="8.4"
            ry="6.6"
            fill={c.coat}
            stroke={INK}
            strokeWidth="2.8"
          />
          <path
            d="M74.5 98 Q79.5 95.8 83.5 99"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.3"
            strokeLinecap="round"
            opacity="0.2"
          />
          <ellipse
            cx="70.5"
            cy="103.5"
            rx="7.2"
            ry="5.1"
            fill={c.skin}
            stroke={INK}
            strokeWidth="2.6"
          />
          <path
            d="M66.8 101.3 Q70.5 99.6 74.5 101"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.2"
            strokeLinecap="round"
            opacity="0.28"
          />
          <path
            d="M71.5 102.2 Q69.6 103.6 69.2 106.2 M68 102.4 Q66.6 103.8 66.5 105.8"
            fill="none"
            stroke={INK}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </g>
      </svg>
    </span>
  );
}
