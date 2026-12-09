import React from 'react';
import {
  Phone,
  Pencil,
  Trash2,
  AlertCircle,
  Shield,
  UserCheck,
} from 'lucide-react';
import type { ContactPriority, TrustedContact } from '../types/safezone';
import { formatTelHref, getInitials } from '../utils/safezoneLogic';

interface ContactCardProps {
  contact: TrustedContact;
  compact?: boolean;
  onEdit?: (contact: TrustedContact) => void;
  onDelete?: (contact: TrustedContact) => void;
}

const PRIORITY_STYLES: Record<
  ContactPriority,
  { badge: string; icon: React.ComponentType<{ className?: string }> }
> = {
  High: {
    badge: 'bg-red-50 text-red-700 border-red-200',
    icon: AlertCircle,
  },
  Medium: {
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    icon: Shield,
  },
  Low: {
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    icon: UserCheck,
  },
};

export function ContactCard({
  contact,
  compact = false,
  onEdit,
  onDelete,
}: ContactCardProps) {
  const priorityStyle = PRIORITY_STYLES[contact.priority];
  const PriorityIcon = priorityStyle.icon;

  return (
    <article
      className={
        compact
          ? 'py-3.5 first:pt-2 last:pb-2 transition-colors'
          : 'bg-white border border-slate-200 rounded-xl p-5 transition-colors hover:border-slate-300'
      }
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-full bg-navy-50 text-navy-800 border border-navy-100 font-display font-semibold text-sm flex items-center justify-center shrink-0">
            {getInitials(contact.name)}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h3 className="text-sm sm:text-base font-display font-semibold text-navy-900 truncate">
                {contact.name}
              </h3>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium whitespace-nowrap ${priorityStyle.badge}`}
              >
                <PriorityIcon className="w-3 h-3" aria-hidden="true" />
                <span>{contact.priority} Priority</span>
              </span>
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm text-slate-600">
              <span className="font-mono tabular-nums whitespace-nowrap">{contact.phone}</span>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          <a
            href={formatTelHref(contact.phone)}
            aria-label={`Call ${contact.name} at ${contact.phone}`}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-medium transition-colors whitespace-nowrap min-h-[38px]"
          >
            <Phone className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Call</span>
          </a>

          {onEdit && (
            <button
              type="button"
              onClick={() => onEdit(contact)}
              aria-label={`Edit ${contact.name}`}
              className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:text-navy-900 hover:bg-slate-50 transition-colors min-w-[38px] min-h-[38px] flex items-center justify-center"
            >
              <Pencil className="w-4 h-4" />
            </button>
          )}

          {onDelete && (
            <button
              type="button"
              onClick={() => onDelete(contact)}
              aria-label={`Delete ${contact.name}`}
              className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:text-red-700 hover:border-red-200 hover:bg-red-50 transition-colors min-w-[38px] min-h-[38px] flex items-center justify-center"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
