import { useCallback, useEffect, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Divider, EmptyState, Loading } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { colors, formatDate, space } from '@/lib/theme';
import type { NotificationItem } from '@/lib/types';

export default function NotificationsScreen() {
  const [items, setItems] = useState<NotificationItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    () => api<{ notifications: NotificationItem[] }>('/api/notifications').then(
      (res) => {
        setItems(res.notifications);
        setError(null);
        // 목록을 보여준 뒤 읽음 처리(뱃지 제거). 실패해도 화면엔 영향 없음.
        if (res.notifications.some((n) => !n.read_at)) {
          void api('/api/notifications/read', { method: 'POST' }).catch(() => {});
        }
      },
      (e) => setError(errorMessage(e)),
    ),
    [],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  return (
    <FlatList
      style={styles.list}
      data={items || []}
      keyExtractor={(n) => String(n.id)}
      ItemSeparatorComponent={() => <Divider inset={space.xl} />}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      ListEmptyComponent={
        items === null && !error ? <Loading /> : (
          <EmptyState title={error ? '알림을 불러오지 못했어요' : '새 알림이 없어요'} message={error || undefined} />
        )
      }
      renderItem={({ item }) => (
        <View style={styles.row}>
          {!item.read_at ? <View style={styles.dot} /> : <View style={styles.dotSpace} />}
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.message}>{item.message}</Text>
            <Text style={styles.date}>{formatDate(item.created_at)}</Text>
          </View>
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: { flex: 1, backgroundColor: colors.bg },
  row: { flexDirection: 'row', gap: space.md, paddingHorizontal: space.xl, paddingVertical: space.lg },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary, marginTop: 8 },
  dotSpace: { width: 8 },
  message: { fontSize: 16, color: colors.text, lineHeight: 24 },
  date: { fontSize: 12, color: colors.textMuted },
});
