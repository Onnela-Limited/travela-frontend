type ReferralResult = { referral: { code: string } | null };

export function changeReferral(code: string | null): Promise<ReferralResult> {
  return fetch('/api/referral', {
    method: code === null ? 'DELETE' : 'POST',
    ...(code === null
      ? {}
      : {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code }),
        }),
  }).then(async (response) => {
    const data = await response.json();
    if (!response.ok) throw new Error(data.message ?? 'Could not update the code.');
    return data as ReferralResult;
  });
}
