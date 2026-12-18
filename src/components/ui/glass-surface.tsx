"use client";
import { LiquiGlass } from "@liqui-design/glass";

// Use a single optical layer per floating control, behind its interactive content.
export function GlassSurface({ radius }: { radius: number }) {
  return (
    <LiquiGlass
      aria-hidden="true"
      className="travel-lens pointer-events-none absolute inset-0"
      radius={radius}
      corner="round"
      material="auto"
      dispersion={0}
      edgeShade={0.035}
      hairline={0.06}
      specular={0.45}
      frost={0.38}
      saturation={1}
    />
  );
}
