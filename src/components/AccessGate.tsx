import React, { useState } from 'react';
import { Lock, ArrowRight } from 'lucide-react';

interface AccessGateProps {
  circleName: string;
  onUnlock: (name: string, inviteCode: string) => Promise<void>;
}

export const AccessGate: React.FC<AccessGateProps> = ({
  circleName,
  onUnlock,
}) => {
  const [name, setName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim() || !inviteCode.trim()) {
      setError('Enter both your friend name and circle invite code.');
      return;
    }
    setSubmitting(true);
    try {
      await onUnlock(name.trim(), inviteCode.trim());
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to verify invite code.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f4f7f4] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white border border-[#e2ebe3] rounded-2xl p-6 sm:p-8 shadow-sm">
        <div className="w-11 h-11 rounded-xl bg-[#e7f5ec] text-[#18794e] flex items-center justify-center mb-5">
          <Lock className="w-5 h-5" />
        </div>

        <p className="text-xs font-medium text-[#617168]">
          Private Friend Access <span aria-hidden="true">·</span> {circleName}
        </p>
        <h1 className="text-2xl font-bold text-[#14241b] mt-1">
          NutriTrack
        </h1>
        <p className="text-sm text-[#617168] mt-2 leading-relaxed">
          This food journal is restricted to approved friends. Enter your name and the circle invite code to continue.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <label className="block">
            <span className="block text-xs font-medium text-[#617168] mb-1.5">
              Friend Name
            </span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. You or your friend's name"
              autoComplete="name"
              className="w-full min-h-[44px] rounded-xl border border-[#dce7df] px-3.5 text-sm text-[#14241b] focus:outline-none focus:border-[#18794e]"
            />
          </label>

          <label className="block">
            <span className="block text-xs font-medium text-[#617168] mb-1.5">
              Circle Invite Code
            </span>
            <input
              type="password"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              placeholder="Enter shared friend code"
              autoComplete="current-password"
              className="w-full min-h-[44px] rounded-xl border border-[#dce7df] px-3.5 text-sm text-[#14241b] focus:outline-none focus:border-[#18794e]"
            />
          </label>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-[#fdf1ea] border border-[#f5d5c1] px-3.5 py-2.5 text-xs text-[#9c4614]"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[46px] rounded-xl bg-[#18794e] text-white text-sm font-semibold hover:bg-[#146541] transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <span>{submitting ? 'Verifying...' : 'Enter NutriTrack'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
