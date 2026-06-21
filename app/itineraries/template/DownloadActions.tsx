'use client';

import { useState } from 'react';
import { itineraryDownloadUrl } from '../../lib/formsEndpoint';

/**
 * "Download Itinerary" CTA with lightweight lead capture:
 *   1. Visitor enters their email.
 *   2. The email + journey are sent to Liberty India (best-effort) and the
 *      professionally formatted itinerary PDF (a static file shipped with the
 *      site) downloads immediately.
 *
 * The download is NEVER blocked on the network call — if the forms Worker is
 * unreachable or not yet configured, the PDF still downloads; only the lead
 * notification is skipped.
 */
type Step = 'email' | 'done';

export default function DownloadActions({ slug, title }: { slug: string; title: string; fileName?: string }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState(''); // honeypot — must stay empty
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const fontStyle = { fontFamily: 'var(--font-merriweather), Georgia, serif' };

  function close() {
    setOpen(false);
    setTimeout(() => {
      setStep('email');
      setEmail('');
      setCompany('');
      setError('');
      setBusy(false);
    }, 200);
  }

  function triggerDownload(url: string) {
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}-liberty-india.pdf`;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');

    const fallbackUrl = `/downloads/${slug}.pdf`;

    // Validate locally first (the input is type=email + required, but guard anyway).
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      setBusy(false);
      return;
    }

    // Capture the lead — best-effort. We never block the download on it.
    let downloadUrl = fallbackUrl;
    try {
      const res = await fetch(itineraryDownloadUrl(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), slug, title, company }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        if (data?.downloadUrl) downloadUrl = data.downloadUrl;
      }
    } catch {
      // Network/Worker unavailable — fall through to the static PDF path.
    }

    triggerDownload(downloadUrl);
    setStep('done');
    setBusy(false);
  }

  return (
    <div className="li-no-print mt-8 flex flex-wrap gap-3">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 px-6 py-2.5 border border-[#E9E4BF] bg-white hover:bg-[#FFFDEC] text-[#141313] text-sm tracking-wider transition-colors cursor-pointer"
        style={fontStyle}
      >
        DOWNLOAD ITINERARY
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Download itinerary"
          onClick={close}
        >
          <div className="relative w-full max-w-md bg-white rounded-lg shadow-2xl p-6 md:p-8" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              className="absolute top-3 right-3 text-[#8d8d8d] hover:text-[#141313] cursor-pointer"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>

            {step === 'email' && (
              <form onSubmit={submit}>
                <h3 className="text-xl md:text-2xl font-semibold text-[#141313] mb-2" style={{ fontFamily: 'var(--font-playfair), Georgia, serif' }}>
                  Download itinerary
                </h3>
                <p className="text-sm leading-relaxed text-[#424242] mb-5" style={fontStyle}>
                  Enter your email and we&apos;ll start your download of <strong>{title}</strong>.
                </p>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  aria-label="Email address"
                  className="w-full px-4 py-3 border border-[#E9E4BF] rounded-md outline-none focus:border-[#E07B39] text-[15px] text-[#424242]"
                  style={fontStyle}
                />
                {/* Honeypot — hidden from real users. */}
                <input
                  type="text"
                  name="company"
                  tabIndex={-1}
                  autoComplete="off"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  className="hidden"
                  aria-hidden="true"
                />
                {error && <p className="mt-2 text-sm text-red-600" style={fontStyle}>{error}</p>}
                <button
                  type="submit"
                  disabled={busy}
                  className="mt-5 w-full px-8 py-3 text-sm font-medium text-white rounded-full bg-[#E07B39] hover:brightness-110 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  style={fontStyle}
                >
                  {busy ? 'Preparing…' : 'Download itinerary'}
                </button>
              </form>
            )}

            {step === 'done' && (
              <div className="text-center py-4">
                <div className="mx-auto mb-4 w-12 h-12 rounded-full bg-[#FFFDEC] flex items-center justify-center text-[#E07B39]">
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <h3 className="text-xl md:text-2xl font-semibold text-[#141313] mb-2" style={{ fontFamily: 'var(--font-playfair), Georgia, serif' }}>
                  Your download has started
                </h3>
                <p className="text-[15px] leading-relaxed text-[#424242]" style={fontStyle}>
                  If it doesn&apos;t begin automatically, check your browser&apos;s downloads. Thank you for your interest in <strong>{title}</strong>.
                </p>
                <button
                  type="button"
                  onClick={close}
                  className="mt-6 inline-block px-8 py-2.5 text-sm font-medium text-white rounded-full bg-[#E07B39] hover:brightness-110 transition-all cursor-pointer"
                  style={fontStyle}
                >
                  Done
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
