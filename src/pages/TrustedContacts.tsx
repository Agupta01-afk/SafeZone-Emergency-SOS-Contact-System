import React, { useMemo, useState } from 'react';
import { Loader2, Plus, Search, Users } from 'lucide-react';
import { useSafeZone } from '../context/SafeZoneContext';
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
    deleteContact,
  } = useSafeZone();
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<ContactPriority | 'All'>('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<TrustedContact | null>(null);
  const [contactToDelete, setContactToDelete] = useState<TrustedContact | null>(null);

  const filteredContacts = useMemo(
    () => filterAndSortContacts(contacts, searchQuery, priorityFilter),
    [contacts, searchQuery, priorityFilter]
  );

  const handleOpenAdd = () => {
    setEditingContact(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (contact: TrustedContact) => {
    setEditingContact(contact);
    setModalOpen(true);
  };

  const handleSave = async (data: {
    name: string;
    phone: string;
    priority: ContactPriority;
  }) => {
    if (editingContact) {
      await updateContact(editingContact.id, data);
    } else {
      await addContact(data);
    }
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
            Manage parents, guardians, and friends who should be reached first during an emergency.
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

      {/* Search & Priority Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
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
            placeholder="Search by name, phone number, or priority..."
            className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200 text-sm text-navy-900 placeholder:text-slate-400 focus:outline-none focus:border-navy-700 focus:ring-2 focus:ring-navy-700/15"
          />
        </div>

        <div
          className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start md:self-auto"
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
      </div>

      {/* Summary line */}
      <div className="flex items-center justify-between text-xs text-slate-500 px-1">
        <span className="tabular-nums flex items-center gap-2">
          {dataLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          <span>
            Showing {filteredContacts.length} of {contacts.length} emergency contact
            {contacts.length === 1 ? '' : 's'}
          </span>
        </span>
        <span>Ordered by priority (High to Low)</span>
      </div>

      {/* Contacts List or Loading/Empty States */}
      {dataLoading && contacts.length === 0 ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <div className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
          <div className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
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
            Add your parents, siblings, hostel roommate, or local campus guardian so their numbers are always one tap away.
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
          {filteredContacts.map((contact) => (
            <ContactCard
              key={contact.id}
              contact={contact}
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
