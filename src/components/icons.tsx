/**
 * Homeaner ikon seti.
 * Kurallar: 24'lük ızgara, 1.8 çizgi, yuvarlak uç ve köşe; ikinci ton (duo) bal sarısıyla doldurulur.
 * Yeni ikon eklerken aynı kurallara uy: önce `duo` (dolgu), sonra `line` (çizgi).
 */
import type { ReactNode } from 'react';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { useTheme } from '@/hooks/use-theme';

type Def = { duo: ReactNode; line: ReactNode };

const chores = {
  laundry: {
    duo: <Circle cx={12} cy={13.5} r={5} />,
    line: (
      <>
        <Rect x={3.5} y={2.5} width={17} height={19} rx={3.5} />
        <Circle cx={12} cy={13.5} r={5} />
        <Path d="M9.5 14.5c1-1 2-1 3 0s2 1 3 0" />
        <Path d="M7 6h3.5" />
        <Circle cx={16.8} cy={6} r={0.5} />
      </>
    ),
  },
  sweep: {
    duo: <Path d="M7 11.5h9l1.6 8.4a1.3 1.3 0 0 1-1.3 1.6H6.7a1.3 1.3 0 0 1-1.3-1.6Z" />,
    line: (
      <>
        <Path d="M15.5 2.5 11.5 11.5" />
        <Path d="M7 11.5h9l1.6 8.4a1.3 1.3 0 0 1-1.3 1.6H6.7a1.3 1.3 0 0 1-1.3-1.6Z" />
        <Path d="M9 15.5v5M11.5 15.5v5M14 15.5v5" />
      </>
    ),
  },
  bed: {
    duo: <Rect x={5} y={8.5} width={6} height={4.5} rx={1.8} />,
    line: (
      <>
        <Path d="M3 5.5V19M3 13.5h18V19M3 16.5h18" />
        <Rect x={5} y={8.5} width={6} height={4.5} rx={1.8} />
      </>
    ),
  },
  trash: {
    duo: <Path d="M5.5 7.5h13l-1.1 12.2a1.8 1.8 0 0 1-1.8 1.6H8.4a1.8 1.8 0 0 1-1.8-1.6Z" />,
    line: (
      <>
        <Path d="M5.5 7.5h13l-1.1 12.2a1.8 1.8 0 0 1-1.8 1.6H8.4a1.8 1.8 0 0 1-1.8-1.6ZM3.5 7.5h17M9.5 7.5V4.3h5v3.2" />
        <Path d="M10 11.5v6M14 11.5v6" />
      </>
    ),
  },
  toys: {
    duo: <Rect x={3} y={12.5} width={8} height={8} rx={2} />,
    line: (
      <>
        <Rect x={3} y={12.5} width={8} height={8} rx={2} />
        <Rect x={13} y={12.5} width={8} height={8} rx={2} />
        <Rect x={8} y={3.5} width={8} height={8} rx={2} />
        <Circle cx={12} cy={7.5} r={0.6} />
        <Path d="M15.5 16.5h3" />
      </>
    ),
  },
  plant: {
    duo: <Path d="M6.5 14h11l-1.6 6.5a1.4 1.4 0 0 1-1.4 1H9.5a1.4 1.4 0 0 1-1.4-1Z" />,
    line: (
      <>
        <Path d="M6.5 14h11l-1.6 6.5a1.4 1.4 0 0 1-1.4 1H9.5a1.4 1.4 0 0 1-1.4-1Z" />
        <Path d="M12 14V9.5" />
        <Path d="M12 10C12 6.5 9.5 4.5 5.5 4.5 5.5 8 8 10 12 10Z" />
        <Path d="M12 11.5c0-3 2-5 5.5-5 0 3-2.2 5-5.5 5Z" />
      </>
    ),
  },
  table: {
    duo: <Circle cx={12} cy={13} r={5.2} />,
    line: (
      <>
        <Circle cx={12} cy={13} r={5.2} />
        <Path d="M3.5 4v5a2 2 0 0 0 2 2v9M5.5 4v4M20.5 4c-1.6 0-2.5 2-2.5 5s1 3 2.5 3v8" />
      </>
    ),
  },
  dishwasher: {
    duo: <Path d="M7 12.5h10v4.5a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2Z" />,
    line: (
      <>
        <Rect x={3.5} y={3} width={17} height={18} rx={3} />
        <Path d="M3.5 8h17" />
        <Path d="M7 12.5h10v4.5a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2Z" />
        <Circle cx={7} cy={5.5} r={0.5} />
        <Path d="M11 5.5h6" />
      </>
    ),
  },
  dishes: {
    duo: <Circle cx={10} cy={14} r={6} />,
    line: (
      <>
        <Circle cx={10} cy={14} r={6} />
        <Circle cx={10} cy={14} r={3} />
        <Circle cx={18} cy={5.5} r={2} />
        <Circle cx={20.5} cy={10} r={1.2} />
        <Circle cx={14.5} cy={3.5} r={1} />
      </>
    ),
  },
  iron: {
    duo: <Path d="M3.5 18c0-4.5 3-7.5 8-7.5h4A4.5 4.5 0 0 1 20 15v3Z" />,
    line: (
      <>
        <Path d="M3.5 18c0-4.5 3-7.5 8-7.5h4A4.5 4.5 0 0 1 20 15v3Z" />
        <Path d="M9 10.5V7.5h7" />
        <Path d="M3.5 21h16.5" />
      </>
    ),
  },
  hanger: {
    duo: <Path d="M12 9.5 4 15.3a1 1 0 0 0 .6 1.8h14.8a1 1 0 0 0 .6-1.8Z" />,
    line: (
      <>
        <Path d="M12 9.5 4 15.3a1 1 0 0 0 .6 1.8h14.8a1 1 0 0 0 .6-1.8Z" />
        <Path d="M12 9.5V8a2.2 2.2 0 1 0-2.2-2.2" />
      </>
    ),
  },
  fold: {
    duo: <Path d="M8 4 3.5 7l2 4 2-1V20h9V10l2 1 2-4L16 4c-.5 1.5-2 2.5-4 2.5S8.5 5.5 8 4Z" />,
    line: <Path d="M8 4 3.5 7l2 4 2-1V20h9V10l2 1 2-4L16 4c-.5 1.5-2 2.5-4 2.5S8.5 5.5 8 4Z" />,
  },
  mop: {
    duo: <Path d="M6 14h8l1.5 6.5h-11Z" />,
    line: (
      <>
        <Path d="M16 2.5 10 14" />
        <Path d="M6 14h8l1.5 6.5h-11Z" />
        <Path d="M7.5 17.5v3M10 17.5v3M12.5 17.5v3" />
      </>
    ),
  },
  window: {
    duo: <Rect x={5} y={4} width={6.5} height={7.5} rx={0.5} />,
    line: (
      <>
        <Rect x={4} y={3} width={16} height={18} rx={2} />
        <Path d="M12 3v18M4 12h16" />
        <Path d="M14.5 6.5l2 2M14.5 9l1 1" />
      </>
    ),
  },
  spray: {
    duo: <Path d="M8 10h7v10a1.5 1.5 0 0 1-1.5 1.5h-4A1.5 1.5 0 0 1 8 20Z" />,
    line: (
      <>
        <Path d="M8 10h7v10a1.5 1.5 0 0 1-1.5 1.5h-4A1.5 1.5 0 0 1 8 20Z" />
        <Path d="M9.5 10V7h4v3M9.5 7 8 4.5h6.5" />
        <Path d="M17.5 6h2.5M17 3.5l2-1M17 8.5l2 1" />
      </>
    ),
  },
  bath: {
    duo: <Path d="M3.5 12h17v2.5a5 5 0 0 1-5 5h-7a5 5 0 0 1-5-5Z" />,
    line: (
      <>
        <Path d="M3.5 12h17v2.5a5 5 0 0 1-5 5h-7a5 5 0 0 1-5-5Z" />
        <Path d="M6 12V5.5a2 2 0 0 1 3.5-1" />
        <Path d="M7 19.5 6 21.5M17 19.5l1 2" />
      </>
    ),
  },
  toilet: {
    duo: <Path d="M5 11h14a7 7 0 0 1-14 0Z" />,
    line: (
      <>
        <Path d="M5 11h14a7 7 0 0 1-14 0Z" />
        <Path d="M7 11V4.5A1.5 1.5 0 0 1 8.5 3h7A1.5 1.5 0 0 1 17 4.5V11" />
        <Path d="M9 17.5 8.2 21h7.6l-.8-3.5" />
      </>
    ),
  },
  cook: {
    duo: <Path d="M4.5 10h15v7a3.5 3.5 0 0 1-3.5 3.5H8A3.5 3.5 0 0 1 4.5 17Z" />,
    line: (
      <>
        <Path d="M4.5 10h15v7a3.5 3.5 0 0 1-3.5 3.5H8A3.5 3.5 0 0 1 4.5 17Z" />
        <Path d="M2.5 10h19" />
        <Path d="M9 7c0-1 1-1.5 1-2.5M13.5 7c0-1 1-1.5 1-2.5" />
      </>
    ),
  },
  shopping: {
    duo: <Path d="M5 8h14l-1 12.5H6Z" />,
    line: (
      <>
        <Path d="M5 8h14l-1 12.5H6Z" />
        <Path d="M9 10.5V6.5a3 3 0 0 1 6 0v4" />
      </>
    ),
  },
  petfood: {
    duo: <Path d="M3.5 13h17l-1.5 5.5a2 2 0 0 1-1.9 1.5H6.9A2 2 0 0 1 5 18.5Z" />,
    line: (
      <>
        <Path d="M3.5 13h17l-1.5 5.5a2 2 0 0 1-1.9 1.5H6.9A2 2 0 0 1 5 18.5Z" />
        <Path d="M8 13a4 3 0 0 1 8 0" />
        <Path d="M11 6.5h.01M14 5h.01M12.5 3.5h.01" />
      </>
    ),
  },
  paw: {
    duo: <Ellipse cx={12} cy={16} rx={4} ry={3.5} />,
    line: (
      <>
        <Ellipse cx={12} cy={16} rx={4} ry={3.5} />
        <Circle cx={6} cy={11} r={1.8} />
        <Circle cx={9.5} cy={6.8} r={1.8} />
        <Circle cx={14.5} cy={6.8} r={1.8} />
        <Circle cx={18} cy={11} r={1.8} />
      </>
    ),
  },
  homework: {
    duo: <Rect x={4} y={3} width={11} height={17} rx={2} />,
    line: (
      <>
        <Rect x={4} y={3} width={11} height={17} rx={2} />
        <Path d="M7 8h5M7 11.5h5M7 15h3" />
        <Path d="M20 9.5 14.5 18.5l-2.3.8.3-2.4 5.5-8.9a1.2 1.2 0 0 1 2 1.5Z" />
      </>
    ),
  },
  backpack: {
    duo: <Path d="M5 10a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v9.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5Z" />,
    line: (
      <>
        <Path d="M5 10a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v9.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5Z" />
        <Path d="M9 5V3.5h6V5" />
        <Rect x={8.5} y={13.5} width={7} height={4} rx={1} />
      </>
    ),
  },
  shoes: {
    duo: <Path d="M3 9.5 7 10l3.5 4 7.5 1.5a3 3 0 0 1 2.5 3V19H3Z" />,
    line: (
      <>
        <Path d="M3 9.5 7 10l3.5 4 7.5 1.5a3 3 0 0 1 2.5 3V19H3Z" />
        <Path d="M7.5 12.5l1.5-1M9.5 14.5l1.5-1" />
      </>
    ),
  },
  recycle: {
    duo: <Path d="M6 8h12l-1 12.5H7Z" />,
    line: (
      <>
        <Path d="M6 8h12l-1 12.5H7Z" />
        <Path d="M4.5 8h15M9.5 8V5.5h5V8" />
        <Path d="M10 13a2.5 2.5 0 0 1 4.3-1.2M14.3 10.4v1.6h-1.6" />
        <Path d="M14 16a2.5 2.5 0 0 1-4.3 1.2M9.7 18.6V17h1.6" />
      </>
    ),
  },
  car: {
    duo: <Path d="M4 13.5l1.8-4.6A2 2 0 0 1 7.7 7.5h8.6a2 2 0 0 1 1.9 1.4l1.8 4.6v4H4Z" />,
    line: (
      <>
        <Path d="M4 13.5l1.8-4.6A2 2 0 0 1 7.7 7.5h8.6a2 2 0 0 1 1.9 1.4l1.8 4.6v4H4Z" />
        <Path d="M4 13.5h16" />
        <Circle cx={7.5} cy={17.5} r={1.8} />
        <Circle cx={16.5} cy={17.5} r={1.8} />
        <Path d="M12 1.5c-1 1.4-1.4 2.2-1.4 2.8a1.4 1.4 0 0 0 2.8 0c0-.6-.4-1.4-1.4-2.8Z" />
      </>
    ),
  },
  baby: {
    duo: <Path d="M8 9h8v10a2.5 2.5 0 0 1-2.5 2.5h-3A2.5 2.5 0 0 1 8 19Z" />,
    line: (
      <>
        <Path d="M8 9h8v10a2.5 2.5 0 0 1-2.5 2.5h-3A2.5 2.5 0 0 1 8 19Z" />
        <Path d="M9.5 9V6.5h5V9" />
        <Path d="M10.5 6.5 11 3h2l.5 3.5" />
        <Path d="M8 13h3M8 16h3" />
      </>
    ),
  },
  fridge: {
    duo: <Rect x={6.5} y={10.5} width={11} height={10} rx={1} />,
    line: (
      <>
        <Rect x={5.5} y={2.5} width={13} height={19} rx={2.5} />
        <Path d="M5.5 9.5h13" />
        <Path d="M9 5.5v1.5M9 12.5v3" />
      </>
    ),
  },
  bake: {
    duo: <Rect x={6.5} y={10} width={11} height={7.5} rx={1.5} />,
    line: (
      <>
        <Rect x={3.5} y={4} width={17} height={16.5} rx={2.5} />
        <Rect x={6.5} y={10} width={11} height={7.5} rx={1.5} />
        <Path d="M7 7h.01M10 7h.01M13 7h4" />
      </>
    ),
  },
  sponge: {
    duo: <Rect x={4} y={10} width={16} height={9} rx={2.5} />,
    line: (
      <>
        <Rect x={4} y={10} width={16} height={9} rx={2.5} />
        <Path d="M4 14h16" />
        <Circle cx={8} cy={5.5} r={1.8} />
        <Circle cx={13} cy={4} r={1.2} />
        <Circle cx={16.5} cy={6.5} r={1.5} />
      </>
    ),
  },
  garden: {
    duo: <Path d="M5 19C5 10 10 4.5 19.5 4.5 19.5 14 14 19 5 19Z" />,
    line: (
      <>
        <Path d="M5 19C5 10 10 4.5 19.5 4.5 19.5 14 14 19 5 19Z" />
        <Path d="M3.5 20.5 14 10" />
      </>
    ),
  },
  bulb: {
    duo: <Path d="M8.5 15.5a6 6 0 1 1 7 0V17h-7Z" />,
    line: (
      <>
        <Path d="M8.5 15.5a6 6 0 1 1 7 0V17h-7Z" />
        <Path d="M9.5 20h5M10.5 22.5h3" />
      </>
    ),
  },
  tools: {
    duo: <Path d="M14.5 3.5a4.5 4.5 0 0 0-4.2 6.1L3.8 16.1a1.9 1.9 0 0 0 2.7 2.7l6.5-6.5a4.5 4.5 0 0 0 6.1-4.2l-2.6 2.6-2.4-.6-.6-2.4Z" />,
    line: <Path d="M14.5 3.5a4.5 4.5 0 0 0-4.2 6.1L3.8 16.1a1.9 1.9 0 0 0 2.7 2.7l6.5-6.5a4.5 4.5 0 0 0 6.1-4.2l-2.6 2.6-2.4-.6-.6-2.4Z" />,
  },
  bills: {
    duo: <Path d="M6 2.5h12v19l-2-1.3-2 1.3-2-1.3-2 1.3-2-1.3-2 1.3Z" />,
    line: (
      <>
        <Path d="M6 2.5h12v19l-2-1.3-2 1.3-2-1.3-2 1.3-2-1.3-2 1.3Z" />
        <Path d="M9 7.5h6M9 11h6M9 14.5h3.5" />
      </>
    ),
  },
  teeth: {
    duo: <Path d="M13.5 7.5 17 4l3 3-3.5 3.5Z" />,
    line: (
      <>
        <Path d="M3.5 20.5 13.5 10.5" />
        <Path d="M13.5 7.5 17 4l3 3-3.5 3.5-3-3Z" />
        <Path d="M12 9l3 3" />
      </>
    ),
  },
  moon: {
    duo: <Path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />,
    line: (
      <>
        <Path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />
        <Path d="M17 3v3M15.5 4.5h3" />
      </>
    ),
  },
  towel: {
    duo: <Rect x={6} y={6} width={12} height={15} rx={1.5} />,
    line: (
      <>
        <Path d="M3.5 6h17" />
        <Rect x={6} y={6} width={12} height={15} rx={1.5} />
        <Path d="M6 16h12" />
      </>
    ),
  },
  music: {
    duo: (
      <>
        <Circle cx={7.5} cy={17.5} r={3} />
        <Circle cx={17.5} cy={15.5} r={3} />
      </>
    ),
    line: (
      <>
        <Circle cx={7.5} cy={17.5} r={3} />
        <Circle cx={17.5} cy={15.5} r={3} />
        <Path d="M10.5 17.5V5l10-2v12.5" />
        <Path d="M10.5 8.5l10-2" />
      </>
    ),
  },
  heart: {
    duo: <Path d="M12 20.5S3.5 15.5 3.5 9.3A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8.5 2.3C20.5 15.5 12 20.5 12 20.5Z" />,
    line: <Path d="M12 20.5S3.5 15.5 3.5 9.3A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8.5 2.3C20.5 15.5 12 20.5 12 20.5Z" />,
  },
  book: {
    duo: <Path d="M12 6.5C10 5 7 4.5 3.5 5v14c3.5-.5 6.5 0 8.5 1.5Z" />,
    line: (
      <>
        <Path d="M12 6.5C10 5 7 4.5 3.5 5v14c3.5-.5 6.5 0 8.5 1.5Z" />
        <Path d="M12 6.5C14 5 17 4.5 20.5 5v14c-3.5-.5-6.5 0-8.5 1.5Z" />
      </>
    ),
  },
  task: {
    duo: <Rect x={4} y={3.5} width={16} height={17} rx={4} />,
    line: (
      <>
        <Rect x={4} y={3.5} width={16} height={17} rx={4} />
        <Path d="m8.5 12 2.4 2.4 4.6-4.8" />
      </>
    ),
  },
} satisfies Record<string, Def>;

/** Menü ve arayüz ikonları (aynı çizim kuralları). */
const ui = {
  today: {
    duo: <Circle cx={12} cy={12} r={4.2} />,
    line: (
      <>
        <Circle cx={12} cy={12} r={4.2} />
        <Path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
      </>
    ),
  },
  check: {
    duo: <Rect x={4} y={3.5} width={16} height={17} rx={4} />,
    line: (
      <>
        <Rect x={4} y={3.5} width={16} height={17} rx={4} />
        <Path d="m8.5 12 2.4 2.4 4.6-4.8" />
      </>
    ),
  },
  jar: {
    duo: <Path d="M6 10h12v8.5a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3Z" />,
    line: (
      <>
        <Path d="M7.5 3h9v3.5h-9z" />
        <Path d="M7.5 6.5C5.6 7.3 5 8.5 5 10.5v8a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-8c0-2-.6-3.2-2.5-4" />
      </>
    ),
  },
  hive: {
    duo: <Path d="M12 2.8 19.5 7v8.6L12 20 4.5 15.6V7Z" />,
    line: (
      <>
        <Path d="M12 2.8 19.5 7v8.6L12 20 4.5 15.6V7Z" />
        <Circle cx={12} cy={10} r={2.2} />
        <Path d="M8.5 15.5c.8-1.6 2-2.4 3.5-2.4s2.7.8 3.5 2.4" />
      </>
    ),
  },
  social: {
    duo: (
      <>
        <Circle cx={9} cy={8} r={3.2} />
        <Circle cx={17} cy={10} r={2.4} />
      </>
    ),
    line: (
      <>
        <Circle cx={9} cy={8} r={3.2} />
        <Circle cx={17} cy={10} r={2.4} />
        <Path d="M3.5 19.5c.6-3.3 2.7-5.2 5.5-5.2s4.9 1.9 5.5 5.2" />
        <Path d="M16 15.2c2.4-.3 4.2 1.1 4.7 3.8" />
      </>
    ),
  },
  inbox: {
    duo: <Path d="M3.5 13.5h5l1.5 2.5h4l1.5-2.5h5V18a2.5 2.5 0 0 1-2.5 2.5h-12A2.5 2.5 0 0 1 3.5 18Z" />,
    line: (
      <>
        <Path d="M3.5 13.5 6 5.5A2 2 0 0 1 7.9 4h8.2A2 2 0 0 1 18 5.5l2.5 8V18a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 18Z" />
        <Path d="M3.5 13.5h5l1.5 2.5h4l1.5-2.5h5" />
      </>
    ),
  },
  cards: {
    duo: <Rect x={7} y={4} width={12} height={16} rx={2.5} transform="rotate(8 13 12)" />,
    line: (
      <>
        <Rect x={7} y={4} width={12} height={16} rx={2.5} transform="rotate(8 13 12)" />
        <Path d="M5.5 6.5 4 7a2 2 0 0 0-1.3 2.5l3.4 10.4" />
      </>
    ),
  },
  drop: {
    duo: <Path d="M12 3s-6 6.6-6 11a6 6 0 0 0 12 0c0-4.4-6-11-6-11Z" />,
    line: <Path d="M12 3s-6 6.6-6 11a6 6 0 0 0 12 0c0-4.4-6-11-6-11Z" />,
  },
} satisfies Record<string, Def>;

export type ChoreIconName = keyof typeof chores;
export type UiIconName = keyof typeof ui;
export const choreIconNames = Object.keys(chores).filter((k) => k !== 'task') as ChoreIconName[];

/** Eski Ionicons adlarıyla kaydedilmiş görevler için eşleme. */
const legacy: Record<string, ChoreIconName> = {
  'shirt-outline': 'laundry',
  'sparkles-outline': 'sweep',
  'bed-outline': 'bed',
  'trash-outline': 'trash',
  'cube-outline': 'toys',
  'leaf-outline': 'plant',
  'restaurant-outline': 'table',
  'water-outline': 'dishwasher',
  'checkbox-outline': 'task',
};

export function isChoreIcon(name: string): name is ChoreIconName {
  return name in chores;
}

function Draw({ def, size, color, duo }: { def: Def; size: number; color: string; duo: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <G fill={duo} stroke="none" opacity={0.9}>
        {def.duo}
      </G>
      <G fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        {def.line}
      </G>
    </Svg>
  );
}

export function ChoreIcon({ name, size = 24, color, duo }: { name: string; size?: number; color?: string; duo?: string }) {
  const c = useTheme();
  const key: ChoreIconName = isChoreIcon(name) ? name : (legacy[name] ?? 'task');
  return <Draw def={chores[key]} size={size} color={color ?? c.text} duo={duo ?? c.honey} />;
}

export function UiIcon({ name, size = 24, color, duo }: { name: UiIconName; size?: number; color?: string; duo?: string }) {
  const c = useTheme();
  return <Draw def={ui[name]} size={size} color={color ?? c.text} duo={duo ?? c.honey} />;
}
