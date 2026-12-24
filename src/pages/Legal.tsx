import { Link, useLocation } from "react-router-dom";
import { Logo } from "@/components/Logo";

const UPDATED = "24 December 2026";
const EMAIL = "palmtreestechnologies@gmail.com";
const PHONE = "0799206658";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="font-display text-lg font-semibold text-foreground">{title}</h2>
      <div className="space-y-2 text-sm leading-relaxed text-muted-foreground">{children}</div>
    </section>
  );
}

function Privacy() {
  return (
    <div className="space-y-7">
      <p className="text-sm text-muted-foreground">
        Palm Connect is run by Palm Trees Technologies, a company registered in Kenya ("we", "us"). This page explains what we collect, why, who can see it and what your rights are. We follow the Kenya Data Protection Act, 2019.
      </p>

      <Section title="Who is responsible for what">
        <p>Two groups of people use Palm Connect, and the rules differ.</p>
        <p><b>Our customers</b> are hotels, lodges, restaurants and other businesses that run guest Wi-Fi. For their own account (name, email, phone, billing) we are the data controller.</p>
        <p><b>Wi-Fi guests</b> are the customers' guests. For guest data, the business decides why it is collected and we process it for them as their service provider. If you are a guest and want your data seen or deleted, ask the business first. You can also write to us and we will pass the request on.</p>
      </Section>

      <Section title="What we collect">
        <p><b>From businesses:</b> your name, email, phone, business name and type, logo and colours, plan and billing status, and the settings you save.</p>
        <p><b>From guests, through the business:</b> a phone number, an optional room or unit, the login code or username, and the devices that connected (the device's hardware address).</p>
        <p><b>From the Wi-Fi network:</b> when a guest connected and disconnected, how long, and how much data they used. We do not record which websites a guest visits and we do not read their traffic.</p>
        <p><b>From routers:</b> online status, last seen time and basic health figures so we can tell you when a router goes offline.</p>
      </Section>

      <Section title="Why we use it">
        <p>To create guest logins, let guests connect, enforce plan limits and time, show usage reports to the business, send the SMS the business asks us to send, take payment for subscriptions and SMS bundles, keep the service secure and fix problems.</p>
        <p>We do not sell personal data and we do not use it for advertising.</p>
      </Section>

      <Section title="Guests never pay us">
        <p>Guests do not pay Palm Trees anything. Only businesses pay us, for subscriptions and SMS bundles.</p>
      </Section>

      <Section title="Who else handles data">
        <p>We use a small number of providers to run the service:</p>
        <p><b>Supabase</b> stores the database (hosted in Frankfurt, Germany). <b>Vercel</b> serves the website. <b>Paystack</b> takes card and mobile payments from businesses. Card details go to Paystack and never reach our servers. <b>Africa's Talking</b> delivers SMS messages.</p>
        <p>Because some of these are outside Kenya, your data may be processed in other countries. We only use providers that protect data to a comparable standard.</p>
      </Section>

      <Section title="Support staff access">
        <p>Our support team can open a customer's account to help fix a problem. When they do, they can see what the account owner sees, including guest phone numbers, logins and usage.</p>
        <p>Every support session is limited to 2 hours, requires a signed-in support account, and is recorded. The session start and end, who did it and every change made are saved in the customer's audit log, which the business owner can read. Support staff are not allowed to add other support staff or change plans.</p>
      </Section>

      <Section title="How long we keep it">
        <p>Account data is kept while the account is open. Guest logins and usage records are kept for as long as the business needs them for reports and are removed when the business deletes them or closes its account. After an account is closed we delete or anonymise its data within 90 days, except records we must keep for tax or legal reasons, such as payment records.</p>
      </Section>

      <Section title="Security">
        <p>Data is encrypted in transit. Access is controlled so each business can only see its own data, router secrets are stored encrypted, and sign-ins can use two-factor authentication. No system is perfectly secure. If a breach affects personal data we will tell the affected businesses and the Office of the Data Protection Commissioner as the law requires.</p>
      </Section>

      <Section title="Your rights">
        <p>You can ask to see the personal data we hold about you, correct it, delete it, object to how it is used or ask for a copy. Write to us at the address below. We reply within 30 days. If you are not happy, you can complain to the Office of the Data Protection Commissioner of Kenya.</p>
      </Section>

      <Section title="Cookies">
        <p>We use only what is needed to keep you signed in and remember your display choices. We do not use advertising cookies.</p>
      </Section>

      <Section title="Contact">
        <p>Palm Trees Technologies, Kenya. Email <a className="underline" href={`mailto:${EMAIL}`}>{EMAIL}</a> or call {PHONE}.</p>
      </Section>
    </div>
  );
}

function Terms() {
  return (
    <div className="space-y-7">
      <p className="text-sm text-muted-foreground">
        These terms are an agreement between you (the business that signs up) and Palm Trees Technologies, Kenya ("we", "us") for the use of Palm Connect. By creating an account you agree to them.
      </p>

      <Section title="The service">
        <p>Palm Connect lets a business run guest Wi-Fi on its own MikroTik routers: create and manage guest logins, set plans and limits, brand the login page, see usage and send SMS. You supply the router, the internet connection and the premises.</p>
      </Section>

      <Section title="Your account">
        <p>You must give accurate details and keep your sign-in safe. You are responsible for what happens under your account, including what your staff do. Tell us quickly if you think someone else has access.</p>
      </Section>

      <Section title="Free trial, plans and payment">
        <p>New accounts get a 10-day free trial. After that you need a paid plan (Starter, Business or Enterprise) to keep using the service. Prices are shown in the dashboard and are charged through Paystack. Plans renew until you cancel. If a payment fails we may limit the account until it is paid.</p>
        <p>SMS bundles are bought separately, are used up as messages are sent and do not expire while the account is active. Bundles and subscription payments are not refundable once used, except where the law requires it.</p>
        <p>Guests never pay us. Whatever you charge your own guests for Wi-Fi is between you and them.</p>
      </Section>

      <Section title="Your guests and their data">
        <p>You decide who gets Wi-Fi and what you collect from guests. You must have a lawful reason to collect it, tell your guests how you use it and respond to their requests. We process guest data only to run the service for you, as described in our <Link className="underline" to="/privacy">Privacy Policy</Link>.</p>
      </Section>

      <Section title="Acceptable use">
        <p>You may not use Palm Connect to break the law, to send spam or unwanted messages, to attack other networks, to resell the service without our written permission or to try to get around plan limits. You are responsible for what your guests do on your network. We may suspend an account that puts the service or others at risk.</p>
      </Section>

      <Section title="Support access to your account">
        <p>You agree that our support team may open your account, for up to 2 hours at a time, to help you. Their access is recorded in your audit log.</p>
      </Section>

      <Section title="Availability">
        <p>We work to keep Palm Connect running but cannot promise it will never be interrupted. Guests already connected keep their internet through your router even if our service is down. New guest logins and reports may not work until it is back. We may change or improve features and will give notice of changes that matter.</p>
      </Section>

      <Section title="Our responsibility">
        <p>To the extent the law allows, we are not liable for lost revenue, lost profit or indirect damage, and our total liability for any claim is limited to what you paid us in the 3 months before it. Nothing here limits liability that cannot be limited by law.</p>
      </Section>

      <Section title="Ending the agreement">
        <p>You can cancel any time from Billing. We can end or suspend an account for non-payment, breach of these terms or misuse. After closing, your data is handled as set out in the Privacy Policy. You can ask us for an export first.</p>
      </Section>

      <Section title="Changes and law">
        <p>We may update these terms and will tell you in the dashboard or by email before important changes apply. Kenyan law governs this agreement and the courts of Kenya have jurisdiction.</p>
      </Section>

      <Section title="Contact">
        <p>Email <a className="underline" href={`mailto:${EMAIL}`}>{EMAIL}</a> or call {PHONE}.</p>
      </Section>
    </div>
  );
}

export default function Legal() {
  const { pathname } = useLocation();
  const isPrivacy = pathname.startsWith("/privacy");
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="max-w-3xl mx-auto px-5 py-4 flex items-center justify-between">
          <Link to="/" aria-label="Palm Connect home"><Logo /></Link>
          <Link to="/login" className="text-sm text-muted-foreground hover:text-foreground">Sign in</Link>
        </div>
      </header>
      <main className="max-w-3xl mx-auto px-5 py-8 space-y-6">
        <nav className="flex gap-2 text-sm" aria-label="Legal pages">
          <Link to="/terms" className={`px-3 py-1.5 rounded-md border ${!isPrivacy ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground"}`}>Terms of Service</Link>
          <Link to="/privacy" className={`px-3 py-1.5 rounded-md border ${isPrivacy ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground"}`}>Privacy Policy</Link>
        </nav>
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold">{isPrivacy ? "Privacy Policy" : "Terms of Service"}</h1>
          <p className="text-xs text-muted-foreground mt-1">Last updated {UPDATED}</p>
        </div>
        {isPrivacy ? <Privacy /> : <Terms />}
      </main>
    </div>
  );
}
