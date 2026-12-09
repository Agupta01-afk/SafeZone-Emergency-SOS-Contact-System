import React from 'react';
import { ShieldAlert } from 'lucide-react';

interface SOSButtonProps {
  onTrigger: () => void;
}

export function SOSButton({ onTrigger }: SOSButtonProps) {
  return (
    <div className="flex flex-col items-center text-center">
      <div className="p-3 rounded-full bg-red-50 border border-red-100">
        <button
          type="button"
          onClick={onTrigger}
          aria-label="Emergency SOS: Prepare an emergency message for your emergency contacts"
          className="group relative w-44 h-44 sm:w-48 sm:h-48 rounded-full bg-gradient-to-b from-red-600 to-red-700 hover:from-red-500 hover:to-red-700 active:scale-[0.98] text-white shadow-lg shadow-red-600/25 flex flex-col items-center justify-center gap-1.5 px-5 transition-all duration-150 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-red-300 cursor-pointer"
        >
          <span
            className="absolute inset-2 rounded-full border border-white/25 pointer-events-none"
            aria-hidden="true"
          />
          <ShieldAlert className="w-9 h-9 text-white transition-transform duration-150 group-hover:scale-105" />
          <span className="font-display font-extrabold text-base sm:text-lg tracking-wide whitespace-nowrap">
            EMERGENCY SOS
          </span>
          <span className="text-[11px] font-medium text-red-100 leading-tight">
            Prepare Alert Draft
          </span>
        </button>
      </div>

      <p className="mt-4 text-sm text-slate-600 max-w-xs leading-relaxed">
        Prepare an emergency message for your emergency contacts.
      </p>
      <p className="mt-1.5 text-xs text-slate-500 max-w-sm">
        Opens a confirmation step before drafting your message. Does not automatically contact emergency services.
      </p>
    </div>
  );
}
