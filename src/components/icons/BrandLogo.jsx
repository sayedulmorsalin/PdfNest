export default function BrandLogo({ className = "w-9 h-9", size, style, ...props }) {
  const dimensionProps = size ? { width: size, height: size } : {};

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={{ display: 'inline-block', verticalAlign: 'middle', ...style }}
      {...dimensionProps}
      {...props}
    >
      <defs>
        <linearGradient id="pdfnest-bg" x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="55%" stopColor="#4F46E5" />
          <stop offset="100%" stopColor="#7C3AED" />
        </linearGradient>
        <linearGradient id="pdfnest-fold" x1="34" y1="14" x2="48" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F43F5E" />
          <stop offset="100%" stopColor="#E11D48" />
        </linearGradient>
        <filter id="pdfnest-doc-shadow" x="14" y="12" width="38" height="44" filterUnits="userSpaceOnUse">
          <feDropShadow dx="0" dy="3" stdDeviation="2.5" floodColor="#0F172A" floodOpacity="0.28" />
        </filter>
      </defs>

      {/* Rounded App Squircle */}
      <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#pdfnest-bg)" />
      <rect x="4.75" y="4.75" width="54.5" height="54.5" rx="15.25" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />

      {/* Back Nested Sheet */}
      <rect x="15" y="18" width="26" height="33" rx="4.5" fill="rgba(255,255,255,0.28)" transform="rotate(-6 28 34.5)" />

      {/* Main Crisp Foreground Document */}
      <g filter="url(#pdfnest-doc-shadow)">
        <path
          d="M21 15C21 13.3431 22.3431 12 24 12H37.5L48 22.5V47C48 48.6569 46.6569 50 45 50H24C22.3431 50 21 48.6569 21 47V15Z"
          fill="#FFFFFF"
        />
        {/* Coral Dog-Ear Fold */}
        <path
          d="M37.5 12V19.5C37.5 21.1569 38.8431 22.5 40.5 22.5H48L37.5 12Z"
          fill="url(#pdfnest-fold)"
        />
      </g>

      {/* Document Content Lines */}
      <rect x="26" y="25" width="11" height="3.2" rx="1.6" fill="#2563EB" />
      <rect x="26" y="32" width="17" height="2.8" rx="1.4" fill="#CBD5E1" />
      <rect x="26" y="38.5" width="14" height="2.8" rx="1.4" fill="#CBD5E1" />
      <circle cx="41" cy="42.5" r="2.5" fill="#F43F5E" />
    </svg>
  );
}
