import { Fragment } from 'react';
import { useWindowDimensions } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { activePalette as p } from '@/utils/activePalette';

const SERIES_COLORS = [p.primary, '#55B7FF', '#5DE39A', '#FF9B72', '#B58CFF', '#FFD166'];

export function EditionComparisonChart({ editions }: { editions: { run: number; progress: number }[] }) {
  const { width } = useWindowDimensions();
  const chartWidth = Math.max(280, width - 72);
  const height = 160;
  const pad = 18;
  const baseY = height - 26;
  const barSpace = (chartWidth - pad * 2) / Math.max(editions.length, 1);
  const barWidth = Math.max(10, Math.min(30, barSpace * 0.55));

  return (
    <Svg width={chartWidth} height={height}>
      <Line x1={pad} y1={baseY} x2={chartWidth - pad} y2={baseY} stroke={p.border} strokeWidth={1} />
      <Line x1={pad} y1={baseY - 100} x2={chartWidth - pad} y2={baseY - 100} stroke={p.borderLight} strokeWidth={1} strokeDasharray="4 4" />
      <SvgText x={paddingRight(chartWidth)} y={baseY - 104} fill={p.textMuted} fontSize={8} textAnchor="end">100 %</SvgText>
      {editions.map((edition, index) => {
        const value = Math.max(0, Math.min(100, edition.progress));
        const h = (value / 100) * 100;
        const x = pad + barSpace * index + (barSpace - barWidth) / 2;
        return (
          <Fragment key={`${edition.run}-${index}`}>
            <Rect x={x} y={baseY - h} width={barWidth} height={Math.max(2, h)} rx={4} fill={SERIES_COLORS[index % SERIES_COLORS.length]} opacity={0.9} />
            <SvgText x={x + barWidth / 2} y={baseY + 13} fill={p.textMuted} fontSize={8} textAnchor="middle">#{edition.run}</SvgText>
            <SvgText x={x + barWidth / 2} y={baseY - h - 4} fill={p.textSecondary} fontSize={7} textAnchor="middle">{value}%</SvgText>
          </Fragment>
        );
      })}
    </Svg>
  );
}

function paddingRight(width: number) {
  return width - 18;
}

export function EditionTrendChart({ series }: { series: { label: string; points: { x: number; y: number }[] }[] }) {
  const { width } = useWindowDimensions();
  const chartWidth = Math.max(280, width - 72);
  const height = 180;
  const pad = 24;
  const bottom = height - 26;
  const maxX = Math.max(1, ...series.flatMap((item) => item.points.map((point) => point.x)));
  const x = (value: number) => pad + (value / maxX) * (chartWidth - pad * 2);
  const y = (value: number) => bottom - (Math.max(0, Math.min(100, value)) / 100) * (bottom - 18);

  return (
    <Svg width={chartWidth} height={height}>
      {[0, 50, 100].map((value) => (
        <Line key={value} x1={pad} y1={y(value)} x2={chartWidth - pad} y2={y(value)} stroke={p.borderLight} strokeWidth={1} />
      ))}
      {series.map((item, index) => {
        if (!item.points.length) return null;
        const path = item.points.map((point, pointIndex) => `${pointIndex ? 'L' : 'M'} ${x(point.x)} ${y(point.y)}`).join(' ');
        return (
          <Fragment key={`${item.label}-${index}`}>
            <Path d={path} fill="none" stroke={SERIES_COLORS[index % SERIES_COLORS.length]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {item.points.map((point, pointIndex) => (
              <Circle key={`${point.x}-${pointIndex}`} cx={x(point.x)} cy={y(point.y)} r={2} fill={SERIES_COLORS[index % SERIES_COLORS.length]} />
            ))}
          </Fragment>
        );
      })}
      <SvgText x={pad} y={height - 8} fill={p.textMuted} fontSize={8}>Début</SvgText>
      <SvgText x={chartWidth - pad} y={height - 8} fill={p.textMuted} fontSize={8} textAnchor="end">Jour {maxX}</SvgText>
    </Svg>
  );
}
