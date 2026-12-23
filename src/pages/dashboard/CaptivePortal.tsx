import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TemplateGallery } from "@/components/portal/TemplateGallery";
import { PortalPreview } from "@/components/portal/PortalPreview";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { Link } from "react-router-dom";
import { Save, Loader2, Palette, Undo2, Smartphone, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

type Biz = {
  name: string;
  logo_url: string | null;
  primary_color: string;
  welcome_message: string | null;
  terms_and_conditions: string | null;
  redirect_url_after_purchase: string | null;
  captive_portal_template: string;
  captive_portal_language: string;
  support_phone: string | null;
};

const DEFAULTS: Biz = {
  name: "My Business",
  logo_url: null,
  primary_color: "#061650",
  welcome_message: "",
  terms_and_conditions: "",
  redirect_url_after_purchase: "",
  captive_portal_template: "monochrome",
  captive_portal_language: "en",
  support_phone: "",
};

const EDITABLE: (keyof Biz)[] = ["welcome_message", "terms_and_conditions", "redirect_url_after_purchase", "captive_portal_template", "captive_portal_language"];
const HEADLINE_MAX = 60;
const TERMS_MAX = 2000;

function validRedirect(v: string | null) {
  const t = (v ?? "").trim();
  if (!t) return true;
  try { const u = new URL(t); return u.protocol === "https:" || u.protocol === "http:"; } catch { return false; }
}

export default function CaptivePortalPanel() {
  const { businessId } = useAuth();
  const [biz, setBiz] = useState<Biz>(DEFAULTS);
  const [saved, setSaved] = useState<Biz>(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [step, setStep] = useState<"login" | "connected">("login");

  useEffect(() => {
    if (!businessId) return;
    supabase
      .from("businesses")
      .select("name, logo_url, primary_color, welcome_message, terms_and_conditions, redirect_url_after_purchase, captive_portal_template, captive_portal_language, support_phone")
      .eq("id", businessId)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          const b = { ...DEFAULTS, ...data, primary_color: data.primary_color || DEFAULTS.primary_color } as Biz;
          setBiz(b);
          setSaved(b);
        }
        setLoading(false);
      });
  }, [businessId]);

  const dirty = EDITABLE.some((k) => (biz[k] ?? "") !== (saved[k] ?? ""));
  const redirectOk = validRedirect(biz.redirect_url_after_purchase);

  async function save() {
    if (!businessId || !redirectOk) return;
    setSaving(true);
    const payload = {
      welcome_message: (biz.welcome_message ?? "").trim() || null,
      terms_and_conditions: (biz.terms_and_conditions ?? "").trim() || null,
      redirect_url_after_purchase: (biz.redirect_url_after_purchase ?? "").trim() || null,
      captive_portal_template: biz.captive_portal_template,
      captive_portal_language: biz.captive_portal_language,
    };
    const { error } = await supabase.from("businesses").update(payload).eq("id", businessId);
    setSaving(false);
    if (error) return toast.error(error.message);
    const next = { ...biz, ...payload };
    setBiz(next);
    setSaved(next);
    toast.success("Guest login page saved");
  }

  function discard() {
    setBiz(saved);
  }

  if (loading) {
    return <div className="flex items-center justify-center py-24"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  }

  const headline = biz.welcome_message ?? "";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold">Guest login page</h2>
          <p className="text-sm text-muted-foreground">What guests see after they connect to your Wi-Fi.</p>
        </div>
        <div className="flex items-center gap-2">
          {dirty && <span className="text-xs text-muted-foreground mr-1">Unsaved changes</span>}
          <Button variant="outline" onClick={discard} disabled={!dirty || saving}>
            <Undo2 className="h-4 w-4" /> Discard
          </Button>
          <Button variant="hero" onClick={save} disabled={!dirty || saving || !redirectOk}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save
          </Button>
        </div>
      </div>

      <div className="grid lg:grid-cols-[1fr_320px] gap-6">
        <div className="space-y-6">
          <Card className="p-5 bg-card-grad space-y-4">
            <div className="flex items-center gap-2">
              <Palette className="h-4 w-4 text-secondary" />
              <h3 className="font-semibold">Layout</h3>
            </div>
            <TemplateGallery
              value={biz.captive_portal_template}
              onChange={(v) => setBiz({ ...biz, captive_portal_template: v })}
              brand={{ primaryColor: biz.primary_color, logoUrl: biz.logo_url, businessName: biz.name, language: biz.captive_portal_language, supportPhone: biz.support_phone }}
            />
            <p className="text-xs text-muted-foreground">
              Logo and colour come from <Link to="/dashboard/settings?tab=branding" className="font-medium underline underline-offset-2">Branding</Link>. The help line comes from your support phone in <Link to="/dashboard/settings?tab=general" className="font-medium underline underline-offset-2">General</Link>.
            </p>
          </Card>

          <Card className="p-5 bg-card-grad space-y-4">
            <h3 className="font-semibold">Wording</h3>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="portal-headline">Welcome headline</Label>
                <Input
                  id="portal-headline"
                  value={headline}
                  maxLength={HEADLINE_MAX}
                  onChange={(e) => setBiz({ ...biz, welcome_message: e.target.value })}
                  placeholder={`Welcome, ${biz.name}`}
                />
                <p className="text-xs text-muted-foreground">Leave blank for the standard greeting. {headline.length}/{HEADLINE_MAX}</p>
              </div>
              <div className="space-y-1.5">
                <Label>Language</Label>
                <Select
                  value={biz.captive_portal_language}
                  onValueChange={(v) => setBiz({ ...biz, captive_portal_language: v })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="en">English</SelectItem>
                    <SelectItem value="sw">Swahili</SelectItem>
                    <SelectItem value="fr">Français</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">Labels and buttons on the page.</p>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="portal-terms">Terms and conditions</Label>
              <Textarea
                id="portal-terms"
                rows={5}
                maxLength={TERMS_MAX}
                value={biz.terms_and_conditions ?? ""}
                onChange={(e) => setBiz({ ...biz, terms_and_conditions: e.target.value })}
                placeholder="By connecting to this Wi-Fi you agree to…"
              />
              <p className="text-xs text-muted-foreground">Guests accept these when they connect. {(biz.terms_and_conditions ?? "").length}/{TERMS_MAX}</p>
            </div>
          </Card>

          <Card className="p-5 bg-card-grad space-y-3">
            <h3 className="font-semibold">After login</h3>
            <div className="space-y-1.5 max-w-xl">
              <Label htmlFor="portal-redirect">Send guests to this page</Label>
              <Input
                id="portal-redirect"
                value={biz.redirect_url_after_purchase ?? ""}
                onChange={(e) => setBiz({ ...biz, redirect_url_after_purchase: e.target.value })}
                placeholder="https://yourbusiness.com/welcome"
                aria-invalid={!redirectOk}
                className={cn(!redirectOk && "border-destructive")}
              />
              {redirectOk
                ? <p className="text-xs text-muted-foreground">Optional. Leave blank to let guests go wherever they were heading.</p>
                : <p className="text-xs text-destructive">Enter a full web address starting with https://</p>}
            </div>
          </Card>
        </div>

        <Card className="p-5 bg-card-grad lg:sticky lg:top-6 h-fit space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-muted-foreground">
              <Smartphone className="h-3.5 w-3.5" /> Live preview
            </div>
            <div className="inline-flex rounded-md border border-border p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setStep("login")}
                className={cn("px-2 py-1 rounded", step === "login" ? "bg-muted font-medium" : "text-muted-foreground")}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => setStep("connected")}
                className={cn("px-2 py-1 rounded inline-flex items-center gap-1", step === "connected" ? "bg-muted font-medium" : "text-muted-foreground")}
              >
                <CheckCircle2 className="h-3 w-3" /> Connected
              </button>
            </div>
          </div>
          <PortalPreview
            template={biz.captive_portal_template}
            primaryColor={biz.primary_color}
            logoUrl={biz.logo_url}
            businessName={biz.name}
            welcomeMessage={biz.welcome_message}
            termsAndConditions={biz.terms_and_conditions}
            redirectUrl={redirectOk ? biz.redirect_url_after_purchase : null}
            language={biz.captive_portal_language}
            supportPhone={biz.support_phone}
            width={280}
            connected={step === "connected"}
          />
        </Card>
      </div>
    </div>
  );
}
