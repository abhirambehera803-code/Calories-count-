import React, { useState } from 'react';
import { Lock, Unlock, UserPlus, Trash2, Check, Shield } from 'lucide-react';
import { CirclePublicState } from '../types/nutrition';

interface FriendsCircleViewProps {
  circle: CirclePublicState;
  activeFriendId: string;
  onSelectFriend: (friendId: string) => void;
  onAddFriend: (name: string) => Promise<void>;
  onRemoveFriend: (friendId: string) => Promise<void>;
  onRenameFriend: (friendId: string, name: string) => Promise<void>;
  onSaveCircleSettings: (payload: {
    circleName?: string;
    inviteCode?: string;
    lockEnabled?: boolean;
  }) => Promise<void>;
  onLockNow: () => void;
}

export const FriendsCircleView: React.FC<FriendsCircleViewProps> = ({
  circle,
  activeFriendId,
  onSelectFriend,
  onAddFriend,
  onRemoveFriend,
  onRenameFriend,
  onSaveCircleSettings,
  onLockNow,
}) => {
  const [newFriendName, setNewFriendName] = useState('');
  const [addingFriend, setAddingFriend] = useState(false);
  const [circleName, setCircleName] = useState(circle.circleName);
  const [inviteCode, setInviteCode] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [editingOwnerName, setEditingOwnerName] = useState(
    circle.friends.find((f) => f.id === activeFriendId)?.name || ''
  );
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    msg: string;
  } | null>(null);

  function notify(type: 'ok' | 'err', msg: string) {
    setFeedback({ type, msg });
    setTimeout(() => setFeedback(null), 3000);
  }

  async function handleAddFriend(e: React.FormEvent) {
    e.preventDefault();
    if (!newFriendName.trim()) return;
    setAddingFriend(true);
    try {
      await onAddFriend(newFriendName.trim());
      setNewFriendName('');
      notify('ok', 'Friend added to the approved circle.');
    } catch (err) {
      notify(
        'err',
        err instanceof Error ? err.message : 'Could not add friend.'
      );
    } finally {
      setAddingFriend(false);
    }
  }

  async function handleSavePrivacy(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await onSaveCircleSettings({
        circleName: circleName.trim() || circle.circleName,
        inviteCode: inviteCode.trim() || undefined,
      });
      setInviteCode('');
      notify('ok', 'Circle settings updated.');
    } catch (err) {
      notify(
        'err',
        err instanceof Error ? err.message : 'Failed to save circle settings.'
      );
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleToggleLock() {
    setSavingSettings(true);
    try {
      if (!circle.lockEnabled && !circle.hasInviteCode && !inviteCode.trim()) {
        notify(
          'err',
          'Enter a Circle Invite Code below first, then enable Friends-Only Lock.'
        );
        return;
      }
      await onSaveCircleSettings({
        inviteCode: inviteCode.trim() || undefined,
        lockEnabled: !circle.lockEnabled,
      });
      if (inviteCode.trim()) setInviteCode('');
      notify(
        'ok',
        !circle.lockEnabled
          ? 'Friends-Only Lock is now active for new visitors.'
          : 'Friends-Only Lock turned off.'
      );
    } catch (err) {
      notify(
        'err',
        err instanceof Error ? err.message : 'Unable to update lock.'
      );
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleRenameActive(e: React.FormEvent) {
    e.preventDefault();
    if (!editingOwnerName.trim()) return;
    try {
      await onRenameFriend(activeFriendId, editingOwnerName.trim());
      notify('ok', 'Profile name updated.');
    } catch (err) {
      notify(
        'err',
        err instanceof Error ? err.message : 'Could not rename profile.'
      );
    }
  }

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          role="status"
          className={`rounded-xl px-4 py-3 text-sm font-medium border ${
            feedback.type === 'ok'
              ? 'bg-[#e7f5ec] border-[#c4e6cf] text-[#145d3d]'
              : 'bg-[#fdf1ea] border-[#f5d5c1] text-[#9c4614]'
          }`}
        >
          {feedback.msg}
        </div>
      )}

      {/* Circle Overview + Friends Roster */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-[#e2ebe3] rounded-2xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-[#14241b]">
                {circle.circleName}
              </h2>
              <p className="text-xs text-[#617168] mt-0.5">
                Approved friends only · Select a profile to log meals or compare today&apos;s progress
              </p>
            </div>
            {circle.lockEnabled && (
              <button
                type="button"
                onClick={onLockNow}
                className="min-h-[38px] px-3.5 rounded-xl border border-[#dce7df] text-xs font-medium text-[#14241b] hover:bg-[#f2f6f2] transition-colors flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5 text-[#18794e]" />
                Lock Session
              </button>
            )}
          </div>

          {/* Friends List */}
          <ul className="divide-y divide-[#eef3ee] border-t border-[#eef3ee]">
            {circle.summaries.map((member) => {
              const isActive = member.id === activeFriendId;
              return (
                <li
                  key={member.id}
                  className="py-3.5 flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectFriend(member.id);
                      setEditingOwnerName(member.name);
                    }}
                    className="flex-1 min-w-0 text-left cursor-pointer group"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[#14241b] group-hover:text-[#18794e] transition-colors truncate">
                        {member.name}
                      </span>
                      <span className="text-xs text-[#617168] whitespace-nowrap">
                        {member.role === 'owner' ? 'Owner' : 'Friend'}
                        {isActive ? ' · Active' : ''}
                      </span>
                    </div>
                    <p className="text-xs text-[#617168] mt-0.5 tabular-nums">
                      {member.todayCalories.toLocaleString()} /{' '}
                      {member.calorieTarget.toLocaleString()} kcal{' '}
                      <span aria-hidden="true">·</span> {member.todayProtein}g protein{' '}
                      <span aria-hidden="true">·</span> {member.todayEntries}{' '}
                      {member.todayEntries === 1 ? 'item' : 'items'}
                      {member.streak > 0
                        ? ` · ${member.streak}d streak`
                        : ''}
                    </p>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectFriend(member.id);
                        setEditingOwnerName(member.name);
                      }}
                      className={`min-h-[38px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        isActive
                          ? 'bg-[#18794e] text-white'
                          : 'bg-[#f2f6f2] text-[#14241b] hover:bg-[#e5efe7]'
                      }`}
                    >
                      {isActive ? (
                        <span className="inline-flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" /> Selected
                        </span>
                      ) : (
                        'Switch'
                      )}
                    </button>

                    {member.role !== 'owner' && (
                      <button
                        type="button"
                        onClick={() => onRemoveFriend(member.id)}
                        aria-label={`Remove ${member.name}`}
                        className="min-h-[38px] min-w-[38px] rounded-lg text-[#829087] hover:text-[#b85a12] hover:bg-[#fdf1ea] transition-colors flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Add Approved Friend */}
          <form onSubmit={handleAddFriend} className="pt-2 flex gap-2.5">
            <input
              type="text"
              value={newFriendName}
              onChange={(e) => setNewFriendName(e.target.value)}
              placeholder="Add a friend's name (e.g. Rohan, Priya)"
              className="flex-1 min-w-0 min-h-[44px] rounded-xl border border-[#dce7df] px-3.5 text-sm text-[#14241b] focus:outline-none focus:border-[#18794e]"
            />
            <button
              type="submit"
              disabled={addingFriend || !newFriendName.trim()}
              className="min-h-[44px] px-4 rounded-xl bg-[#18794e] text-white text-sm font-semibold hover:bg-[#146541] transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <UserPlus className="w-4 h-4" />
              Add Friend
            </button>
          </form>
        </div>

        {/* Access Lock & Profile Settings */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white border border-[#e2ebe3] rounded-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#14241b] flex items-center gap-2">
                  <Shield className="w-4 h-4 text-[#18794e]" />
                  Friends-Only Access Gate
                </h3>
                <p className="text-xs text-[#617168] mt-1 leading-relaxed">
                  Set an invite code so only friends listed in your circle can open and use this website.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between py-3 border-y border-[#eef3ee]">
              <div>
                <span className="text-sm font-semibold text-[#14241b] block">
                  {circle.lockEnabled
                    ? 'Private Gate Active'
                    : 'Open Preview Mode'}
                </span>
                <span className="text-xs text-[#617168]">
                  {circle.lockEnabled
                    ? 'Visitors must enter a friend name & invite code'
                    : 'Anyone with the link can currently view'}
                </span>
              </div>
              <button
                type="button"
                disabled={savingSettings}
                onClick={handleToggleLock}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  circle.lockEnabled
                    ? 'bg-[#14241b] text-white hover:bg-[#243c2e]'
                    : 'bg-[#e7f5ec] text-[#18794e] hover:bg-[#d5eedd]'
                }`}
              >
                {circle.lockEnabled ? (
                  <>
                    <Lock className="w-3.5 h-3.5" /> Enabled
                  </>
                ) : (
                  <>
                    <Unlock className="w-3.5 h-3.5" /> Enable Lock
                  </>
                )}
              </button>
            </div>

            <form onSubmit={handleSavePrivacy} className="space-y-3">
              <label className="block">
                <span className="block text-xs font-medium text-[#617168] mb-1">
                  Circle Name
                </span>
                <input
                  type="text"
                  value={circleName}
                  onChange={(e) => setCircleName(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[#dce7df] px-3.5 text-sm text-[#14241b] focus:outline-none focus:border-[#18794e]"
                />
              </label>

              <label className="block">
                <span className="block text-xs font-medium text-[#617168] mb-1">
                  {circle.hasInviteCode
                    ? 'Update Invite Code (leave blank to keep current)'
                    : 'Set Circle Invite Code (4+ characters)'}
                </span>
                <input
                  type="password"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  placeholder={
                    circle.hasInviteCode ? '••••••••' : 'e.g. our-gym-crew'
                  }
                  className="w-full min-h-[42px] rounded-xl border border-[#dce7df] px-3.5 text-sm text-[#14241b] focus:outline-none focus:border-[#18794e]"
                />
              </label>

              <button
                type="submit"
                disabled={savingSettings}
                className="w-full min-h-[42px] rounded-xl bg-[#18794e] text-white text-sm font-semibold hover:bg-[#146541] transition-colors cursor-pointer disabled:opacity-50"
              >
                Save Circle Settings
              </button>
            </form>
          </div>

          <form
            onSubmit={handleRenameActive}
            className="bg-white border border-[#e2ebe3] rounded-2xl p-6 space-y-3"
          >
            <h3 className="text-base font-bold text-[#14241b]">
              Rename Active Profile
            </h3>
            <div className="flex gap-2">
              <input
                type="text"
                value={editingOwnerName}
                onChange={(e) => setEditingOwnerName(e.target.value)}
                placeholder="Your display name"
                className="flex-1 min-w-0 min-h-[42px] rounded-xl border border-[#dce7df] px-3.5 text-sm text-[#14241b] focus:outline-none focus:border-[#18794e]"
              />
              <button
                type="submit"
                className="min-h-[42px] px-4 rounded-xl border border-[#dce7df] text-sm font-semibold text-[#14241b] hover:bg-[#f2f6f2] transition-colors whitespace-nowrap cursor-pointer"
              >
                Update
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
