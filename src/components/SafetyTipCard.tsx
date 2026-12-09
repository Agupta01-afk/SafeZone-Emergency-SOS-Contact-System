import React from 'react';
import type { LucideIcon } from 'lucide-react';

interface SafetyTipCardProps {
  title: string;
  description: string;
  category: string;
  icon: LucideIcon;
}

export function SafetyTipCard({
  title,
  description,
  category,
  icon: Icon,
}: SafetyTipCardProps) {
  return (
    <article className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="w-9 h-9 rounded-lg bg-navy-50 text-navy-800 border border-navy-100 flex items-center justify-center shrink-0">
          <Icon className="w-4 h-4" aria-hidden="true" />
        </div>
        <span className="text-xs font-medium text-slate-500">{category}</span>
      </div>

      <div>
        <h3 className="text-sm sm:text-base font-display font-semibold text-navy-900">
          {title}
        </h3>
        <p className="mt-1.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
          {description}
        </p>
      </div>
    </article>
  );
}
