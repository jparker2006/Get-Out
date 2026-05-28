import { Loader2 } from "lucide-react";

interface DesigningOverlayProps {
  hint?: string | null;
}

export function DesigningOverlay({ hint }: DesigningOverlayProps) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-panel/80 backdrop-blur-sm">
      <Loader2 className="animate-spin text-slate-600" size={28} aria-hidden />
      <div className="text-sm font-medium text-slate-700">Designing puzzle…</div>
      {hint ? <div className="text-xs text-slate-500">{hint}</div> : null}
    </div>
  );
}
