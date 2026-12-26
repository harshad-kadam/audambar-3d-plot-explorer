import React, { useState } from 'react';
import { Lock, LogIn } from 'lucide-react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { getFirebaseServices, PROJECT_INFO } from '@audambar/shared';

export function LoginView({ onSignedIn }: { onSignedIn: (email: string) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const fb = getFirebaseServices();
    if (!fb) return;
    setLoading(true);
    try {
      const cred = await signInWithEmailAndPassword(fb.auth, email.trim(), password);
      onSignedIn(cred.user.email || email.trim());
    } catch {
      setError('Invalid admin email or password. Ensure your account is allowlisted.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-gradient-to-br from-[#FAF3E3] via-[#F3E5C8] to-[#E9D1A4] p-4">
      <div className="w-full max-w-md rounded-3xl border border-[#C6822A]/25 bg-white/90 p-7 shadow-xl backdrop-blur">
        <div className="text-center">
          <img
            src="/brand/audambar-lockup.png"
            alt="Audambar — Beyond Land A Legacy"
            className="mx-auto h-28 w-auto object-contain"
          />
          <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#2E1E12] px-3 py-1 text-[11px] font-semibold text-[#F2C166]">
            <Lock className="h-3 w-3" /> Admin Console · Survey No. {PROJECT_INFO.surveyNumber}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#6A4E37]">
              Admin Email
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@audambar.com"
              className="min-h-12 w-full rounded-xl border border-[#C6822A]/30 bg-white px-4 text-sm focus:border-[#C6822A] focus:outline-none focus:ring-2 focus:ring-[#C6822A]/20"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#6A4E37]">
              Password
            </label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="min-h-12 w-full rounded-xl border border-[#C6822A]/30 bg-white px-4 text-sm focus:border-[#C6822A] focus:outline-none focus:ring-2 focus:ring-[#C6822A]/20"
            />
          </div>

          {error && (
            <p className="rounded-xl bg-[#B9342C]/10 px-3 py-2 text-xs font-medium text-[#9E241C]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C6822A] to-[#8C4D17] px-4 text-sm font-semibold text-white shadow transition hover:brightness-105 active:scale-[0.98] disabled:opacity-60"
          >
            <LogIn className="h-4 w-4" />
            {loading ? 'Signing in...' : 'Sign In to Admin'}
          </button>
        </form>
      </div>
    </div>
  );
}
