import { PageHeader, EmptyState } from "@/components/palm";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Store, Sparkles, Bell, Download, LifeBuoy, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useInstallApp } from "@/hooks/useInstallApp";

function Stub({ icon: Icon, title, description }: { icon: any; title: string; description: string }) {
  return (
    <DashboardLayout>
      <PageHeader title={title} description={description} />
      <EmptyState icon={Icon} title="Coming soon" description="This module is part of the Palm Connect roadmap and will light up in an upcoming release." />
    </DashboardLayout>
  );
}

export const Marketplace = () => (
  <Stub icon={Store} title="Marketplace" description="Third-party integrations: PMS, payments, smart locks, messaging, and more." />
);
export const PalmAI = () => (
  <Stub icon={Sparkles} title="Palm AI" description="Your intelligent hospitality operations assistant." />
);
export const Notifications = () => (
  <Stub icon={Bell} title="Notifications" description="System alerts, plan updates, and router health notifications." />
);
export const Downloads = () => {
  const { canInstall, installed, install, isIos } = useInstallApp();
  return (
    <DashboardLayout>
      <PageHeader title="Get the Palm Connect app" description="Install Palm Connect on your computer or phone. It opens in its own window, like any other app." />
      <Card className="space-y-4 bg-card-grad p-6 shadow-card">
        {installed ? (
          <div className="flex items-center gap-2 font-medium"><CheckCircle2 className="h-5 w-5 text-green-600" /> Palm Connect is installed on this device.</div>
        ) : canInstall ? (
          <>
            <p className="text-sm text-muted-foreground">One click and it gets its own icon on your desktop or start menu. You always get the latest version automatically.</p>
            <Button variant="hero" onClick={install}><Download className="h-4 w-4" /> Install Palm Connect</Button>
          </>
        ) : isIos ? (
          <p className="text-sm text-muted-foreground">On iPhone or iPad: tap the Share button in Safari, then choose <b>Add to Home Screen</b>.</p>
        ) : (
          <p className="text-sm text-muted-foreground">Open this page in Chrome or Edge on your computer, then click the install icon at the right end of the address bar (or the browser menu, then <b>Install Palm Connect</b>). On Android, use the menu and choose <b>Install app</b>.</p>
        )}
      </Card>
    </DashboardLayout>
  );
};
export const HelpCenter = () => (
  <Stub icon={LifeBuoy} title="Help Center" description="Guides, setup walkthroughs, and contact support." />
);
