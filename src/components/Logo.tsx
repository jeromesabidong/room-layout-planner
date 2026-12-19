/** App mark: a room outline with a piece of furniture and a door swing. Mirrors src/app/icon.svg. */
export function Logo({ size = 36, className = "" }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={className} role="img" aria-label="Room Layout Planner">
      <rect width="64" height="64" rx="14" fill="#0f6f8a" />
      <path d="M29 50H14V14h36v36h-7" fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="21" y="21" width="20" height="11" rx="2.5" fill="#fff" />
      <path d="M43 50V38" stroke="#ffd166" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M43 38A12 12 0 0 0 31 50" fill="none" stroke="#ffd166" strokeWidth="3" strokeLinecap="round" strokeDasharray="0.1 5.5" />
    </svg>
  );
}
