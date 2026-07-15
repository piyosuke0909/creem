import { Sparkles } from "../icons";

interface BrandMarkProps {
  compact?: boolean;
}

export function BrandMark({ compact = false }: BrandMarkProps) {
  return (
    <div className={compact ? "brand brand--compact" : "brand"}>
      <span className="brand__mark" aria-hidden="true">
        <Sparkles size={compact ? 15 : 18} strokeWidth={2.4} />
      </span>
      <span className="brand__name">CREEM</span>
    </div>
  );
}
