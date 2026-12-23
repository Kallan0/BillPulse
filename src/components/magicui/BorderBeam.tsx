import type { CSSProperties } from "react";

interface BorderBeamProps {
  size?: number;
  duration?: number;
  colorFrom?: string;
  colorTo?: string;
}

export function BorderBeam({
  size = 180,
  duration = 9,
  colorFrom = "#006c4a",
  colorTo = "#D97757",
}: BorderBeamProps) {
  const style = {
    "--size": `${size}px`,
    "--duration": `${duration}s`,
    "--color-from": colorFrom,
    "--color-to": colorTo,
  } as CSSProperties;

  return (
    <div
      style={style}
      className="pointer-events-none absolute inset-0 rounded-[inherit] [border:1.5px_solid_transparent] ![mask-clip:padding-box,border-box] ![mask-composite:intersect] [mask:linear-gradient(transparent,transparent),linear-gradient(white,white)]"
    >
      <div
        className="animate-border-beam absolute aspect-square w-[var(--size)] [offset-anchor:90%_50%] [offset-path:rect(0_auto_auto_0_round_var(--size))]"
        style={{
          background:
            "linear-gradient(to left, var(--color-from), var(--color-to), transparent)",
        }}
      />
    </div>
  );
}
