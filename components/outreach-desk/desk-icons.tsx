// Desk linework: rounded 24-unit silhouettes, translucent secondary shapes.
const glyphs={
 team:['M3 4h7v7H3zM14 13h7v7h-7zM14 4h7v5h-7zM3 15h7v5H3z','M3 4h7v7H3zM14 13h7v7h-7z'],
 queue:['M4 10h16l2 9a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1zM3 15h5l1 2h6l1-2h5M6 7h12M8 4h8','M4 10h16l1 5h-5l-1 2H9l-1-2H3z'],
 activity:['M2 13h5l3-9 4 16 3-10 2 3h3','M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0'],
 settings:['M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10M7 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0M13 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0'],
 numbers:['M5 3h14v18H5zM9 7h.1M12 7h.1M15 7h.1M9 10h.1M12 10h.1M15 10h.1M9 13h.1M12 13h.1M15 13h.1M12 17h.1','M5 3h14v18H5z'],
 accounts:['M3 5h18v14H3zM6 15q2.5-4 5 0M6.5 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0M14 10h4m-4 4h3','M3 5h9v14H3z'],
 call:['M4 3h4l2 5-2.6 2.2a14 14 0 0 0 6.4 6.4L16 14l5 2v4q0 1-1 1A18 18 0 0 1 3 4q0-1 1-1M14 10l7-7m-6 0h6v6','M4 3h4l2 5-2.6 2.2a14 14 0 0 0 6.4 6.4L16 14l5 2v5A18 18 0 0 1 3 4z'],
 goal:['M21 11v1a9 9 0 1 1-8-9M17 12a5 5 0 1 1-5-5M12 12l6-6m0 0V3l2-2v3h3l-2 2z','M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0'],
 overdue:['M21 11a9 9 0 1 0-10 10M12 7v5l-3 2M17 12l5 9H12zM17 16v1m0 2v.1','M17 12l5 9H12zM12 3v9l-7 5a9 9 0 0 1 7-14'],
 quoted:['M10 20H5V5h3m8 0h3v5M8 3h8v4H8zM8 11h5m-5 4h2M13 17a4.5 4.5 0 1 0 9 0 4.5 4.5 0 1 0-9 0M17.5 15v2l1.5 1','M5 5h14v6H11v9H5z'],
 pool:['M9 6a3 3 0 1 0 6 0 3 3 0 1 0-6 0M2 18a3 3 0 1 0 6 0 3 3 0 1 0-6 0M16 18a3 3 0 1 0 6 0 3 3 0 1 0-6 0M12 9v4m-5 3 5-3 5 3M4 12a8 8 0 0 1 2-5m12 0a8 8 0 0 1 2 5','M9 6a3 3 0 1 0 6 0 3 3 0 1 0-6 0M2 18a3 3 0 1 0 6 0 3 3 0 1 0-6 0M16 18a3 3 0 1 0 6 0 3 3 0 1 0-6 0'],
 assign:['M6 8a4 4 0 1 0 8 0 4 4 0 1 0-8 0M2 20c0-8 16-8 16 0zM19 6v6m-3-3h6','M2 20c0-8 16-8 16 0zM6 8a4 4 0 1 0 8 0 4 4 0 1 0-8 0'],
 users:['M5 8a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0M2 19c0-8 13-8 13 0zM16 5a3 3 0 0 1 0 6m1 3q5 0 5 5h-4','M2 19c0-8 13-8 13 0z'],
 calendar:['M4 5h16v16H4zM8 3v5m8-5v5M4 10h16M8 14h2m4 0h2m-8 3h2','M4 5h16v5H4z'],
 desk:['M3 16v-5a9 9 0 0 1 18 0v5q0 4-6 4h-3M3 11h4v6H3zM17 11h4v6h-4z','M3 11h4v6H3zM17 11h4v6h-4z'],
 text:['M3 4h18v13H9l-5 4v-4H3zM7 9h10m-10 4h6','M3 4h18v13H9l-5 4v-4H3z'],
 cash:['M3 7l14-4v4M3 7h17v13H3zM21 12h-6v4h6z','M3 7h17v13H3z'],
 chart:['M4 20V11h3v9zM11 20V7h3v13zM18 20V3h3v17z','M11 20V7h3v13zM18 20V3h3v17z'],
 down:['M6 9l6 6 6-6'],right:['M9 6l6 6-6 6'],left:['M15 6l-6 6 6 6'],arrow:['M4 12h16m-6-6 6 6-6 6'],
 info:['M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M12 11v5m0-9v.3'],check:['M4 12l5 5L20 6'],close:['M6 6l12 12M6 18 18 6'],
 search:['M3 10.5a7.5 7.5 0 1 0 15 0 7.5 7.5 0 1 0-15 0M16 16l5 5'],expand:['M3 9V3h6M15 21h6v-6M3 3l7 7m11 11-7-7'],full:['M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5'],shrink:['M3 10h7V3m11 11h-7v7M3 3l7 7m11 11-7-7'],
 copy:['M8 8h12v13H8zM4 16V3h12'],sort:['M3 6h13M3 11h9m-9 5h5m10-6v11m-4-4 4 4 4-4'],menu:['M3 6h18M3 12h18M3 18h18'],back:['M20 12H4m6-6-6 6 6 6'],shield:['M12 2l8 3v7q0 6-8 10-8-4-8-10V5zM12 7v5m0 4v.2'],tick:['M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M8 12l3 3 5-6','M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0']
} as const;

export type Glyph = keyof typeof glyphs;
export function DeskIcon({ name, size = 18 }: { name: Glyph; size?: number }) {
  const [line, fill] = glyphs[name];
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round">
    {fill && <path stroke="none" fill="currentColor" opacity=".17" d={fill} />}
    <path d={line} />
  </svg>;
}
