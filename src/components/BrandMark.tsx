export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <linearGradient id="cf-node-grad" x1="2" y1="6" x2="34" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A18BFF" />
          <stop offset="55%" stopColor="#42DDF2" />
          <stop offset="100%" stopColor="#23B5D3" />
        </linearGradient>
      </defs>
      <path
        d="M7 10L17 18L7 26M17 18H29"
        stroke="url(#cf-node-grad)"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="7" cy="10" r="3" fill="#A18BFF" />
      <circle cx="7" cy="26" r="3" fill="#42DDF2" />
      <circle cx="17" cy="18" r="3.2" fill="#42DDF2" />
      <circle cx="29" cy="18" r="3.2" fill="#FFFFFF" stroke="#42DDF2" strokeWidth="1.8" />
    </svg>
  );
}
