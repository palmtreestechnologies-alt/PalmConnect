import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { PORTAL_TEMPLATES } from "@/lib/portalHtml";
import { PortalPreview } from "./PortalPreview";

type Brand = { primaryColor: string; logoUrl?: string | null; businessName: string; language: string; supportPhone?: string | null };

/** Each option is drawn with the real page code, using this business's own logo, name and colour. */
export function TemplateGallery({ value, onChange, brand }: { value: string; onChange: (v: string) => void; brand: Brand }) {
  return (
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-3" role="radiogroup" aria-label="Login page layout">
      {PORTAL_TEMPLATES.map((t) => {
        const active = value === t.id || (!PORTAL_TEMPLATES.some((x) => x.id === value) && t.id === "monochrome");
        return (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(t.id)}
            className={cn(
              "text-left rounded-lg border-2 p-2.5 transition-all relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary",
              active ? "border-secondary bg-secondary/5 shadow-card" : "border-border hover:border-secondary/40 hover:bg-muted/30"
            )}
          >
            {active && (
              <div className="absolute top-2 right-2 z-10 h-5 w-5 rounded-full bg-secondary text-secondary-foreground flex items-center justify-center">
                <Check className="h-3 w-3" />
              </div>
            )}
            <PortalPreview template={t.id} width={112} {...brand} />
            <div className="font-semibold text-sm mt-2.5">{t.name}</div>
            <div className="text-[11px] text-muted-foreground leading-snug">{t.desc}</div>
          </button>
        );
      })}
    </div>
  );
}
