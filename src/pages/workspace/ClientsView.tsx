import React, { useState } from 'react';
import { Building2, Edit3, FolderKanban, Loader2, Mail, Plus, Trash2, Users } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { formatFriendlyFirestoreError } from '../../lib/firestoreError';
import { createClient, deleteClient, updateClient } from '../../lib/firestoreService';
import type { ClientRecord, ProjectRecord } from '../../shared/types';

interface ClientsViewProps {
  ownerUid: string;
  clients: ClientRecord[];
  projects: ProjectRecord[];
  onRefresh: () => Promise<void>;
  onOpenProject: (projectId: string) => void;
}

export function ClientsView({
  ownerUid,
  clients,
  projects,
  onRefresh,
  onOpenProject,
}: ClientsViewProps) {
  const [editingClient, setEditingClient] = useState<ClientRecord | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const openCreate = () => {
    setEditingClient(null);
    setName('');
    setCompany('');
    setEmail('');
    setNotes('');
    setError(null);
    setShowForm(true);
  };

  const openEdit = (client: ClientRecord) => {
    setEditingClient(client);
    setName(client.name);
    setCompany(client.company || '');
    setEmail(client.email || '');
    setNotes(client.notes || '');
    setError(null);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      if (editingClient) {
        await updateClient(editingClient.clientId, { name, company, email, notes });
      } else {
        await createClient(ownerUid, { name, company, email, notes });
      }
      await onRefresh();
      setShowForm(false);
    } catch (err) {
      setError(formatFriendlyFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (clientId: string) => {
    setSaving(true);
    setError(null);
    try {
      await deleteClient(clientId);
      setConfirmDeleteId(null);
      await onRefresh();
    } catch (err) {
      setError(formatFriendlyFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">Clients</h2>
          <p className="text-sm text-[#AAB9CC]">
            Manage client contacts and inspect their linked ClarityFlow project history.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="cf-cyan-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add Client</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      <AnimatePresence>
        {showForm && (
          <motion.form
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            onSubmit={handleSave}
            className="cf-card cf-gloss-sheen rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-white">
                {editingClient ? 'Edit Client' : 'Add New Client'}
              </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-xs text-[#AAB9CC] hover:text-white cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-[#AAB9CC] mb-1">Client Name *</label>
              <input
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Jordan Blake"
                className="cf-glass-input w-full rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#AAB9CC] mb-1">Company</label>
              <input
                type="text"
                maxLength={120}
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Northstar Studio"
                className="cf-glass-input w-full rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#AAB9CC] mb-1">Email</label>
              <input
                type="email"
                maxLength={200}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="jordan@northstar.co"
                className="cf-glass-input w-full rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#AAB9CC] mb-1">Notes</label>
            <textarea
              rows={3}
              maxLength={2000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Communication preferences, timezone, or billing notes..."
              className="cf-glass-input w-full rounded-xl px-3 py-2 text-sm text-white"
            />
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="submit"
              disabled={saving}
              className="cf-cyan-btn inline-flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{editingClient ? 'Save Changes' : 'Save Client'}</span>
            </button>
          </div>
          </motion.form>
        )}
      </AnimatePresence>

      {clients.length === 0 ? (
        <div className="cf-card rounded-2xl p-10 text-center space-y-3">
          <Users className="w-8 h-8 text-[#42DDF2] mx-auto" />
          <h3 className="text-base font-semibold text-white">No clients saved yet</h3>
          <p className="text-sm text-[#AAB9CC] max-w-md mx-auto">
            Add clients here to link them across multiple project briefs, scope versions, and
            proposals.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {clients.map((client) => {
            const linkedProjects = projects.filter(
              (p) =>
                p.clientId === client.clientId ||
                p.clientName.toLowerCase() === client.name.toLowerCase(),
            );
            return (
              <div key={client.clientId} className="cf-card cf-glass-interactive rounded-2xl p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-white truncate">{client.name}</h3>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-[#AAB9CC] mt-1">
                      {client.company && (
                        <span className="inline-flex items-center gap-1">
                          <Building2 className="w-3.5 h-3.5" />
                          {client.company}
                        </span>
                      )}
                      {client.email && (
                        <span className="inline-flex items-center gap-1">
                          <Mail className="w-3.5 h-3.5" />
                          {client.email}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(client)}
                      className="p-2 rounded-lg text-[#AAB9CC] hover:text-white hover:bg-[#192C42] cursor-pointer"
                      aria-label={`Edit ${client.name}`}
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(client.clientId)}
                      className="p-2 rounded-lg text-[#AAB9CC] hover:text-rose-300 hover:bg-[#192C42] cursor-pointer"
                      aria-label={`Delete ${client.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {client.notes && <p className="text-xs text-[#AAB9CC] leading-relaxed">{client.notes}</p>}

                {confirmDeleteId === client.clientId && (
                  <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 flex items-center justify-between gap-2 text-xs">
                    <span className="text-rose-200">Delete this client record?</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1 rounded bg-[#192C42] text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(client.clientId)}
                        className="px-2.5 py-1 rounded bg-rose-500 text-white font-semibold cursor-pointer"
                      >
                        Confirm
                      </button>
                    </div>
                  </div>
                )}

                <div className="pt-3 border-t border-slate-400/15 space-y-2">
                  <div className="text-xs font-medium text-[#AAB9CC] flex items-center gap-1.5">
                    <FolderKanban className="w-3.5 h-3.5 text-[#42DDF2]" />
                    <span>Project History ({linkedProjects.length})</span>
                  </div>
                  {linkedProjects.length === 0 ? (
                    <p className="text-xs text-slate-400">No linked projects yet.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {linkedProjects.map((prj) => (
                        <button
                          key={prj.projectId}
                          type="button"
                          onClick={() => onOpenProject(prj.projectId)}
                          className="text-xs px-2.5 py-1 rounded-lg bg-[#192C42] border border-slate-400/20 text-white hover:border-[#42DDF2]/50 cursor-pointer"
                        >
                          {prj.projectName}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
