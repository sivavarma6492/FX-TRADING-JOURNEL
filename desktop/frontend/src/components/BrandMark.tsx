/** App logo: rising bars with a growth arrow (inline SVG, no image file needed). */
export default function BrandMark({ size = 44 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label="FX-TRADING JOURNAL logo" className="drop-shadow-[0_0_14px_rgba(34,197,94,0.65)]">
      <defs>
        <linearGradient id="bm-g" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#16a34a" /><stop offset="1" stopColor="#86efac" />
        </linearGradient>
      </defs>
      <rect x="7" y="27" width="7" height="14" rx="2" fill="url(#bm-g)" />
      <rect x="18" y="20" width="7" height="21" rx="2" fill="url(#bm-g)" />
      <rect x="29" y="13" width="7" height="28" rx="2" fill="url(#bm-g)" />
      <path d="M6 22 L20 11 L27 16 L41 4" fill="none" stroke="#bbf7d0" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M33 4 H41 V12" fill="none" stroke="#bbf7d0" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
