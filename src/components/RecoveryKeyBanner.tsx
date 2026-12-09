import React, { useState } from 'react';
import { Check, Copy, KeyRound, X } from 'lucide-react';
import { useSafeZone } from '../context/SafeZoneContext';

export function RecoveryKeyBanner() {
  const { newRecoveryKey, dismissNewRecoveryKey } = useSafeZone();
  const [copied, setCopied] = useState(false);

  if (!newRecoveryKey) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(newRecoveryKey);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard blocked; key stays visible
    }
  };

  return (
    <div
      role="status"
      className="mb-6 bg-amber-50 border border-amber-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
          <KeyRound className="w-4 h-4" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-display font-bold text-amber-950">
            Save Your Personal Recovery Key (Shown Once)
          </p>
          <p className="text-xs text-amber-900 leading-relaxed">
            Store this key safely offline. If you ever forget your password, this key lets you recover your existing account and all contacts without creating a new account.
          </p>
          <p className="font-mono text-xs sm:text-sm font-semibold text-navy-900 bg-white border border-amber-200 rounded-lg px-3 py-1.5 inline-block mt-1 select-all">
            {newRecoveryKey}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied' : 'Copy Key'}</span>
        </button>
        <button
          type="button"
          onClick={dismissNewRecoveryKey}
          aria-label="Dismiss recovery key notice"
          className="p-2 rounded-lg border border-amber-300 text-amber-900 hover:bg-amber-100 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
