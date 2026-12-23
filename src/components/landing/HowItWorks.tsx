import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { UserPlus, Router as RouterIcon, TicketCheck, ArrowRight } from "lucide-react";

const steps = [
  { icon: UserPlus, title: "Sign up and add your router", desc: "Create your account, name your location and choose a guest Wi-Fi name. Your 10-day free trial starts right away." },
  { icon: RouterIcon, title: "Paste one command", desc: "We give you a single command. Paste it into your MikroTik terminal. It builds the hotspot, the guest Wi-Fi and the login page for you." },
  { icon: TicketCheck, title: "Start selling and managing access", desc: "Create vouchers, print QR codes and watch live sessions. Each login locks to one device, so passwords stop being shared." },
];

export default function HowItWorks() {
  return (
    <section id="how-it-works" className="relative py-20 px-4 sm:px-6 bg-hero overflow-hidden">
      <div className="max-w-6xl mx-auto">
        <div className="text-center max-w-2xl mx-auto">
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-background">Up and running in minutes</h2>
          <p className="mt-3 text-background/70">No API keys, no port forwarding, no extra hardware.</p>
        </div>
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {steps.map((s, i) => (
            <Card key={s.title} className="relative border-secondary/20 bg-background/[0.04] p-6 backdrop-blur-sm">
              <span className="absolute right-5 top-4 font-display text-4xl font-bold text-background/10">{i + 1}</span>
              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-secondary/20 text-secondary"><s.icon className="h-5 w-5" /></div>
              <h3 className="mt-4 font-display text-lg font-semibold text-background">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-background/70">{s.desc}</p>
            </Card>
          ))}
        </div>
        <div className="mt-10 text-center">
          <Button asChild size="lg" variant="hero"><Link to="/register">Start free trial <ArrowRight className="ml-1 h-4 w-4" /></Link></Button>
        </div>
      </div>
    </section>
  );
}
