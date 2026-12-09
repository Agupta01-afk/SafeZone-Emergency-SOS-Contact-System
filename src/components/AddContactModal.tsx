import React, { useEffect, useState } from 'react';
import { AlertTriangle, Loader2, X } from 'lucide-react';
import type { ContactPriority, TrustedContact } from '../types/safezone';
import { validateContactInput } from '../utils/safezoneLogic';

interface AddContactModalProps {
  isOpen: boolean;
  editingContact: TrustedContact | null;
  existingContacts: TrustedContact[];
  onClose: () => void;
  onSave: (data: {
    name: string;
    phone: string;
    priority: ContactPriority;
  }) => Promise<void>;
}

const PRIORITIES: ContactPriority[] = ['High', 'Medium', 'Low'];

export function AddContactModal({
  isOpen,
  editingContact,
  existingContacts,
  onClose,
  onSave,
}: AddContactModalProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [priority, setPriority] = useState<ContactPriority>('High');
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [errors, setErrors] = useState<{
    name?: string;
    phone?: string;
    duplicate?: string;
  }>({});

  useEffect(() => {
    if (!isOpen) return;
    if (editingContact) {
      setName(editingContact.name);
      setPhone(editingContact.phone);
      setPriority(editingContact.priority);
    } else {
      setName('');
      setPhone('');
      setPriority('High');
    }
    setErrors({});
    setServerError(null);
    setSaving(false);
  }, [isOpen, editingContact]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose, saving]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);

    const validation = validateContactInput(
      { name, phone, priority },
      existingContacts,
      editingContact?.id
    );

    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        phone: phone.trim(),
        priority,
      });
      onClose();
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : 'Unable to save emergency contact.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="contact-modal-title"
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2
            id="contact-modal-title"
            className="text-lg font-display font-bold text-navy-900"
          >
            {editingContact ? 'Edit Emergency Contact' : 'Add New Emergency Contact'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close contact form"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4">
          {(errors.duplicate || serverError) && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{serverError || errors.duplicate}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="contact-full-name"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Full Name <span className="text-red-600">*</span>
            </label>
            <input
              id="contact-full-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name || errors.duplicate) {
                  setErrors((prev) => ({
                    ...prev,
                    name: undefined,
                    duplicate: undefined,
                  }));
                }
              }}
              placeholder="e.g., Sunita Verma"
              className={`w-full px-3.5 py-2.5 rounded-lg border text-sm text-navy-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-navy-700/20 ${
                errors.name
                  ? 'border-red-500 focus:border-red-600'
                  : 'border-slate-300 focus:border-navy-700'
              }`}
            />
            {errors.name && (
              <p className="mt-1 text-xs text-red-600" role="alert">
                {errors.name}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="contact-phone-number"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Phone Number <span className="text-red-600">*</span>
            </label>
            <input
              id="contact-phone-number"
              type="tel"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                if (errors.phone || errors.duplicate) {
                  setErrors((prev) => ({
                    ...prev,
                    phone: undefined,
                    duplicate: undefined,
                  }));
                }
              }}
              placeholder="e.g., +91 98765 43210"
              className={`w-full px-3.5 py-2.5 rounded-lg border text-sm font-mono text-navy-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-navy-700/20 ${
                errors.phone
                  ? 'border-red-500 focus:border-red-600'
                  : 'border-slate-300 focus:border-navy-700'
              }`}
            />
            {errors.phone && (
              <p className="mt-1 text-xs text-red-600" role="alert">
                {errors.phone}
              </p>
            )}
          </div>

          <div>
            <span className="block text-sm font-medium text-slate-700 mb-2">
              Priority Level
            </span>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Priority level">
              {PRIORITIES.map((level) => {
                const active = priority === level;
                return (
                  <button
                    key={level}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setPriority(level)}
                    className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? level === 'High'
                          ? 'bg-red-600 border-red-600 text-white'
                          : level === 'Medium'
                          ? 'bg-amber-600 border-amber-600 text-white'
                          : 'bg-navy-900 border-navy-900 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {level}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-sm font-medium transition-colors whitespace-nowrap disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-navy-900 hover:bg-navy-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{saving ? 'Saving...' : 'Save Contact'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
