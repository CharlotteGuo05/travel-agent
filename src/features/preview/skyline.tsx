// Original vector artwork for the sample Trip. Coordinates use a 640 × 300 canvas.
const towers = [
  [0, 136, 48],
  [50, 115, 36],
  [91, 156, 27],
  [120, 94, 46],
  [165, 128, 35],
  [200, 63, 35],
  [235, 146, 46],
  [285, 128, 33],
  [323, 110, 25],
  [353, 146, 41],
  [400, 165, 33],
  [443, 131, 42],
  [500, 155, 30],
  [539, 130, 52],
  [604, 111, 36],
];
export function Skyline() {
  return (
    <svg
      viewBox="0 0 640 300"
      aria-hidden="true"
      className="w-full"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#87c9c7" />
          <stop offset=".57" stopColor="#ffe0ac" />
          <stop offset="1" stopColor="#ff9268" />
        </linearGradient>
        <pattern
          id="windows"
          width="9"
          height="13"
          patternUnits="userSpaceOnUse"
        >
          <path stroke="#ffd599" strokeWidth="3" d="M3 2v5" />
        </pattern>
      </defs>
      <path fill="url(#sky)" d="M0 0h640v300H0z" />
      <circle fill="#fff4cb" cx="455" cy="108" r="62" />
      <path
        fill="#fff4cb"
        d="M22 76h104l-22-5H45zm252 18h103l-18-4h-52zm235-51h98l-55-5z"
      />
      <path
        fill="none"
        stroke="#1b4853"
        strokeWidth="3"
        d="M345 50q9-2 14 5 6-10 15-10m-49 18q6 0 10 4 4-7 11-8m155 19q7 0 12 5 5-10 15-10"
      />
      {towers.map(([x, y, w], i) => (
        <g key={x}>
          <rect
            x={x}
            y={y}
            width={w}
            height={215 - y}
            fill={["#368088", "#185465", "#db7452"][i % 3]}
          />
          <rect
            x={x}
            y={y + 6}
            width={w * 0.65}
            height={195 - y}
            fill="url(#windows)"
          />
        </g>
      ))}
      <path
        fill="#103c50"
        d="M171 210v-90h14V85h16V55h34v40h12v53h11v62M525 210l15-117h32l15 117"
      />
      <path
        stroke="#103c50"
        strokeWidth="3"
        d="M207 55V16m21 39V12m315 82V58m26 36V59"
      />
      <path
        stroke="#ffc990"
        strokeWidth="3"
        fill="none"
        d="M205 60v134m9-134v134m9-134v134m320-93 28 35-34 37m32-72-30 35 37 37"
      />
      <path
        fill="#0d374a"
        d="M0 190h65v-18h104v21h98v-25h86v19h52v-10h91v13h110v-32h34v68H0z"
      />
      <path fill="#237887" d="M0 215h640v85H0z" />
      {Array.from({ length: 10 }, (_, i) => (
        <path
          key={i}
          stroke={i % 2 ? "#78c2bf" : "#fcd18d"}
          strokeWidth="3"
          strokeDasharray="36 10 4 15 20 50 70 40"
          d={`M${-i * 33} ${220 + i * 8}h990`}
        />
      ))}
      <path
        fill="#fff0cb"
        d="M394 252h77l-14 10h-53zm36-60v55h-29zm5 11 24 44h-24z"
      />
      <path
        fill="#103c50"
        d="M0 249q45-6 87 11l142 40H0zm640 3-90 20-37 28h127z"
      />
    </svg>
  );
}
