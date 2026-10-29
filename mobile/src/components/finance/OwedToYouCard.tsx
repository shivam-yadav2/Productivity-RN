import React, { useMemo } from 'react';
import { View, Text, useColorScheme } from 'react-native';
import { Users } from 'lucide-react-native';
import { useDatabaseTables } from '../../context/DatabaseContext';
import type { TableName } from '../../database/db';
import { getPeopleWhoOwe, getTotalOwedMinor } from '../../services/splitService';
import { formatCurrency } from '../../utils/currency';
import { ink, accent } from '../../utils/theme';

/** Every table this component reads, directly or through the services it calls. */
const TABLES: TableName[] = ['transactions', 'settings'];

/**
 * Money other people owe, rolled up per person across every split bill.
 *
 * Hidden entirely when nobody owes anything — an empty "₹0 owed" card is noise on a
 * screen that is already a stack of summaries.
 */
export const OwedToYouCard: React.FC = () => {
  const db = useDatabaseTables(TABLES);
  const isDark = useColorScheme() === 'dark';
  const currency = db.settings.currency || 'INR';

  const people = useMemo(
    () => getPeopleWhoOwe(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db.transactions]
  );
  const total = useMemo(
    () => getTotalOwedMinor(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db.transactions]
  );

  if (people.length === 0) return null;

  const cardBg = isDark ? accent.blue.deep : accent.blue.bg;
  const textColor = isDark ? '#FFFFFF' : accent.blue.deep;
  const mutedColor = isDark ? '#FFFFFFB3' : `${accent.blue.deep}B3`;

  return (
    <View
      className="p-5 rounded-3xl flex-col gap-3 border"
      style={{ backgroundColor: cardBg, borderColor: `${accent.blue.base}40` }}
    >
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
          <Users size={16} color={textColor} />
          <Text className="text-xs font-bold uppercase tracking-wider" style={{ color: textColor }}>
            Owed to you
          </Text>
        </View>
        <Text className="font-jakarta-extrabold text-base" style={{ color: textColor }}>
          {formatCurrency(total, currency, { showDecimals: false })}
        </Text>
      </View>

      <View className="flex-col gap-2">
        {people.slice(0, 5).map((person) => (
          <View key={person.personId} className="flex-row items-center justify-between">
            <Text numberOfLines={1} className="text-xs font-medium flex-1 pr-2" style={{ color: textColor }}>
              {person.name}
            </Text>
            <View className="flex-row items-center gap-2 shrink-0">
              <Text className="text-[11px]" style={{ color: mutedColor }}>
                {person.billCount} {person.billCount === 1 ? 'bill' : 'bills'}
              </Text>
              <Text className="font-mono text-[11px] font-bold" style={{ color: textColor }}>
                {formatCurrency(person.owedMinor, currency, { showDecimals: false })}
              </Text>
            </View>
          </View>
        ))}
      </View>

      <Text className="text-[11px]" style={{ color: mutedColor }}>
        Tick people off from the transaction they owe on.
      </Text>
    </View>
  );
};
