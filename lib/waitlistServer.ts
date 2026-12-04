/** Public channel destination only; no member lookup or signup storage. */
export function waitlistConfig() {
  const channelId = process.env.KAKAO_CHANNEL_PUBLIC_ID?.trim() || "";
  const channelUrl = /^_[A-Za-z0-9]+$/.test(channelId) ? `https://pf.kakao.com/${channelId}` : null;
  return { channelUrl };
}
