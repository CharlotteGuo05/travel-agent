"use client";

import { LiquiGlass } from "@liqui-design/glass";

// Decorative sibling behind the control so links and buttons retain native semantics.
export function GlassSurface({ radius }: { radius: number }) {
  return (
    <LiquiGlass
      aria-hidden="true"
      className="travel-glass pointer-events-none absolute inset-0"
      radius={radius}
      corner="round"
      material="auto"
      dispersion={0}
      edgeShade={0.06}
      hairline={0.09}
      specular={0.32}
      frost={0.65}
      saturation={1}
      elevated
    />
  );
}
