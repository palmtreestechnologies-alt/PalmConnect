import { Check } from "lucide-react";

const points = [
  "Any MikroTik router running RouterOS 6.49 or newer",
  "Works with the access points you already have, plugged into the router",
  "Single-router setups are the most common, and you can add more later",
  "Support for other router brands is on our roadmap",
];

export default function SupportedDevices() {
  return (
    <section id="supported-devices" className="py-16 px-4 sm:px-6 bg-muted/40 border-t border-border">
      <div className="max-w-3xl mx-auto text-center">
        <h2 className="font-display text-3xl font-bold">Built for MikroTik</h2>
        <p className="mt-3 text-muted-foreground">Palm Connect is made for the routers hospitality businesses already trust.</p>
        <ul className="mt-8 space-y-3 text-left max-w-xl mx-auto">
          {points.map((p) => (
            <li key={p} className="flex items-start gap-3 text-sm"><Check className="mt-0.5 h-4 w-4 shrink-0 text-secondary" /><span>{p}</span></li>
          ))}
        </ul>
      </div>
    </section>
  );
}
