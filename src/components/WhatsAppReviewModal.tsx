import { ExternalLink, MessageCircle, ShieldCheck, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { isValidHttpUrl } from '../services/commandEngine';
import type { WhatsAppDraft } from '../types/jarvis';

interface WhatsAppReviewModalProps {
  open: boolean;
  draft: WhatsAppDraft | null;
  companionConnected: boolean;
  onClose: () => void;
  onConfirmSend: (finalUrl: string, contactLabel: string, message: string, useCompanion: boolean) => void;
}

export const WhatsAppReviewModal: React.FC<WhatsAppReviewModalProps> = ({
  open,
  draft,
  companionConnected,
  onClose,
  onConfirmSend,
}) => {
  const [contact, setContact] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [useCompanion, setUseCompanion] = useState(false);

  useEffect(() => {
    if (draft) {
      setContact(draft.contact || '');
      setPhone(draft.phone || '');
      setMessage(draft.message || '');
    }
  }, [draft]);

  if (!open || !draft) return null;

  const digits = phone.replace(/[^\d]/g, '');
  const encodedMsg = encodeURIComponent(message.trim());

  const targetUrl = digits
    ? `https://wa.me/${digits}${encodedMsg ? `?text=${encodedMsg}` : ''}`
    : `https://web.whatsapp.com/${encodedMsg ? `send?text=${encodedMsg}` : ''}`;

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidHttpUrl(targetUrl)) return;
    onConfirmSend(targetUrl, contact || phone || 'WhatsApp', message.trim(), useCompanion);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-lg hud-panel-elevated rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b hud-border-subtle flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <MessageCircle className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="text-sm font-display font-bold text-white tracking-wide">
                WHATSAPP ASSISTANT — REVIEW & CONFIRM
              </h2>
              <p className="text-[11px] text-slate-400">
                Explicit approval required before opening WhatsApp or sending a message.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close WhatsApp review"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="p-5 space-y-4">
          <div className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/30 flex items-start gap-2.5 text-xs text-emerald-200">
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              JARVIS never sends WhatsApp messages silently. Verify the recipient and message text below, then confirm to open WhatsApp.
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">Contact Name</label>
              <input
                type="text"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="e.g. Rahul"
                className="w-full px-3 py-2 rounded-lg bg-[#050E24] border hud-border-subtle text-sm text-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">
                Phone Number (with country code, optional)
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+919876543210"
                className="w-full px-3 py-2 rounded-lg bg-[#050E24] border hud-border-subtle text-sm text-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Message Text</label>
            <textarea
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write or refine your WhatsApp message..."
              className="w-full px-3 py-2 rounded-lg bg-[#050E24] border hud-border-subtle text-sm text-white focus:outline-none"
            />
          </div>

          {companionConnected && (
            <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-[#050E24] border hud-border-subtle text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={useCompanion}
                onChange={(e) => setUseCompanion(e.target.checked)}
                className="accent-cyan-400"
              />
              <span>Launch WhatsApp Desktop App via Companion instead of Web WhatsApp</span>
            </label>
          )}

          <div className="text-[11px] font-mono text-slate-400 break-all bg-[#050E24] p-2.5 rounded-lg border hud-border-subtle">
            Validated Target: {useCompanion ? 'Desktop Companion -> whatsapp:' : targetUrl}
          </div>

          <div className="pt-2 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-700 text-xs text-slate-300 hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Confirm & Open WhatsApp</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
