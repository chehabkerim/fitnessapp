// Body weight charts: daily weigh-ins as small dots, the 7-day average as the one accent line. Same drawing
// rules as the Progress charts (react-native-svg + d3, sized from the container, values also listed as text).
import { scaleLinear, scaleTime } from 'd3-scale';
import { line } from 'd3-shape';
import { useState } from 'react';
import { StyleSheet, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';

import { Text } from '@/components';
import { parseLocalDate } from '@/lib/dates';
import type { Units } from '@/lib/domain';
import { formatLongDate, formatMonth, formatShortDate } from '@/lib/format';
import { fromKg } from '@/lib/units';
import { bodyWeightValue, formatBodyWeight, type TrendPoint } from '@/lib/weight';
import { fonts, space, useTheme } from '@/theme';

function useWidth() {
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width));
  return { width, onLayout };
}

const time = (date: string) => parseLocalDate(date).getTime();

/** The weight chart with a tap readout (latest weigh-in by default). */
export function WeightChart({ points, units, height = 210 }: { points: TrendPoint[]; units: Units; height?: number }) {
  const { c } = useTheme();
  const { width, onLayout } = useWidth();
  const [selected, setSelected] = useState<number | null>(null);
  const index = selected != null && selected < points.length ? selected : points.length - 1;
  const point = points[index];
  if (!point) return null;

  const pad = { l: 38, r: 12, t: 12, b: 26 };
  const values = points.flatMap((p) => [fromKg(p.kg, units), fromKg(p.avg, units)]);
  const y = scaleLinear()
    .domain([Math.min(...values), Math.max(...values)])
    .nice(4)
    .range([height - pad.b, pad.t]);
  if (y.domain()[0] === y.domain()[1]) y.domain([y.domain()[0]! - 1, y.domain()[1]! + 1]);
  const first = time(points[0]!.date);
  const last = time(points[points.length - 1]!.date);
  const x = scaleTime()
    .domain([new Date(first), new Date(last === first ? first + 86_400_000 : last)])
    .range([pad.l, Math.max(pad.l + 1, width - pad.r)]);
  const px = (p: TrendPoint) => (points.length === 1 ? (pad.l + width - pad.r) / 2 : x(new Date(time(p.date))));
  const avgPath = line<TrendPoint>()
    .x(px)
    .y((p) => y(fromKg(p.avg, units)));
  const spanDays = (last - first) / 86_400_000;
  const xTicks = points.length > 1 ? x.ticks(width < 360 ? 3 : 4) : [];

  const pick = (e: GestureResponderEvent) => {
    const at = e.nativeEvent.locationX;
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(px(p) - at) < Math.abs(px(points[best]!) - at)) best = i;
    });
    setSelected(best);
  };

  const summary = `Body weight from ${formatLongDate(points[0]!.date)} to ${formatLongDate(points[points.length - 1]!.date)}: ${points.length} weigh-in${points.length === 1 ? '' : 's'}, 7-day average from ${formatBodyWeight(points[0]!.avg, units)} to ${formatBodyWeight(points[points.length - 1]!.avg, units)}.`;

  return (
    <View>
      <View style={styles.readout} accessibilityLiveRegion="polite">
        <Text variant="value" numeric>
          {formatBodyWeight(point.kg, units)}
        </Text>
        <Text variant="caption" color="muted" numeric style={styles.flex} numberOfLines={1}>
          {formatLongDate(point.date)} · 7-day avg {formatBodyWeight(point.avg, units)}
        </Text>
      </View>
      <View onLayout={onLayout} style={{ height }} accessible accessibilityRole="image" accessibilityLabel={summary}>
        {width > 0 && (
          <Svg width={width} height={height}>
            {y.ticks(4).map((t) => (
              <G key={t}>
                <Line x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} stroke={c.line} strokeWidth={1} />
                <SvgText x={pad.l - 6} y={y(t) + 4} fill={c.muted} fontSize={12} fontFamily={fonts.cond700} textAnchor="end">
                  {t}
                </SvgText>
              </G>
            ))}
            {xTicks.map((t) => (
              <SvgText key={t.getTime()} x={x(t)} y={height - 6} fill={c.muted} fontSize={12} fontFamily={fonts.body} textAnchor="middle">
                {spanDays > 75 ? formatMonth(`${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`) : formatShortDate(t.getTime())}
              </SvgText>
            ))}
            {selected != null && <Line x1={px(point)} x2={px(point)} y1={pad.t} y2={height - pad.b} stroke={c.outline} strokeWidth={1} />}
            {/* Daily weigh-ins: quiet dots. The trend is the line. */}
            {points.map((p) => (
              <Circle key={p.date} cx={px(p)} cy={y(fromKg(p.kg, units))} r={points.length > 120 ? 1.6 : 2.4} fill={c.muted} opacity={0.75} />
            ))}
            {points.length > 1 && <Path d={avgPath(points) ?? ''} stroke={c.accent} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />}
            <Circle cx={px(point)} cy={y(fromKg(point.kg, units))} r={6} fill={c.surface} />
            <Circle cx={px(point)} cy={y(fromKg(point.kg, units))} r={4} fill={c.ink} />
          </Svg>
        )}
        {width > 0 && (
          <View
            style={StyleSheet.absoluteFill}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderTerminationRequest={() => true}
            onResponderGrant={pick}
            onResponderMove={pick}
            accessible={false}
            importantForAccessibility="no-hide-descendants"
          />
        )}
      </View>
      <View style={styles.legend} accessible={false} importantForAccessibility="no-hide-descendants">
        <View style={[styles.dot, { backgroundColor: c.muted }]} />
        <Text variant="caption" color="muted">
          Weigh-in
        </Text>
        <View style={[styles.dash, { backgroundColor: c.accent }]} />
        <Text variant="caption" color="muted">
          7-day average
        </Text>
      </View>
    </View>
  );
}

/** A small trend line for tiles (decorative: the numbers sit next to it). */
export function Sparkline({ points, units, height = 36 }: { points: TrendPoint[]; units: Units; height?: number }) {
  const { c } = useTheme();
  const { width, onLayout } = useWidth();
  const vals = points.map((p) => bodyWeightValue(p.avg, units));
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const span = hi - lo || 1;
  const n = points.length;
  const d =
    width > 0 && n > 1
      ? vals.map((v, i) => `${i ? 'L' : 'M'}${((i / (n - 1)) * (width - 4) + 2).toFixed(1)},${(2 + (1 - (v - lo) / span) * (height - 4)).toFixed(1)}`).join(' ')
      : '';
  return (
    <View onLayout={onLayout} style={{ height }} accessible={false} importantForAccessibility="no-hide-descendants">
      {d ? (
        <Svg width={width} height={height}>
          <Path d={d} stroke={c.accent} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        </Svg>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  readout: { flexDirection: 'row', alignItems: 'baseline', gap: space.xs, marginBottom: space.xs },
  flex: { flex: 1 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.xs },
  dot: { width: 6, height: 6, borderRadius: 3 },
  dash: { width: 14, height: 2, borderRadius: 1, marginLeft: space.sm },
});
