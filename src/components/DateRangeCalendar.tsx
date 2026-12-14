import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

type DateRange = { start_date: string; end_date: string };

type DateRangeCalendarProps = {
  startDate: string;
  endDate: string;
  onChange: (startDate: string, endDate: string) => void;
  disabledRanges?: DateRange[];
  minimumDate?: string;
  maximumDate?: string;
};

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function toDate(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function toIsoDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function monthLabel(date: Date) {
  return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

export function DateRangeCalendar({
  startDate,
  endDate,
  onChange,
  disabledRanges = [],
  minimumDate = toIsoDate(new Date()),
  maximumDate,
}: DateRangeCalendarProps) {
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const selected = startDate ? toDate(startDate) : new Date();
    return new Date(selected.getFullYear(), selected.getMonth(), 1);
  });
  const days = useMemo(() => {
    const firstWeekday = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1).getDay();
    const dayCount = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 0).getDate();
    return [
      ...Array.from({ length: firstWeekday }, () => null),
      ...Array.from({ length: dayCount }, (_, index) => toIsoDate(new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), index + 1))),
    ];
  }, [visibleMonth]);
  const rows = useMemo(() => {
    const result: (string | null)[][] = [];
    for (let index = 0; index < days.length; index += 7) result.push(days.slice(index, index + 7));
    return result;
  }, [days]);
  const minMonth = new Date(toDate(minimumDate).getFullYear(), toDate(minimumDate).getMonth(), 1);
  const maxMonth = maximumDate ? new Date(toDate(maximumDate).getFullYear(), toDate(maximumDate).getMonth(), 1) : null;
  const canGoBack = visibleMonth > minMonth;
  const canGoForward = !maxMonth || visibleMonth < maxMonth;

  const isDisabled = (date: string) => date < minimumDate
    || (!!maximumDate && date > maximumDate)
    || disabledRanges.some((range) => date >= range.start_date && date <= range.end_date);

  const selectDate = (date: string) => {
    if (isDisabled(date)) return;
    if (!startDate || endDate || date < startDate) {
      onChange(date, '');
      return;
    }
    const crossesDisabledRange = disabledRanges.some((range) => range.start_date <= date && range.end_date >= startDate);
    if (crossesDisabledRange) return;
    onChange(startDate, date);
  };

  return (
    <View className="rounded-2xl border border-slate-200 bg-white p-3">
      <View className="mb-3 flex-row items-center justify-between">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          disabled={!canGoBack}
          onPress={() => setVisibleMonth((month) => new Date(month.getFullYear(), month.getMonth() - 1, 1))}
          className={`h-9 w-9 items-center justify-center rounded-full ${canGoBack ? 'bg-slate-100' : 'bg-slate-50'}`}
        >
          <Text className={`text-lg font-bold ${canGoBack ? 'text-slate-700' : 'text-slate-300'}`}>‹</Text>
        </Pressable>
        <Text className="text-sm font-extrabold text-slate-900">{monthLabel(visibleMonth)}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next month"
          disabled={!canGoForward}
          onPress={() => setVisibleMonth((month) => new Date(month.getFullYear(), month.getMonth() + 1, 1))}
          className={`h-9 w-9 items-center justify-center rounded-full ${canGoForward ? 'bg-slate-100' : 'bg-slate-50'}`}
        >
          <Text className={`text-lg font-bold ${canGoForward ? 'text-slate-700' : 'text-slate-300'}`}>›</Text>
        </Pressable>
      </View>
      <View className="mb-1 flex-row">
        {WEEKDAYS.map((day, index) => <Text key={`${day}-${index}`} className="flex-1 py-2 text-center text-[11px] font-bold text-slate-400">{day}</Text>)}
      </View>
      {rows.map((week, rowIndex) => (
        <View key={`week-${rowIndex}`} className="flex-row">
          {week.map((date, dayIndex) => {
            if (!date) return <View key={`blank-${rowIndex}-${dayIndex}`} className="m-0.5 flex-1 aspect-square" />;
            const disabled = isDisabled(date);
            const selected = date === startDate || date === endDate;
            const inRange = !!startDate && !!endDate && date > startDate && date < endDate;
            return (
              <Pressable
                key={date}
                accessibilityRole="button"
                accessibilityLabel={`${date}${disabled ? ', unavailable' : ''}`}
                accessibilityState={{ disabled, selected }}
                disabled={disabled}
                onPress={() => selectDate(date)}
                className={`m-0.5 flex-1 aspect-square items-center justify-center rounded-full ${selected ? 'bg-sky-500' : inRange ? 'bg-sky-50' : disabled ? 'bg-slate-100' : 'bg-white'}`}
              >
                <Text className={`text-xs font-semibold ${selected ? 'text-white' : disabled ? 'text-slate-300 line-through' : 'text-slate-700'}`}>{Number(date.slice(-2))}</Text>
              </Pressable>
            );
          })}
        </View>
      ))}
      <Text className="mt-2 text-center text-[11px] text-slate-500">Choose a pick-up date, then a return date.</Text>
    </View>
  );
}
