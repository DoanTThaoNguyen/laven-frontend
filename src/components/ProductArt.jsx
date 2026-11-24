// Ảnh minh họa sản phẩm vẽ bằng SVG theo loại (Vali / Túi xách / Balo) và màu thật của sản phẩm.
// Dữ liệu mẫu chỉ có link ảnh ngẫu nhiên (picsum) nên tạm dùng hình vẽ cho thống nhất.
// Khi có ảnh thật từ Cloudinary, ProductImage sẽ hiển thị <img src={imageUrl}>.
const BG = ['#f1ece4', '#e8edf3', '#f3eee8', '#ebe8e2'];

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.max(0, Math.min(255, v + amt));
  const r = c(n >> 16), g = c((n >> 8) & 255), b = c(n & 255);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}
function isLight(hex) {
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 200;
}

function Suitcase({ c, d, line }) {
  return (
    <g>
      <rect x="86" y="24" width="28" height="30" rx="5" fill="none" stroke="#3a3f46" strokeWidth="5" />
      <rect x="54" y="50" width="92" height="118" rx="15" fill={c} stroke={line} strokeWidth="1.5" />
      {[78, 100, 122].map((x) => <rect key={x} x={x - 2} y="58" width="4" height="102" rx="2" fill={d} opacity=".35" />)}
      <rect x="54" y="50" width="92" height="40" rx="15" fill="url(#hl)" />
      <rect x="60" y="66" width="6" height="16" rx="2" fill="#3a3f46" opacity=".55" />
      <circle cx="68" cy="174" r="7" fill="#2b2f35" /><circle cx="132" cy="174" r="7" fill="#2b2f35" />
    </g>
  );
}
function Handbag({ c, d, line }) {
  return (
    <g>
      <path d="M72 84 C72 36 128 36 128 84" fill="none" stroke={d} strokeWidth="8" strokeLinecap="round" />
      <path d="M44 84 H156 L146 160 Q145 170 135 170 H65 Q55 170 54 160 Z" fill={c} stroke={line} strokeWidth="1.5" />
      <path d="M44 84 H156 L151 116 Q100 128 49 116 Z" fill={d} opacity=".22" />
      <rect x="92" y="108" width="16" height="14" rx="3" fill="#c9a35b" stroke="#8f6a2a" strokeWidth="1" />
      <path d="M44 84 H156" stroke="#fff" strokeOpacity=".35" strokeWidth="2" />
    </g>
  );
}
function Backpack({ c, d, line }) {
  return (
    <g>
      <path d="M86 46 Q100 26 114 46" fill="none" stroke="#3a3f46" strokeWidth="5" strokeLinecap="round" />
      <rect x="40" y="80" width="16" height="60" rx="8" fill={d} opacity=".5" />
      <rect x="144" y="80" width="16" height="60" rx="8" fill={d} opacity=".5" />
      <rect x="54" y="44" width="92" height="128" rx="32" fill={c} stroke={line} strokeWidth="1.5" />
      <path d="M64 82 Q100 60 136 82" fill="none" stroke="#fff" strokeOpacity=".4" strokeWidth="2.5" strokeDasharray="4 3" />
      <rect x="70" y="108" width="60" height="50" rx="14" fill={d} opacity=".25" stroke={line} />
      <path d="M78 120 H122" stroke="#fff" strokeOpacity=".45" strokeWidth="2" />
      <rect x="96" y="114" width="8" height="10" rx="2" fill="#c9a35b" />
    </g>
  );
}

export default function ProductArt({ categoryName = 'Vali', color = '#16304F', index = 0, transparent = false }) {
  const c = color || '#16304F';
  const d = shade(c, -45);
  const line = isLight(c) ? 'rgba(0,0,0,.18)' : 'rgba(0,0,0,.08)';
  const bg = BG[index % BG.length];
  const Shape = /balo/i.test(categoryName) ? Backpack : /túi/i.test(categoryName) ? Handbag : Suitcase;
  const tilt = index % 3 === 1 ? 'rotate(-6 100 110)' : index % 3 === 2 ? 'rotate(5 100 110) translate(4 0)' : '';
  return (
    <svg viewBox="0 0 200 200" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" style={{ display: 'block' }}>
      <defs>
        <linearGradient id="hl" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".28" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={`bgg${index}`} cx=".5" cy=".42" r=".7">
          <stop offset="0" stopColor="#fff" stopOpacity=".7" />
          <stop offset="1" stopColor={bg} stopOpacity="0" />
        </radialGradient>
      </defs>
      {!transparent && <>
        <rect width="200" height="200" fill={bg} />
        <rect width="200" height="200" fill={`url(#bgg${index})`} />
      </>}
      <ellipse cx="100" cy="184" rx="58" ry="6" fill="#000" opacity=".08" />
      <g transform={tilt}><Shape c={c} d={d} line={line} /></g>
    </svg>
  );
}
