'use client';

import { ArrowRight, Tag, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { changeReferral } from '@/lib/referral-client';

const primaryButton = 'flex w-full items-center justify-center gap-2 rounded-xl bg-[#112116] px-4 py-3.5 text-sm font-bold text-white hover:opacity-95 disabled:opacity-50';
const secondaryButton = 'w-full rounded-xl border border-slate-200 px-4 py-3.5 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50';

type Props = {
  onClose: () => void;
  onContinue: (code: string | null) => void;
};

export default function PartnerReferralDialog({ onClose, onContinue }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const busyRef = useRef(false);
  const [savedCode, setSavedCode] = useState('');
  const [checking, setChecking] = useState(true);
  const [editing, setEditing] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    const controller = new AbortController();

    // Let the guest enter or skip a code even if checking an existing one fails.
    void fetch('/api/referral', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) return;
        const data = await response.json();
        if (!controller.signal.aborted) setSavedCode(data.referral?.code ?? '');
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setChecking(false);
      });

    return () => {
      controller.abort();
      dialog?.close();
    };
  }, []);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const continueCheckout = async (code: string | null) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError('');

    try {
      const result = await changeReferral(code);
      onContinue(result.referral?.code ?? null);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not update the referral code. Try again.');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const submitCode = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = input.trim().toUpperCase().replace(/^TRV-/, '');
    if (!/^[A-Z0-9]{8}$/.test(code)) {
      setError('Enter the 8-character referral code.');
      inputRef.current?.focus();
      return;
    }
    void continueCheckout(code);
  };

  const editCode = () => {
    setInput(savedCode.replace(/^TRV-/, ''));
    setError('');
    setEditing(true);
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="partner-referral-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busyRef.current) onClose();
      }}
      className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[calc(100dvh-1rem)] w-full max-w-none overflow-auto rounded-t-3xl border-0 bg-white p-0 shadow-2xl backdrop:bg-black/55 sm:inset-0 sm:m-auto sm:h-fit sm:w-[calc(100%-2rem)] sm:max-w-md sm:rounded-3xl"
    >
      <div className="px-5 pt-5 pb-6 sm:p-7">
        <div className="mb-4 flex items-start justify-between gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#112116]/[0.08] text-[#112116]">
            <Tag size={23} aria-hidden="true" />
          </span>
          <button
            type="button"
            aria-label="Close referral prompt"
            onClick={onClose}
            disabled={busy}
            className="-mt-1 -mr-1 rounded-full p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <h2 id="partner-referral-title" className="mb-2 text-xl font-extrabold text-slate-900">
          Do you have a referral code?
        </h2>

        {editing ? (
          <form onSubmit={submitCode} className="mt-5 space-y-3">
            <label htmlFor="bundle-referral-code" className="block text-sm font-bold text-slate-700">
              Partner referral code
            </label>
            <input
              id="bundle-referral-code"
              ref={inputRef}
              value={input}
              onChange={(event) => {
                setInput(event.target.value.toUpperCase());
                setError('');
              }}
              disabled={busy}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              maxLength={20}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'bundle-referral-error' : undefined}
              placeholder="Enter your code"
              className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-900 focus:border-[#112116] focus:outline-none"
            />
            <button type="submit" disabled={busy} className={primaryButton}>
              Apply and continue <ArrowRight size={16} aria-hidden="true" />
            </button>
          </form>
        ) : (
          <>
            <p className="mb-5 text-sm leading-relaxed text-slate-600">
              {savedCode ? <>Your referral code <strong>{savedCode}</strong> is ready to use.</> : 'Use a code from your guide, hotel, or another Travela partner.'}
            </p>
            {savedCode ? (
              <div className="space-y-2">
                <button type="button" disabled={busy} onClick={() => onContinue(savedCode)} className={primaryButton}>
                  Use saved code <ArrowRight size={16} aria-hidden="true" />
                </button>
                <button type="button" disabled={busy} onClick={editCode} className={secondaryButton}>
                  Enter a different code
                </button>
              </div>
            ) : (
              <button type="button" disabled={busy || checking} onClick={editCode} className={primaryButton}>
                Yes, enter a code
              </button>
            )}
          </>
        )}

        <button
          type="button"
          disabled={busy}
          onClick={() => void continueCheckout(null)}
          className={`mt-2 ${secondaryButton}`}
        >
          Continue without a code
        </button>
        {busy && <p role="status" className="mt-3 text-sm text-slate-600">Continuing to checkout…</p>}
        {error && <p id="bundle-referral-error" role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      </div>
    </dialog>
  );
}
