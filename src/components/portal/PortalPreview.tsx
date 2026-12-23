import { useMemo } from "react";
import { buildLoginHtml, buildStatusHtml, type PortalBiz } from "@/lib/portalHtml";

type Props = {
  template: string;
  primaryColor: string;
  logoUrl?: string | null;
  businessName: string;
  welcomeMessage?: string | null;
  termsAndConditions?: string | null;
  redirectUrl?: string | null;
  language: string;
  supportPhone?: string | null;
  connected?: boolean;
  /** Rendered width in px; the page itself is laid out at phone size (360x640) and scaled. */
  width?: number;
};

export const PHONE_W = 360;
export const PHONE_H = 640;

/** The real guest page (same code the router serves), shown in a phone-sized frame. */
export function PortalPreview({ template, primaryColor, logoUrl, businessName, welcomeMessage, termsAndConditions, redirectUrl, language, supportPhone, connected = false, width = 280 }: Props) {
  const html = useMemo(() => {
    const biz: PortalBiz = {
      name: businessName || "Your business", logo: logoUrl ?? null, color: primaryColor, welcome: welcomeMessage ?? null,
      terms: termsAndConditions ?? null, redirect: redirectUrl ?? null, template, language, supportPhone: supportPhone ?? null,
    };
    return connected ? buildStatusHtml(biz, "preview") : buildLoginHtml(biz, "preview");
  }, [template, primaryColor, logoUrl, businessName, welcomeMessage, termsAndConditions, redirectUrl, language, supportPhone, connected]);

  const scale = width / PHONE_W;
  return (
    <div className="mx-auto rounded-[22px] border border-border bg-black/80 p-1.5 shadow-card" style={{ width: width + 12 }}>
      <div className="overflow-hidden rounded-2xl bg-white" style={{ width, height: PHONE_H * scale }}>
        <iframe
          title="Guest login page preview"
          srcDoc={html}
          sandbox="allow-scripts"
          tabIndex={-1}
          style={{ width: PHONE_W, height: PHONE_H, border: 0, transform: `scale(${scale})`, transformOrigin: "top left", pointerEvents: "none" }}
        />
      </div>
    </div>
  );
}
