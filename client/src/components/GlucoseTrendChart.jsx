import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatAverage, formatDisplayDate } from '../utils/dateUtils';

function formatShortDate(dateString) {
  if (!dateString) return '';
  const [year, month, day] = dateString.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
  }).format(date);
}

function CustomTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const point = payload[0].payload;
  return (
    <div className="rounded-lg border border-ink/15 bg-white px-3 py-2 text-xs shadow-sm">
      <p className="font-semibold text-ink">{formatDisplayDate(point.date)}</p>
      {point.average !== null ? (
        <>
          <p className="mt-1 text-primary tabular-nums">
            Daily avg: <span className="font-semibold">{formatAverage(point.average)} mg/dL</span>
          </p>
          <p className="text-ink/60">
            {point.count} reading{point.count === 1 ? '' : 's'}
          </p>
        </>
      ) : (
        <p className="mt-1 text-ink/60">No readings recorded</p>
      )}
    </div>
  );
}

function GlucoseTrendChart({ data, title = 'Daily average glucose trend' }) {
  if (!Array.isArray(data) || data.length === 0) {
    return null;
  }

  const recordedDays = data.filter((point) => point.average !== null);
  if (recordedDays.length === 0) {
    return null;
  }

  return (
    <section
      aria-label={title}
      className="rounded-xl border border-ink/10 bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="mb-4">
        <h2 className="text-base font-semibold text-ink">{title}</h2>
        <p className="mt-0.5 text-xs text-ink/60">
          Daily average in mg/dL across recorded readings. Gaps indicate dates with no readings.
        </p>
      </div>

      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
            <CartesianGrid stroke="#E8F3EE" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={formatShortDate}
              tick={{ fill: '#172B26', fontSize: 11, opacity: 0.7 }}
              tickLine={false}
              axisLine={{ stroke: '#172B26', strokeOpacity: 0.15 }}
              minTickGap={24}
            />
            <YAxis
              tick={{ fill: '#172B26', fontSize: 11, opacity: 0.7 }}
              tickLine={false}
              axisLine={false}
              width={48}
              domain={['auto', 'auto']}
              unit=" "
            />
            <Tooltip content={<CustomTooltip />} />
            <Line
              type="monotone"
              dataKey="average"
              name="Daily average (mg/dL)"
              stroke="#176B5B"
              strokeWidth={2}
              connectNulls={false}
              dot={{ r: 3.5, fill: '#176B5B', stroke: '#FFFFFF', strokeWidth: 1.5 }}
              activeDot={{ r: 5.5, fill: '#D97757', stroke: '#FFFFFF', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

export default GlucoseTrendChart;
