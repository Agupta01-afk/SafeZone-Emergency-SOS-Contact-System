import React from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';

interface StatCardProps {
  label: string;
  value: string | number;
  helperText: string;
  status?: 'success' | 'warning' | 'neutral';
  statusText?: string;
}

export function StatCard({
  label,
  value,
  helperText,
  status = 'neutral',
  statusText,
}: StatCardProps) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-slate-500">{label}</p>
        {statusText && (
          <span
            className={`inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap ${
              status === 'success'
                ? 'text-emerald-700'
                : status === 'warning'
                ? 'text-amber-700'
                : 'text-slate-600'
            }`}
          >
            {status === 'success' && (
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {status === 'warning' && (
              <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{statusText}</span>
          </span>
        )}
      </div>

      <p className="mt-2 text-2xl sm:text-3xl font-display font-bold text-navy-900 tabular-nums">
        {value}
      </p>
      <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">{helperText}</p>
    </div>
  );
}
