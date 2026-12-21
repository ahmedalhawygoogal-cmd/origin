import type { MafiaAvatarShape } from "@/components/mafia/types";
import { cn } from "@/lib/utils";

interface PlayerAvatarProps {
  shape: MafiaAvatarShape;
  color: string;
  tint: string;
  size?: "sm" | "md" | "lg";
  dimmed?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<PlayerAvatarProps["size"]>, string> = {
  sm: "h-7 w-7 rounded-lg",
  md: "h-10 w-10 rounded-xl",
  lg: "h-11 w-11 rounded-2xl",
};

const ICON_SIZES: Record<NonNullable<PlayerAvatarProps["size"]>, string> = {
  sm: "h-4 w-4",
  md: "h-5 w-5",
  lg: "h-6 w-6",
};

function GeometricMark({ shape, color }: { shape: MafiaAvatarShape; color: string }) {
  switch (shape) {
    case "hex":
      return (
        <polygon
          points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5"
          fill="none"
          stroke={color}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      );
    case "arch":
      return (
        <>
          <path
            d="M5.5 19.5V11a6.5 6.5 0 0 1 13 0v8.5"
            fill="none"
            stroke={color}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <circle cx="12" cy="11.5" r="2.2" fill={color} />
        </>
      );
    case "diamond":
      return (
        <polygon
          points="12,3.5 20.5,12 12,20.5 3.5,12"
          fill="none"
          stroke={color}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      );
    case "crescent":
      return (
        <path
          d="M15.8 5.2A7.5 7.5 0 1 0 18.8 15.8a6.1 6.1 0 1 1-3-10.6Z"
          fill="none"
          stroke={color}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      );
    case "shield":
      return (
        <path
          d="M12 3.5 19 6.5v5.6c0 4.2-2.9 7.2-7 8.4-4.1-1.2-7-4.2-7-8.4V6.5l7-3Z"
          fill="none"
          stroke={color}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      );
    case "star":
      return (
        <path
          d="M12 3.2 14.3 9.7 20.8 12l-6.5 2.3L12 20.8l-2.3-6.5L3.2 12l6.5-2.3L12 3.2Z"
          fill="none"
          stroke={color}
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
      );
    case "circle":
      return (
        <>
          <circle
            cx="12"
            cy="12"
            r="7.5"
            fill="none"
            stroke={color}
            strokeWidth="1.8"
          />
          <circle cx="12" cy="12" r="2.6" fill={color} />
        </>
      );
    case "user":
      return (
        <>
          <circle
            cx="12"
            cy="8.8"
            r="3.4"
            fill="none"
            stroke={color}
            strokeWidth="1.8"
          />
          <path
            d="M5.5 19.5c.8-3.4 3.4-5.2 6.5-5.2s5.7 1.8 6.5 5.2"
            fill="none"
            stroke={color}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </>
      );
  }
}

export function PlayerAvatar({
  shape,
  color,
  tint,
  size = "md",
  dimmed = false,
  className,
}: PlayerAvatarProps) {
  return (
    <span
      aria-hidden="true"
      style={{ backgroundColor: tint, borderColor: `${color}38` }}
      className={cn(
        "grid shrink-0 place-items-center border",
        SIZE_CLASSES[size],
        dimmed && "opacity-55 grayscale",
        className,
      )}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className={ICON_SIZES[size]}
        aria-hidden="true"
      >
        <GeometricMark shape={shape} color={color} />
      </svg>
    </span>
  );
}
