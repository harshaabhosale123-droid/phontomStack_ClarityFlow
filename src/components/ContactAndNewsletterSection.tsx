import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, Mail, Send } from 'lucide-react';
import { ScrollReveal } from './ScrollAnimations';

export function ContactAndNewsletterSection() {
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSending, setContactSending] = useState(false);
  const [contactNotice, setContactNotice] = useState<string | null>(null);
  const [contactError, setContactError] = useState<string | null>(null);

  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterSending, setNewsletterSending] = useState(false);
  const [newsletterNotice, setNewsletterNotice] = useState<string | null>(null);
  const [newsletterError, setNewsletterError] = useState<string | null>(null);

  const [contactEnabled, setContactEnabled] = useState<boolean | null>(null);
  const [newsletterEnabled, setNewsletterEnabled] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/public/contact/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { contactEnabled?: boolean; newsletterEnabled?: boolean } | null) => {
        if (!active || !data) return;
        if (typeof data.contactEnabled === 'boolean') {
          setContactEnabled(data.contactEnabled);
        }
        if (typeof data.newsletterEnabled === 'boolean') {
          setNewsletterEnabled(data.newsletterEnabled);
        }
      })
      .catch(() => {
        // Keep submit handlers live; server returns 503 if unconfigured
      });
    return () => {
      active = false;
    };
  }, []);

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactSending(true);
    setContactError(null);
    setContactNotice(null);

    try {
      const res = await fetch('/api/public/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: contactName,
          email: contactEmail,
          message: contactMessage,
        }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Unable to submit message.');
      }
      setContactNotice(data.message || 'Thank you. Your inquiry has been delivered.');
      setContactName('');
      setContactEmail('');
      setContactMessage('');
    } catch (err) {
      setContactError(err instanceof Error ? err.message : 'Unable to send inquiry.');
    } finally {
      setContactSending(false);
    }
  };

  const handleNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewsletterSending(true);
    setNewsletterError(null);
    setNewsletterNotice(null);

    try {
      const res = await fetch('/api/public/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: newsletterEmail }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Unable to subscribe right now.');
      }
      setNewsletterNotice(data.message || 'Subscribed to ClarityFlow release notes.');
      setNewsletterEmail('');
    } catch (err) {
      setNewsletterError(err instanceof Error ? err.message : 'Subscription failed.');
    } finally {
      setNewsletterSending(false);
    }
  };

  return (
    <section id="contact" className="max-w-7xl mx-auto px-4 sm:px-8 py-14">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <ScrollReveal direction="left" className="lg:col-span-7">
          <form onSubmit={handleContactSubmit} className="cf-card rounded-2xl p-6 sm:p-7 space-y-4 h-full">
          <div className="space-y-1">
            <h2 className="text-xl font-bold text-white">Contact ClarityFlow</h2>
            <p className="text-sm text-[#AAB9CC]">
              Questions about agency workflows, scope governance, or upcoming team plans? Send a
              note below.
            </p>
          </div>

          {contactEnabled === false && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-2.5 text-xs text-amber-200 flex items-center gap-2 backdrop-blur-md">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-300" />
              <span>
                Public contact form delivery is currently unavailable because server email relay
                configuration is not enabled on this deployment.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="cf-contact-name" className="block text-xs text-[#AAB9CC] mb-1">
                Name
              </label>
              <input
                id="cf-contact-name"
                type="text"
                required
                maxLength={120}
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Jordan Blake"
                className="cf-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-white"
              />
            </div>
            <div>
              <label htmlFor="cf-contact-email" className="block text-xs text-[#AAB9CC] mb-1">
                Work Email
              </label>
              <input
                id="cf-contact-email"
                type="email"
                required
                maxLength={200}
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="jordan@studio.com"
                className="cf-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-white"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cf-contact-msg" className="block text-xs text-[#AAB9CC] mb-1">
              Message
            </label>
            <textarea
              id="cf-contact-msg"
              rows={4}
              required
              minLength={10}
              maxLength={2000}
              value={contactMessage}
              onChange={(e) => setContactMessage(e.target.value)}
              placeholder="Tell us about your project brief review or team needs..."
              className="cf-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-white"
            />
          </div>

          {contactError && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-2.5 text-xs text-rose-300 backdrop-blur-md">
              {contactError}
            </div>
          )}
          {contactNotice && (
            <div className="rounded-xl bg-[#42DDF2]/10 border border-[#42DDF2]/30 px-4 py-2.5 text-xs text-[#42DDF2] flex items-center gap-2 backdrop-blur-md">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{contactNotice}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={contactSending || contactEnabled === false}
            className="cf-cyan-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {contactSending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>{contactEnabled === false ? 'Contact Relay Unavailable' : 'Send Inquiry'}</span>
          </button>
        </form>
        </ScrollReveal>

        <ScrollReveal direction="right" delay={0.08} className="lg:col-span-5">
          <div className="cf-card rounded-2xl p-6 sm:p-7 flex flex-col justify-between space-y-6 h-full">
          <div className="space-y-3">
            <div className="w-10 h-10 rounded-xl bg-[#A18BFF]/15 border border-[#A18BFF]/35 flex items-center justify-center text-[#A18BFF] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
              <Mail className="w-5 h-5" />
            </div>
            <h3 className="text-xl font-bold text-white">Engineering &amp; Product Updates</h3>
            <p className="text-sm text-[#AAB9CC] leading-relaxed">
              Receive concise updates on brief verification improvements, Scope Guard workflows,
              and billing tier availability.
            </p>
          </div>

          {newsletterEnabled === false && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-3.5 py-2 text-xs text-amber-200 flex items-center gap-2 backdrop-blur-md">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-300" />
              <span>Newsletter subscriptions are unavailable on this deployment.</span>
            </div>
          )}

          <form onSubmit={handleNewsletterSubmit} className="space-y-3">
            <label htmlFor="cf-newsletter-email" className="block text-xs text-[#AAB9CC]">
              Email Address
            </label>
            <input
              id="cf-newsletter-email"
              type="email"
              required
              maxLength={200}
              value={newsletterEmail}
              onChange={(e) => setNewsletterEmail(e.target.value)}
              placeholder="you@domain.com"
              className="cf-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-white"
            />

            {newsletterError && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2 text-xs text-rose-300 backdrop-blur-md">
                {newsletterError}
              </div>
            )}
            {newsletterNotice && (
              <div className="rounded-xl bg-[#42DDF2]/10 border border-[#42DDF2]/30 px-3.5 py-2 text-xs text-[#42DDF2] backdrop-blur-md">
                {newsletterNotice}
              </div>
            )}

            <button
              type="submit"
              disabled={newsletterSending || newsletterEnabled === false}
              className="cf-glass-btn w-full py-2.5 px-4 rounded-xl text-sm font-semibold text-[#42DDF2] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {newsletterSending
                ? 'Subscribing...'
                : newsletterEnabled === false
                  ? 'Subscriptions Unavailable'
                  : 'Subscribe to Updates'}
            </button>
          </form>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
