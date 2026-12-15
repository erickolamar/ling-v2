import { useWindowDimensions } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { activePalette as p } from '@/utils/activePalette';

export type ChartPoint = { date: string; value: number };

type Props = {
  points: ChartPoint[];
  target?: number;
  unit: string;
  variant?: 'line' | 'bar' | 'step';
};

function shortDate(value: string) {
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
}

export function PrimaryValueChart({ points, target, unit, variant = 'line' }: Props) {
  const { width } = useWindowDimensions();
  const chartWidth = Math.max(260, width - 64);
  const height = 190;
  const padX = 22;
  const padTop = 18;
  const padBottom = 28;
  const usableWidth = chartWidth - padX * 2;
  const usableHeight = height - padTop - padBottom;

  if (!points.length) {
    return (
      <Svg width={chartWidth} height={height}>
        <Line x1={padX} y1={height - padBottom} x2={chartWidth - padX} y2={height - padBottom} stroke={p.border} strokeWidth={1} />
        <SvgText x={chartWidth / 2} y={height / 2} fill={p.textMuted} fontSize={10} textAnchor="middle">
          Aucune donnée sur la période
        </SvgText>
      </Svg>
    );
  }

  const maxValue = Math.max(1, ...points.map((point) => point.value), target ?? 0) * 1.12;
  const x = (index: number) => points.length === 1
    ? padX + usableWidth / 2
    : padX + (index / (points.length - 1)) * usableWidth;
  const y = (value: number) => padTop + usableHeight - (Math.max(0, value) / maxValue) * usableHeight;
  const linePath = points.map((point, index) => `${index ? 'L' : 'M'} ${x(index)} ${y(point.value)}`).join(' ');
  const stepPath = points.map((point, index) => {
    if (!index) return `M ${x(index)} ${y(point.value)}`;
    const previous = points[index - 1];
    return `L ${x(index)} ${y(previous.value)} L ${x(index)} ${y(point.value)}`;
  }).join(' ');
  const barWidth = Math.max(6, Math.min(26, usableWidth / Math.max(points.length, 1) * 0.56));

  return (
    <Svg width={chartWidth} height={height}>
      {[0, 0.5, 1].map((ratio) => {
        const yLine = padTop + usableHeight * ratio;
        return (
          <Line
            key={ratio}
            x1={padX}
            y1={yLine}
            x2={chartWidth - padX}
            y2={yLine}
            stroke={p.borderLight}
            strokeWidth={1}
          />
        );
      })}

      {target && target > 0 ? (
        <>
          <Line
            x1={padX}
            y1={y(target)}
            x2={chartWidth - padX}
            y2={y(target)}
            stroke={p.primary}
            strokeWidth={1.2}
            strokeDasharray="5 4"
            opacity={0.8}
          />
          <SvgText x={chartWidth - padX} y={y(target) - 5} fill={p.primary} fontSize={8} textAnchor="end">
            Objectif
          </SvgText>
        </>
      ) : null}

      {variant === 'bar' ? points.map((point, index) => (
        <Rect
          key={`${point.date}-${index}`}
          x={x(index) - barWidth / 2}
          y={y(point.value)}
          width={barWidth}
          height={Math.max(2, height - padBottom - y(point.value))}
          rx={3}
          fill={index === points.length - 1 ? p.primary : p.surfaceElevated}
          opacity={index === points.length - 1 ? 1 : 0.85}
        />
      )) : (
        <Path
          d={variant === 'step' ? stepPath : linePath}
          fill="none"
          stroke={p.primary}
          strokeWidth={2.2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      )}

      {points.map((point, index) => (
        <Circle
          key={`dot-${point.date}-${index}`}
          cx={x(index)}
          cy={y(point.value)}
          r={index === points.length - 1 ? 4 : 2.5}
          fill={p.primary}
          stroke={p.background}
          strokeWidth={index === points.length - 1 ? 2 : 1}
        />
      ))}

      <SvgText x={padX} y={height - 9} fill={p.textMuted} fontSize={8}>{shortDate(points[0].date)}</SvgText>
      {points.length > 1 ? (
        <SvgText x={chartWidth - padX} y={height - 9} fill={p.textMuted} fontSize={8} textAnchor="end">
          {shortDate(points[points.length - 1].date)}
        </SvgText>
      ) : null}
      <SvgText x={padX} y={11} fill={p.textMuted} fontSize={8}>{unit}</SvgText>
    </Svg>
  );
}
