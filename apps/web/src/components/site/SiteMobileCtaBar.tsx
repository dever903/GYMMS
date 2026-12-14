import React from 'react';
import { MessageCircle, Phone, Sparkles } from 'lucide-react';

export function SiteMobileCtaBar({
  phone,
  whatsapp,
  basePath,
}: {
  phone?: string;
  whatsapp?: string;
  basePath: string;
}) {
  const digits = (whatsapp || phone || '').replace(/\D/g, '');
  const waHref = digits ? `https://wa.me/${digits.length === 10 ? `91${digits}` : digits}` : '';

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-40 flex items-center justify-around gap-2 border-t px-3 py-2.5 backdrop-blur-md md:hidden"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--site-bg) 92%, transparent)',
        borderColor: 'color-mix(in srgb, var(--site-text) 14%, transparent)',
      }}
    >
      {phone && (
        <a
          href={`tel:${phone}`}
          className="inline-flex flex-1 items-center justify-center gap-1.5 py-2 text-xs font-semibold border"
          style={{
            borderRadius: 'var(--site-radius)',
            borderColor: 'color-mix(in srgb, var(--site-text) 20%, transparent)',
            color: 'var(--site-text)',
          }}
        >
          <Phone className="h-3.5 w-3.5" />
          <span>Call</span>
        </a>
      )}
      {waHref && (
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex flex-1 items-center justify-center gap-1.5 py-2 text-xs font-semibold border"
          style={{
            borderRadius: 'var(--site-radius)',
            borderColor: 'color-mix(in srgb, var(--site-accent) 45%, transparent)',
            color: 'var(--site-accent)',
          }}
        >
          <MessageCircle className="h-3.5 w-3.5" />
          <span>WhatsApp</span>
        </a>
      )}
      <a
        href={`${basePath}/contact#enquiry`}
        className="inline-flex flex-1 items-center justify-center gap-1.5 py-2 text-xs font-semibold"
        style={{
          borderRadius: 'var(--site-radius)',
          backgroundColor: 'var(--site-primary)',
          color: '#0A1020',
        }}
      >
        <Sparkles className="h-3.5 w-3.5" />
        <span>Enquire</span>
      </a>
    </div>
  );
}
