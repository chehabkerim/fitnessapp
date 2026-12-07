// Progress charts: react-native-svg drawn with d3-scale / d3-shape, scheme colours only (one accent; text in
// text tokens). Each chart sizes from its container (onLayout) and stays readable at ~375px. Values a chart
// shows on tap are also in the stats rows and the table below, so nothing depends on tapping.
import { scaleBand, scaleLinear, scaleTime } from 'd3-scale';
import { line } from 'd3-shape';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { Text } from '@/components';
import type { Units } from '@/lib/domain';
import { formatLongDate, formatMonth, formatShortDate } from '@/lib/format';
import { formatGain, formatProgressWeight, type LiftPoint, type LiftStats, type MonthRollup } from '@/lib/progress';
import { fromKg, unitLabel } from '@/lib/units';
import { fonts, radius, space, useTheme } from '@/theme';

const RING = 2; // surface ring around markers
const BAR_MAX = 24;
const BAR_END = 4; // rounded data end

function useWidth() {
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width));
  return { width, onLayout };
}

/** Touch, click or drag anywhere on the plot: reports the x position (nearest point is picked by the chart). */
function HitLayer({ onX }: { onX: (x: number) => void }) {
  const at = (e: GestureResponderEvent) => onX(e.nativeEvent.locationX);
  return (
    <View
      style={StyleSheet.absoluteFill}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => true}
      onResponderGrant={at}
      onResponderMove={at}
      // The chart's values are all in the stats and the table: the plot itself is one image to assistive tech.
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    />
  );
}

/** The readout row above a chart: the value leads, the context follows. */
function Readout({ tag, value, detail }: { tag?: string; value: ReactNode; detail: string }) {
  return (
    <View style={styles.readout} accessibilityLiveRegion="polite">
      {tag ? (
        <Text variant="overline" color="accentText">
          {tag}
        </Text>
      ) : null}
      <Text variant="value" numeric>
        {value}
      </Text>
      <Text variant="caption" color="muted" numeric style={styles.flex} numberOfLines={1}>
        {detail}
      </Text>
    </View>
  );
}

// ── Lift progression ─────────────────────────────────────────────────────────────────────────────────

const weightText = (kg: number, units: Units, each: boolean) => `${formatProgressWeight(kg, units)} ${unitLabel(units)}${each ? ' each' : ''}`;

/** Working weight over time: one line per series (a setup change breaks the line), best point highlighted. */
export function LiftChart({ lift, units, height = 196 }: { lift: LiftStats; units: Units; height?: number }) {
  const { c } = useTheme();
  const { width, onLayout } = useWidth();
  const [selected, setSelected] = useState<number | null>(null);
  const pts = lift.points;
  const each = lift.exercise.loadMode === 'per_dumbbell';
  const bestIndex = pts.indexOf(lift.best);
  const index = selected != null && selected < pts.length ? selected : bestIndex;
  const point = pts[index]!;

  const pad = { l: 34, r: 14, t: 14, b: 26 };
  const ys = pts.map((p) => fromKg(p.weightKg, units));
  const y = scaleLinear()
    .domain([Math.min(...ys), Math.max(...ys)])
    .nice(4)
    .range([height - pad.b, pad.t]);
  if (y.domain()[0] === y.domain()[1]) y.domain([y.domain()[0]! * 0.9, y.domain()[1]! * 1.1 || 1]);
  const first = pts[0]!.startedAt;
  const last = pts[pts.length - 1]!.startedAt;
  const x = scaleTime()
    .domain([new Date(first), new Date(last === first ? first + 86_400_000 : last)])
    .range([pad.l, Math.max(pad.l + 1, width - pad.r)]);
  const px = (p: LiftPoint) => (pts.length === 1 ? (pad.l + width - pad.r) / 2 : x(new Date(p.startedAt)));
  const py = (p: LiftPoint) => y(fromKg(p.weightKg, units));
  const path = line<LiftPoint>().x(px).y(py);
  const series = [...new Set(pts.map((p) => p.series))].map((s) => pts.filter((p) => p.series === s));
  const spanDays = (last - first) / 86_400_000;
  const xTicks = x.ticks(width < 360 ? 3 : 4);

  const pick = (xPos: number) => {
    let best = 0;
    pts.forEach((p, i) => {
      if (Math.abs(px(p) - xPos) < Math.abs(px(pts[best]!) - xPos)) best = i;
    });
    setSelected(best);
  };

  const tag = index === bestIndex ? 'Best' : index === pts.length - 1 ? 'Last' : undefined;
  const summary = `Working weight for ${lift.exercise.name}: ${weightText(lift.start.weightKg, units, each)} on ${formatLongDate(lift.start.date)}, best ${weightText(lift.best.weightKg, units, each)} on ${formatLongDate(lift.best.date)}, last ${weightText(lift.last.weightKg, units, each)} on ${formatLongDate(lift.last.date)}.`;

  return (
    <View>
      <Readout tag={tag} value={`${weightText(point.weightKg, units, each)}${point.reps ? ` × ${point.reps}` : ''}`} detail={formatLongDate(point.date)} />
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
            {pts.length > 1 &&
              xTicks.map((t) => (
                <SvgText key={t.getTime()} x={x(t)} y={height - 6} fill={c.muted} fontSize={12} fontFamily={fonts.body} textAnchor="middle">
                  {spanDays > 75 ? formatMonth(`${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`) : formatShortDate(t.getTime())}
                </SvgText>
              ))}
            {selected != null && <Line x1={px(point)} x2={px(point)} y1={pad.t} y2={height - pad.b} stroke={c.outline} strokeWidth={1} />}
            {series.map((s, i) => (s.length > 1 ? <Path key={i} d={path(s) ?? ''} stroke={c.accent} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" /> : null))}
            {series.map((s, i) => (s.length === 1 ? <Circle key={`solo${i}`} cx={px(s[0]!)} cy={py(s[0]!)} r={3} fill={c.accent} /> : null))}
            {/* Best: a larger accent marker with a surface ring, and its value as the one direct label. */}
            <Circle cx={px(lift.best)} cy={py(lift.best)} r={5 + RING} fill={c.surface} />
            <Circle cx={px(lift.best)} cy={py(lift.best)} r={5} fill={c.accent} />
            <SvgText
              x={Math.min(Math.max(px(lift.best), pad.l + 16), width - pad.r - 16)}
              y={Math.max(py(lift.best) - 12, 11)}
              fill={c.ink}
              fontSize={13}
              fontFamily={fonts.cond700}
              textAnchor="middle"
            >
              {formatProgressWeight(lift.best.weightKg, units)}
            </SvgText>
            {index !== bestIndex && (
              <>
                <Circle cx={px(point)} cy={py(point)} r={4 + RING} fill={c.surface} />
                <Circle cx={px(point)} cy={py(point)} r={4} fill={c.ink} />
              </>
            )}
          </Svg>
        )}
        {width > 0 && <HitLayer onX={pick} />}
      </View>
    </View>
  );
}

// ── Gains ────────────────────────────────────────────────────────────────────────────────────────────

/** Horizontal bars, one per lift, sorted by gain; the percentage sits at the bar end. */
export function GainBars({ lifts }: { lifts: LiftStats[] }) {
  const { c } = useTheme();
  const { width, onLayout } = useWidth();
  const labelSpace = 52;
  const max = Math.max(...lifts.map((l) => l.gain), 0.01);
  const w = scaleLinear().domain([0, max]).range([0, Math.max(0, width - labelSpace)]);
  return (
    <View onLayout={onLayout} style={styles.gainList}>
      {width > 0 &&
        lifts.map((l) => {
          const barW = Math.max(0, w(Math.max(0, l.gain)));
          return (
            <View key={l.exercise.id} style={styles.gainRow} accessible accessibilityLabel={`${l.exercise.name}, up ${formatGain(l.gain)}`}>
              <Text variant="label" color="listText" numberOfLines={1}>
                {l.exercise.name}
              </Text>
              <View style={styles.gainBarLine}>
                {barW >= 1 ? (
                  <View style={{ width: barW, height: 12, backgroundColor: c.accent, borderTopRightRadius: BAR_END, borderBottomRightRadius: BAR_END }} />
                ) : null}
                <Text style={[styles.gainValue, { color: c.ink }]} numeric>
                  {formatGain(l.gain)}
                </Text>
              </View>
            </View>
          );
        })}
    </View>
  );
}

// ── Months ───────────────────────────────────────────────────────────────────────────────────────────

/** A column path with a rounded data end (top) and a square base. */
function columnPath(x0: number, y0: number, w: number, h: number) {
  const r = Math.min(BAR_END, w / 2, h);
  return `M${x0},${y0 + h} V${y0 + r} Q${x0},${y0} ${x0 + r},${y0} H${x0 + w - r} Q${x0 + w},${y0} ${x0 + w},${y0 + r} V${y0 + h} Z`;
}

/** Small column chart, one column per month (the last 12). Tap a column to read it; the latest month is shown first. */
export function MonthBars({ months, value, noun, height = 132 }: { months: MonthRollup[]; value: (m: MonthRollup) => number; noun: [string, string]; height?: number }) {
  const { c } = useTheme();
  const { width, onLayout } = useWidth();
  const shown = months.slice(-12);
  const [selected, setSelected] = useState<number | null>(null);
  const index = selected != null && selected < shown.length ? selected : shown.length - 1;
  const pad = { l: 4, r: 4, t: 18, b: 22 };
  const x = scaleBand<string>()
    .domain(shown.map((m) => m.month))
    .range([pad.l, Math.max(pad.l + 1, width - pad.r)])
    .paddingInner(0.25)
    .paddingOuter(0.1);
  const values = shown.map(value);
  const max = Math.max(...values, 1);
  const y = scaleLinear().domain([0, max]).range([height - pad.b, pad.t]);
  const barW = Math.min(BAR_MAX, x.bandwidth());
  const maxIndex = values.indexOf(Math.max(...values));
  const m = shown[index];
  const n = values[index] ?? 0;
  const multiYear = new Set(shown.map((s) => s.month.slice(0, 4))).size > 1;
  const summary = shown.map((s, i) => `${formatMonth(s.month, true)}: ${values[i]}`).join(', ');

  if (!m) return null;
  return (
    <View>
      <Readout value={`${n} ${n === 1 ? noun[0] : noun[1]}`} detail={formatMonth(m.month, true)} />
      <View onLayout={onLayout} style={{ height }} accessible accessibilityRole="image" accessibilityLabel={`${noun[1]} per month. ${summary}`}>
        {width > 0 && (
          <Svg width={width} height={height}>
            <Line x1={pad.l} x2={width - pad.r} y1={height - pad.b} y2={height - pad.b} stroke={c.line} strokeWidth={1} />
            {shown.map((s, i) => {
              const v = values[i]!;
              const cx = x(s.month)! + x.bandwidth() / 2;
              const top = y(v);
              const h = height - pad.b - top;
              const active = i === index;
              const label = active || i === maxIndex;
              return (
                <G key={s.month}>
                  {active && <Rect x={x(s.month)!} y={pad.t - 4} width={x.bandwidth()} height={height - pad.b - pad.t + 4} rx={radius.sm / 2} fill={c.raised} />}
                  {v > 0 && <Path d={columnPath(cx - barW / 2, top, barW, h)} fill={c.accent} />}
                  {label && v > 0 && (
                    <SvgText x={cx} y={top - 5} fill={c.ink} fontSize={12} fontFamily={fonts.cond700} textAnchor="middle">
                      {v}
                    </SvgText>
                  )}
                  <SvgText x={cx} y={height - 6} fill={active ? c.ink : c.muted} fontSize={11} fontFamily={fonts.body} textAnchor="middle">
                    {multiYear && s.month.endsWith('-01') ? `’${s.month.slice(2, 4)}` : formatMonth(s.month).slice(0, x.bandwidth() < 18 ? 1 : 3)}
                  </SvgText>
                </G>
              );
            })}
          </Svg>
        )}
        {width > 0 && (
          <HitLayer
            onX={(xPos) => {
              const step = x.step();
              const i = Math.floor((xPos - x(shown[0]!.month)! + (step - x.bandwidth()) / 2) / step);
              setSelected(Math.max(0, Math.min(shown.length - 1, i)));
            }}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  readout: { flexDirection: 'row', alignItems: 'baseline', gap: space.xs, minHeight: 28, marginBottom: space.xs },
  gainList: { gap: space.sm },
  gainRow: { minHeight: 44, justifyContent: 'center', gap: 4 },
  gainBarLine: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  gainValue: { fontFamily: fonts.cond700, fontSize: 16, lineHeight: 18 },
});
