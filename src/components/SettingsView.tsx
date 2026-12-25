import { useState, type FormEvent } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { DIFFICULTY_TIERS, EDUCATIONAL_CATEGORIES, SUPPORTED_LANGUAGES } from '../data/catalog';
import { saveCounsellorPreferences, savePlatformSettings } from '../lib/dataService';
import type {
  CategoryId,
  CounsellorPreferences,
  DifficultyTier,
  EducationalCategory,
  LanguageCode,
  PlatformSettings,
} from '../types/domain';
import { PasswordSetupCard } from './PasswordSetupCard';

interface SettingsViewProps {
  isAdmin: boolean;
  userUid: string;
  categories?: EducationalCategory[];
  platformSettings: PlatformSettings;
  preferences: CounsellorPreferences;
  onPlatformSettingsSaved: (next: PlatformSettings) => void;
  onPreferencesSaved: (next: CounsellorPreferences) => void;
}

export function SettingsView({
  isAdmin,
  userUid,
  categories = EDUCATIONAL_CATEGORIES,
  platformSettings,
  preferences,
  onPlatformSettingsSaved,
  onPreferencesSaved,
}: SettingsViewProps) {
  const [adminDraft, setAdminDraft] = useState<PlatformSettings>(platformSettings);
  const [prefDraft, setPrefDraft] = useState<CounsellorPreferences>(preferences);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleSaveAdmin = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    await savePlatformSettings(adminDraft);
    onPlatformSettingsSaved(adminDraft);
    setSavedMsg('Platform settings saved to database.');
    setSaving(false);
  };

  const handleSavePrefs = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    await saveCounsellorPreferences(userUid, prefDraft);
    onPreferencesSaved(prefDraft);
    setSavedMsg('Personal voice preferences saved.');
    setSaving(false);
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#141923]">Settings</h1>
        <p className="mt-1 text-sm text-[#525C6C]">
          Manage voice session defaults, privacy consent text, and personal preferences.
        </p>
      </div>

      {savedMsg && (
        <div className="flex items-center gap-2 p-3.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-xs font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{savedMsg}</span>
        </div>
      )}

      {isAdmin && (
        <form
          onSubmit={handleSaveAdmin}
          className="bg-white border border-[#E2E6ED] rounded-xl p-6 space-y-4"
        >
          <h2 className="text-base font-semibold text-[#141923]">Platform Controls (Admin)</h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#141923] mb-1">
                Max Session Minutes
              </label>
              <input
                type="number"
                min={1}
                max={120}
                value={adminDraft.maxSessionMinutes}
                onChange={(e) =>
                  setAdminDraft((prev) => ({
                    ...prev,
                    maxSessionMinutes: Number(e.target.value) || 15,
                  }))
                }
                className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#141923] mb-1">
                Max Exchanges Limit
              </label>
              <input
                type="number"
                min={2}
                max={80}
                value={adminDraft.maxTurnsPerSession}
                onChange={(e) =>
                  setAdminDraft((prev) => ({
                    ...prev,
                    maxTurnsPerSession: Number(e.target.value) || 14,
                  }))
                }
                className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#141923] mb-1">
                Default Difficulty
              </label>
              <select
                value={adminDraft.defaultDifficulty}
                onChange={(e) =>
                  setAdminDraft((prev) => ({
                    ...prev,
                    defaultDifficulty: e.target.value as DifficultyTier,
                  }))
                }
                className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm"
              >
                {DIFFICULTY_TIERS.map((d) => (
                  <option key={d.tier} value={d.tier}>
                    {d.tier}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-sm text-[#334155] cursor-pointer">
            <input
              type="checkbox"
              checked={adminDraft.requireConsent}
              onChange={(e) =>
                setAdminDraft((prev) => ({ ...prev, requireConsent: e.target.checked }))
              }
              className="rounded border-line accent-hs-primary"
            />
            <span>Require explicit recording &amp; transcript consent before starting a call</span>
          </label>

          <label className="flex items-center gap-2.5 text-sm text-[#334155] cursor-pointer">
            <input
              type="checkbox"
              checked={adminDraft.requireCounsellorApproval}
              onChange={(e) =>
                setAdminDraft((prev) => ({
                  ...prev,
                  requireCounsellorApproval: e.target.checked,
                }))
              }
              className="rounded border-line accent-hs-primary"
            />
            <span>
              Require Admin approval before newly registered counsellors can access the platform
            </span>
          </label>

          <div>
            <label className="block text-xs font-semibold text-[#141923] mb-1">
              Consent Notice Copy
            </label>
            <textarea
              rows={3}
              maxLength={600}
              value={adminDraft.consentNotice}
              onChange={(e) =>
                setAdminDraft((prev) => ({ ...prev, consentNotice: e.target.value }))
              }
              className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm"
            />
          </div>

          <div className="pt-1">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-hs-primary hover:bg-hs-primary-hover rounded-lg cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Platform Settings'}
            </button>
          </div>
        </form>
      )}

      <form
        onSubmit={handleSavePrefs}
        className="bg-white border border-[#E2E6ED] rounded-xl p-6 space-y-4"
      >
        <h2 className="text-base font-semibold text-[#141923]">Personal Voice Preferences</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#141923] mb-1">
              Default Conversation Language
            </label>
            <select
              value={prefDraft.defaultLanguage}
              onChange={(e) =>
                setPrefDraft((prev) => ({
                  ...prev,
                  defaultLanguage: e.target.value as LanguageCode,
                }))
              }
              className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label} — {l.nativeLabel}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#141923] mb-1">
              Default Educational Category
            </label>
            <select
              value={prefDraft.defaultCategoryId}
              onChange={(e) =>
                setPrefDraft((prev) => ({
                  ...prev,
                  defaultCategoryId: e.target.value as CategoryId,
                }))
              }
              className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-sm text-[#334155] cursor-pointer">
          <input
            type="checkbox"
            checked={prefDraft.showCaptions}
            onChange={(e) =>
              setPrefDraft((prev) => ({ ...prev, showCaptions: e.target.checked }))
            }
            className="rounded border-line accent-hs-primary"
          />
          <span>Show live captions during voice calls by default</span>
        </label>

        <div className="pt-1">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 text-xs font-semibold text-[#141923] bg-[#F1F3F6] hover:bg-[#E2E6ED] rounded-lg cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </form>

      <PasswordSetupCard />
    </div>
  );
}
