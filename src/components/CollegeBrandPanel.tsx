import { useState } from 'react';
import { motion } from 'motion/react';
import { Building2, ShieldCheck } from 'lucide-react';

const ARCHITECTURAL_BACKDROP_SRC =
  '/src/assets/images/campus_emerald_architecture_1795843771061.jpg';

export function CollegeBrandPanel() {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <aside className="relative flex flex-col justify-between overflow-hidden bg-[#053b29] text-white p-8 lg:p-11 min-h-[360px] lg:min-h-full select-none">
      {/* Architectural 3D Backdrop with Fallback */}
      {!imageFailed ? (
        <img
          src={ARCHITECTURAL_BACKDROP_SRC}
          alt="Modern white limestone and emerald glass architectural facade"
          referrerPolicy="no-referrer"
          onError={() => setImageFailed(true)}
          className="absolute inset-0 h-full w-full object-cover object-center opacity-40 mix-blend-luminosity scale-[1.02]"
        />
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(circle_at_25%_20%,rgba(16,185,129,0.28),transparent_55%),linear-gradient(155deg,#064e3b_0%,#042f21_60%,#022218_100%)]"
        />
      )}

      {/* Measured High-Contrast Deep Emerald Scrim */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-br from-[#042f21]/95 via-[#064e3b]/88 to-[#032419]/95"
      />

      {/* Subtle 3D Specular Rim Accent along Inner Edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 w-px bg-gradient-to-b from-white/10 via-emerald-300/25 to-white/5"
      />

      {/* Top Zone: Software Brand Identity */}
      <div className="relative z-10 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/12 border border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] backdrop-blur-sm">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="text-white"
            >
              <path
                d="M12 2.5L3.5 6.8V12.4C3.5 17.3 7.1 21.1 12 22.5C16.9 21.1 20.5 17.3 20.5 12.4V6.8L12 2.5Z"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinejoin="round"
              />
              <path
                d="M8.2 11.4L12 9.4L15.8 11.4L12 13.4L8.2 11.4Z"
                fill="currentColor"
              />
              <path
                d="M9.4 13.1V15.4C9.4 16.1 10.6 16.8 12 16.8C13.4 16.8 14.6 16.1 14.6 15.4V13.1"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <div>
            <p className="font-display text-base font-bold tracking-[0.06em] text-white leading-none">
              COLLEGE PRO
            </p>
            <p className="mt-1 text-xs text-emerald-100/80 font-medium">
              College Management Software
            </p>
          </div>
        </div>
      </div>

      {/* Center Focal Anchor: Sculpted 3D College Logo Placeholder + Institutional Lockup */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 my-10 lg:my-0 flex flex-col items-start"
      >
        {/* Sculpted 3D College Logo Placeholder Crest */}
        <div className="mb-7 flex items-center gap-5">
          <div
            role="img"
            aria-label="College Logo Placeholder for Superior Group of Colleges, Kabirwala"
            className="crest-medallion-3d relative flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-b from-white via-[#F6FBF8] to-[#E6F2EC] border border-white/90"
          >
            {/* Inner recessed architectural ring */}
            <div className="flex h-[78px] w-[78px] flex-col items-center justify-center rounded-xl border border-emerald-900/12 bg-white/80">
              <svg
                width="38"
                height="38"
                viewBox="0 0 48 48"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M24 5L8 12V23C8 33.4 14.8 41.2 24 44C33.2 41.2 40 33.4 40 23V12L24 5Z"
                  fill="#ECFDF5"
                  stroke="#065F46"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />
                <path
                  d="M24 12.5L13.5 17.5L24 22.5L34.5 17.5L24 12.5Z"
                  fill="#047857"
                />
                <path
                  d="M17.5 22V28.5C17.5 30.8 20.4 32.5 24 32.5C27.6 32.5 30.5 30.8 30.5 28.5V22"
                  stroke="#065F46"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M34.5 17.5V25.5"
                  stroke="#047857"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
              <span className="mt-0.5 text-[9px] font-semibold tracking-wider text-emerald-900/75 uppercase">
                College Logo
              </span>
            </div>
          </div>

          <div className="space-y-1">
            <p className="text-xs font-medium text-emerald-200/90">
              Official Campus Seal
            </p>
            <p className="text-xs leading-relaxed text-emerald-100/75 max-w-[200px]">
              Designated institutional crest placeholder for client branding.
            </p>
          </div>
        </div>

        {/* Client Branding Typography */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-medium text-emerald-200">
            <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Kabirwala Campus</span>
          </div>

          <h1 className="font-display text-3xl lg:text-[34px] font-bold tracking-[-0.02em] leading-[1.14] text-white">
            Superior Group of Colleges
          </h1>

          <p className="max-w-sm text-sm leading-relaxed text-emerald-100/85">
            Administrative access portal for campus operations, governance, and
            institutional record administration.
          </p>
        </div>
      </motion.div>

      {/* Bottom Institutional Anchor */}
      <div className="relative z-10 pt-6 border-t border-white/15 flex items-center justify-between gap-4 text-xs text-emerald-100/80">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-300 shrink-0" aria-hidden="true" />
          <span>Encrypted Server Authentication</span>
        </div>
        <span className="text-emerald-200/75 whitespace-nowrap shrink-0">
          Kabirwala
        </span>
      </div>
    </aside>
  );
}
