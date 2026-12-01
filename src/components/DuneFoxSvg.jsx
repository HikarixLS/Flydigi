import React from 'react';

/**
 * Sơ đồ SVG trực quan của tay cầm Flydigi Dune Fox (bố cục bất đối xứng Xbox).
 * Toàn bộ hiệu ứng phát sáng nút và chuyển động cần được cập nhật trực tiếp qua DOM refs
 * để đạt 0 re-render ở tần số quét 500Hz.
 */
export default function DuneFoxSvg({ svgRefs }) {
  const setButtonRef = (key) => (el) => {
    if (svgRefs?.current) {
      svgRefs.current.buttons[key] = el;
    }
  };

  const setElRef = (key) => (el) => {
    if (svgRefs?.current) {
      svgRefs.current[key] = el;
    }
  };

  return (
    <div className="relative flex w-full items-center justify-center select-none">
      <svg
        viewBox="0 0 640 420"
        className="h-auto w-full max-w-[540px] drop-shadow-[0_18px_36px_rgba(0,0,0,0.65)]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="bodyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#1E2532" />
            <stop offset="100%" stopColor="#12161F" />
          </linearGradient>
          <linearGradient id="gripGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#262F40" />
            <stop offset="100%" stopColor="#141923" />
          </linearGradient>
          <filter id="duneGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        {/* Cò bấm tuyến tính LT / RT (hiển thị phía trên vai tay cầm) */}
        <g>
          {/* LT */}
          <rect
            x="118"
            y="22"
            width="86"
            height="24"
            rx="8"
            fill="#151A23"
            stroke="#2C3547"
            strokeWidth="2"
          />
          <rect
            ref={setElRef('ltFill')}
            x="120"
            y="24"
            width="82"
            height="20"
            rx="6"
            fill="#D9B382"
            opacity="0"
          />
          <text
            x="161"
            y="38"
            textAnchor="middle"
            className="fill-slate-300 font-mono text-[11px] font-bold"
          >
            LT
          </text>

          {/* RT */}
          <rect
            x="436"
            y="22"
            width="86"
            height="24"
            rx="8"
            fill="#151A23"
            stroke="#2C3547"
            strokeWidth="2"
          />
          <rect
            ref={setElRef('rtFill')}
            x="438"
            y="24"
            width="82"
            height="20"
            rx="6"
            fill="#D9B382"
            opacity="0"
          />
          <text
            x="479"
            y="38"
            textAnchor="middle"
            className="fill-slate-300 font-mono text-[11px] font-bold"
          >
            RT
          </text>
        </g>

        {/* Nút vai LB / RB */}
        <path
          ref={setButtonRef(4)}
          d="M 105 74 Q 145 50 212 56 L 216 78 Q 152 74 108 92 Z"
          fill="#1B2230"
          stroke="#323C4F"
          strokeWidth="2"
          className="transition-colors duration-75"
        />
        <text
          x="160"
          y="74"
          textAnchor="middle"
          className="pointer-events-none fill-slate-300 font-mono text-[11px] font-bold"
        >
          LB
        </text>

        <path
          ref={setButtonRef(5)}
          d="M 535 74 Q 495 50 428 56 L 424 78 Q 488 74 532 92 Z"
          fill="#1B2230"
          stroke="#323C4F"
          strokeWidth="2"
          className="transition-colors duration-75"
        />
        <text
          x="480"
          y="74"
          textAnchor="middle"
          className="pointer-events-none fill-slate-300 font-mono text-[11px] font-bold"
        >
          RB
        </text>

        {/* Thân tay cầm chính (Silhouette Flydigi Dune Fox) */}
        <path
          d="M 175 74
             C 220 68, 420 68, 465 74
             C 515 80, 552 110, 568 165
             C 588 232, 595 312, 558 358
             C 535 386, 492 384, 468 352
             L 432 302
             C 414 278, 392 272, 320 272
             C 248 272, 226 278, 208 302
             L 172 352
             C 148 384, 105 386, 82 358
             C 45 312, 52 232, 72 165
             C 88 110, 125 80, 175 74 Z"
          fill="url(#bodyGrad)"
          stroke="#2E384B"
          strokeWidth="2.5"
        />

        {/* Điểm nhấn viền vàng be đặc trưng Dune Fox */}
        <path
          d="M 218 78 Q 320 88 422 78"
          fill="none"
          stroke="#D9B382"
          strokeOpacity="0.45"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <text
          x="320"
          y="108"
          textAnchor="middle"
          className="pointer-events-none fill-[#D9B382]/60 font-mono text-[10px] font-semibold tracking-[0.25em]"
        >
          FLYDIGI
        </text>

        {/* Nút View (8), Home (16), Menu (9) */}
        <g>
          <circle
            ref={setButtonRef(8)}
            cx="266"
            cy="154"
            r="11"
            fill="#1B2230"
            stroke="#374257"
            strokeWidth="2"
          />
          <rect
            x="261"
            y="150"
            width="10"
            height="8"
            rx="1.5"
            fill="none"
            stroke="#94A3B8"
            strokeWidth="1.2"
            className="pointer-events-none"
          />

          <circle
            ref={setButtonRef(16)}
            cx="320"
            cy="148"
            r="15"
            fill="#1B2230"
            stroke="#D9B382"
            strokeOpacity="0.6"
            strokeWidth="2"
          />
          <circle
            cx="320"
            cy="148"
            r="5"
            fill="#D9B382"
            opacity="0.7"
            className="pointer-events-none"
          />

          <circle
            ref={setButtonRef(9)}
            cx="374"
            cy="154"
            r="11"
            fill="#1B2230"
            stroke="#374257"
            strokeWidth="2"
          />
          <path
            d="M 369 150 H 379 M 369 154 H 379 M 369 158 H 379"
            stroke="#94A3B8"
            strokeWidth="1.3"
            strokeLinecap="round"
            className="pointer-events-none"
          />
        </g>

        {/* Left Analog Stick (trên trái) & L3 (10) */}
        <g>
          <circle
            cx="176"
            cy="164"
            r="38"
            fill="#10141D"
            stroke="#2B3446"
            strokeWidth="2"
          />
          <circle
            cx="176"
            cy="164"
            r="31"
            fill="none"
            stroke="#D9B382"
            strokeOpacity="0.22"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />
          <g ref={setElRef('leftStickKnob')} style={{ transformOrigin: '176px 164px' }}>
            <circle
              ref={setButtonRef(10)}
              cx="176"
              cy="164"
              r="22"
              fill="#232B3A"
              stroke="#475569"
              strokeWidth="2"
            />
            <circle
              cx="176"
              cy="164"
              r="14"
              fill="#19202C"
              stroke="#D9B382"
              strokeOpacity="0.4"
              strokeWidth="1.2"
              className="pointer-events-none"
            />
          </g>
        </g>

        {/* D-Pad 4 hướng (dưới trái): Up(12), Down(13), Left(14), Right(15) */}
        <g>
          <circle cx="238" cy="232" r="34" fill="#10141D" stroke="#283142" strokeWidth="1.5" />
          {/* Up */}
          <path
            ref={setButtonRef(12)}
            d="M 227 203 H 249 V 222 H 227 Z"
            fill="#1D2432"
            stroke="#364154"
            strokeWidth="1.5"
          />
          {/* Down */}
          <path
            ref={setButtonRef(13)}
            d="M 227 242 H 249 V 261 H 227 Z"
            fill="#1D2432"
            stroke="#364154"
            strokeWidth="1.5"
          />
          {/* Left */}
          <path
            ref={setButtonRef(14)}
            d="M 209 221 H 228 V 243 H 209 Z"
            fill="#1D2432"
            stroke="#364154"
            strokeWidth="1.5"
          />
          {/* Right */}
          <path
            ref={setButtonRef(15)}
            d="M 248 221 H 267 V 243 H 248 Z"
            fill="#1D2432"
            stroke="#364154"
            strokeWidth="1.5"
          />
          <circle cx="238" cy="232" r="8" fill="#161C27" className="pointer-events-none" />
        </g>

        {/* Right Analog Stick (dưới phải) & R3 (11) */}
        <g>
          <circle
            cx="402"
            cy="232"
            r="38"
            fill="#10141D"
            stroke="#2B3446"
            strokeWidth="2"
          />
          <circle
            cx="402"
            cy="232"
            r="31"
            fill="none"
            stroke="#D9B382"
            strokeOpacity="0.22"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />
          <g ref={setElRef('rightStickKnob')} style={{ transformOrigin: '402px 232px' }}>
            <circle
              ref={setButtonRef(11)}
              cx="402"
              cy="232"
              r="22"
              fill="#232B3A"
              stroke="#475569"
              strokeWidth="2"
            />
            <circle
              cx="402"
              cy="232"
              r="14"
              fill="#19202C"
              stroke="#D9B382"
              strokeOpacity="0.4"
              strokeWidth="1.2"
              className="pointer-events-none"
            />
          </g>
        </g>

        {/* Cụm nút ABXY (trên phải): A(0), B(1), X(2), Y(3) */}
        <g>
          {/* Y (trên) */}
          <circle
            ref={setButtonRef(3)}
            cx="464"
            cy="130"
            r="16"
            fill="#1B2230"
            stroke="#EAB308"
            strokeOpacity="0.5"
            strokeWidth="2"
          />
          <text
            x="464"
            y="135"
            textAnchor="middle"
            className="pointer-events-none fill-yellow-400 font-mono text-xs font-bold"
          >
            Y
          </text>

          {/* B (phải) */}
          <circle
            ref={setButtonRef(1)}
            cx="498"
            cy="164"
            r="16"
            fill="#1B2230"
            stroke="#EF4444"
            strokeOpacity="0.5"
            strokeWidth="2"
          />
          <text
            x="498"
            y="169"
            textAnchor="middle"
            className="pointer-events-none fill-rose-400 font-mono text-xs font-bold"
          >
            B
          </text>

          {/* A (dưới) */}
          <circle
            ref={setButtonRef(0)}
            cx="464"
            cy="198"
            r="16"
            fill="#1B2230"
            stroke="#22C55E"
            strokeOpacity="0.5"
            strokeWidth="2"
          />
          <text
            x="464"
            y="203"
            textAnchor="middle"
            className="pointer-events-none fill-emerald-400 font-mono text-xs font-bold"
          >
            A
          </text>

          {/* X (trái) */}
          <circle
            ref={setButtonRef(2)}
            cx="430"
            cy="164"
            r="16"
            fill="#1B2230"
            stroke="#3B82F6"
            strokeOpacity="0.5"
            strokeWidth="2"
          />
          <text
            x="430"
            y="169"
            textAnchor="middle"
            className="pointer-events-none fill-sky-400 font-mono text-xs font-bold"
          >
            X
          </text>
        </g>
      </svg>
    </div>
  );
}
