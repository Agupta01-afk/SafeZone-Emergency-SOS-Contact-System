import React, { useMemo, useState } from 'react';
import { AlertCircle, Loader2, Plus, Search, Users } from 'lucide-react';
import { useSafeZone, type ContactInputPayload } from '../context/SafeZoneContext';
import type { ContactPriority, TrustedContact } from '../types/safezone';
import { filterAndSortContacts } from '../utils/safezoneLogic';
import { ContactCard } from '../components/ContactCard';
import { AddContactModal } from '../components/AddContactModal';
import { ConfirmationModal } from '../components/ConfirmationModal';

const PRIORITY_FILTERS: Array<ContactPriority | 'All'> = [
  'All',
  'High',
  'Medium',
  'Low',
];

export function TrustedContacts() {
  const {
    contacts,
    dataLoading,
    actionLoading,
    addContact,
    updateContact,
    reorderContacts,
    deleteContact,
  } = useSafeZone();
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<ContactPriority | 'All'>('All');
  const [orderMode, setOrderMode] = useState<'custom' | 'priority'>('custom');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<TrustedContact | null>(null);
  const [contactToDelete, setContactToDelete] = useState<TrustedContact | null>(null);

  const filteredContacts = useMemo(
    () => filterAndSortContacts(contacts, searchQuery, priorityFilter, orderMode),
    [contacts, searchQuery, priorityFilter, orderMode]
  );

  const canReorder =
    orderMode === 'custom' && !searchQuery.trim() && priorityFilter === 'All';

  const handleOpenAdd = () => {
    setEditingContact(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (contact: TrustedContact) => {
    setEditingContact(contact);
    setModalOpen(true);
  };

  const handleSave = async (data: ContactInputPayload) => {
    if (editingContact) {
      await updateContact(editingContact.id, data);
    } else {
      await addContact(data);
    }
  };

  const handleMove = async (contact: TrustedContact, direction: -1 | 1) => {
    const idx = filteredContacts.findIndex((c) => c.id === contact.id);
    const swapIdx = idx + direction;
    if (idx === -1 || swapIdx < 0 || swapIdx >= filteredContacts.length) return;
    const nextOrder = [...filteredContacts];
    const [moved] = nextOrder.splice(idx, 1);
    nextOrder.splice(swapIdx, 0, moved);
    await reorderContacts(nextOrder.map((c) => c.id));
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-display font-bold text-navy-900">
            Emergency Contacts
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Add, validate, and order the people who should receive your SOS alerts.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add New Contact</span>
        </button>
      </div>

      {contacts.length === 0 && !dataLoading && (
        <div
          role="status"
          className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-950 flex items-start gap-3"
        >
          <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            <strong>No SOS recipients configured.</strong> Add at least one emergency contact with a country-validated phone number (and optional email) before preparing an SOS alert.
          </span>
        </div>
      )}

      {/* Search, Priority Filter & Sort Mode Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <label htmlFor="contact-search-input" className="sr-only">
            Search emergency contacts
          </label>
          <input
            id="contact-search-input"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, relationship, phone, email, or priority..."
            className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200 text-sm text-navy-900 placeholder:text-slate-400 focus:outline-none focus:border-navy-700 focus:ring-2 focus:ring-navy-700/15"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
            role="group"
            aria-label="Filter contacts by priority"
          >
            {PRIORITY_FILTERS.map((level) => {
              const active = priorityFilter === level;
              return (
                <button
                  key={level}
                  type="button"
                  onClick={() => setPriorityFilter(level)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white text-navy-900 shadow-xs'
                      : 'text-slate-600 hover:text-navy-900'
                  }`}
                >
                  {level}
                </button>
              );
            })}
          </div>

          <label htmlFor="contact-order-mode" className="sr-only">
            Order contacts by
          </label>
          <select
            id="contact-order-mode"
            value={orderMode}
            onChange={(e) => setOrderMode(e.target.value as 'custom' | 'priority')}
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-navy-900 focus:outline-none focus:border-navy-700"
          >
            <option value="custom">Custom SOS Order</option>
            <option value="priority">Priority (High to Low)</option>
          </select>
        </div>
      </div>

      {/* Summary line */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 px-1">
        <span className="tabular-nums flex items-center gap-2">
          {dataLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          <span>
            Showing {filteredContacts.length} of {contacts.length} emergency contact
            {contacts.length === 1 ? '' : 's'}
          </span>
        </span>
        <span>
          {canReorder
            ? 'Use arrows on each card to set SOS recipient order'
            : orderMode === 'priority'
            ? 'Ordered by priority (High to Low)'
            : 'Clear search & filter to reorder recipients'}
        </span>
      </div>

      {/* Contacts List or Loading/Empty States */}
      {dataLoading && contacts.length === 0 ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <div className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse" />
          <div className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse" />
        </div>
      ) : contacts.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-3">
            <Users className="w-6 h-6" />
          </div>
          <h3 className="text-base font-display font-bold text-navy-900">
            No emergency contacts yet
          </h3>
          <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto">
            Add your parents, siblings, hostel roommate, or local campus guardian with validated phone numbers and notification preferences.
          </p>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-sm font-semibold transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Contact</span>
          </button>
        </div>
      ) : filteredContacts.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
          <p className="text-base font-display font-semibold text-navy-900">
            No contacts match your search
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Try clearing your search query or switching the priority filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setPriorityFilter('All');
            }}
            className="mt-4 px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-navy-900 hover:bg-slate-50 transition-colors"
          >
            Clear Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {filteredContacts.map((contact, idx) => (
            <ContactCard
              key={contact.id}
              contact={contact}
              canMoveUp={canReorder && idx > 0}
              canMoveDown={canReorder && idx < filteredContacts.length - 1}
              onMoveUp={canReorder ? (c) => void handleMove(c, -1) : undefined}
              onMoveDown={canReorder ? (c) => void handleMove(c, 1) : undefined}
              onEdit={handleOpenEdit}
              onDelete={(target) => setContactToDelete(target)}
            />
          ))}
        </div>
      )}

      {/* Add / Edit Contact Modal */}
      <AddContactModal
        isOpen={modalOpen}
        editingContact={editingContact}
        existingContacts={contacts}
        onClose={() => {
          setModalOpen(false);
          setEditingContact(null);
        }}
        onSave={handleSave}
      />

      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={Boolean(contactToDelete)}
        variant="danger"
        loading={actionLoading}
        title="Remove Emergency Contact?"
        description={
          contactToDelete
            ? `Are you sure you want to remove ${contactToDelete.name} (${contactToDelete.phone}) from your emergency contacts?`
            : ''
        }
        confirmLabel="Delete Contact"
        cancelLabel="Cancel"
        onCancel={() => setContactToDelete(null)}
        onConfirm={async () => {
          if (contactToDelete) {
            await deleteContact(contactToDelete.id);
            setContactToDelete(null);
          }
        }}
      />
    </div>
  );
}
