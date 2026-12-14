import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/useAuthStore';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

type BookingSummary = {
  id: string;
  status: string;
  total_price: number;
  created_at: string;
  cars: { brand: string; model: string }[] | null;
  profiles: { full_name: string | null }[] | null;
};

type DashboardData = {
  carCount: number;
  availableCarCount: number;
  bookings: BookingSummary[];
  completedBookings: number;
  pendingBookings: number;
  revenue: number;
};

const EMPTY_DASHBOARD: DashboardData = {
  carCount: 0,
  availableCarCount: 0,
  bookings: [],
  completedBookings: 0,
  pendingBookings: 0,
  revenue: 0,
};

export default function DashboardScreen() {
  const userId = useAuthStore((state) => state.user?.id);
  const [data, setData] = useState(EMPTY_DASHBOARD);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    if (!userId) {
      setError('Your account could not be identified. Please sign in again.');
      setLoading(false);
      setRefreshing(false);
      return;
    }

    setError(null);
    const { data: cars, error: carsError } = await supabase
      .from('cars')
      .select('id, status')
      .eq('owner_id', userId);

    if (carsError) {
      setError(`Could not load your cars: ${carsError.message}`);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    const ownedCars = cars ?? [];
    if (ownedCars.length === 0) {
      setData(EMPTY_DASHBOARD);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    const { data: bookings, error: bookingsError } = await supabase
      .from('bookings')
      .select('id, status, total_price, created_at, cars(brand, model), profiles:customer_id(full_name)')
      .in('car_id', ownedCars.map((car) => car.id))
      .order('created_at', { ascending: false });

    if (bookingsError) {
      setError(`Could not load booking activity: ${bookingsError.message}`);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    const ownerBookings = (bookings ?? []) as BookingSummary[];
    const completed = ownerBookings.filter((booking) => booking.status === 'completed');
    setData({
      carCount: ownedCars.length,
      availableCarCount: ownedCars.filter((car) => car.status === 'Available').length,
      bookings: ownerBookings.slice(0, 5),
      completedBookings: completed.length,
      pendingBookings: ownerBookings.filter((booking) => booking.status === 'pending').length,
      revenue: completed.reduce((total, booking) => total + Number(booking.total_price || 0), 0),
    });
    setLoading(false);
    setRefreshing(false);
  }, [userId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadDashboard();
  }, [loadDashboard]);

  const refresh = async () => {
    setRefreshing(true);
    await loadDashboard();
  };

  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#16a8e3" />}
    >
      <Text style={styles.eyebrow}>OWNER OVERVIEW</Text>
      <Text style={styles.title}>Good to see you</Text>
      <Text style={styles.subtitle}>Here’s how your rental business is doing.</Text>

      {error && <Text style={styles.error}>{error}</Text>}

      {loading ? (
        <ActivityIndicator size="large" color="#16a8e3" style={styles.loader} />
      ) : (
        <>
          <View style={styles.statsGrid}>
            <StatCard label="Your cars" value={data.carCount} detail={`${data.availableCarCount} available`} />
            <StatCard label="Pending requests" value={data.pendingBookings} detail="Need your attention" />
            <StatCard label="Completed trips" value={data.completedBookings} detail="All time" />
            <StatCard label="Completed revenue" value={`${data.revenue.toLocaleString()} MMK`} detail="Completed bookings" />
          </View>

          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent bookings</Text>
            <Pressable onPress={() => router.push('/(protected)/(tabs)/bookings')}>
              <Text style={styles.link}>View all</Text>
            </Pressable>
          </View>

          {data.bookings.length === 0 ? (
            <EmptyCard text="No bookings yet. New requests for your cars will appear here." />
          ) : (
            data.bookings.map((booking) => {
              const car = booking.cars?.[0];
              const customer = booking.profiles?.[0];
              return (
                <View key={booking.id} style={styles.bookingRow}>
                  <View style={styles.bookingInfo}>
                    <Text style={styles.bookingCar}>
                      {car ? `${car.brand} ${car.model}` : 'Car booking'}
                    </Text>
                    <Text style={styles.bookingCustomer}>
                      {customer?.full_name || 'Customer'} · {new Date(booking.created_at).toLocaleDateString()}
                    </Text>
                  </View>
                  <View style={styles.bookingMeta}>
                    <Text style={[styles.status, statusStyle(booking.status)]}>{booking.status}</Text>
                    <Text style={styles.price}>{Number(booking.total_price).toLocaleString()} MMK</Text>
                  </View>
                </View>
              );
            })
          )}

          {data.carCount === 0 && (
            <Pressable style={styles.primaryButton} onPress={() => router.push('/(protected)/(tabs)/owner_cars')}>
              <Text style={styles.primaryButtonText}>Add your first car</Text>
            </Pressable>
          )}
        </>
      )}
    </ScrollView>
  );
}

function StatCard({ label, value, detail }: { label: string; value: string | number; detail: string }) {
  return (
    <View style={styles.statCard}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statDetail}>{detail}</Text>
    </View>
  );
}

function EmptyCard({ text }: { text: string }) {
  return (
    <View style={styles.emptyCard}>
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

function statusStyle(status: string) {
  if (status === 'approved' || status === 'completed') return styles.statusGood;
  if (status === 'rejected') return styles.statusBad;
  return styles.statusPending;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f5f8fb' },
  content: { padding: 20, paddingBottom: 36 },
  eyebrow: { color: '#16a8e3', fontSize: 11, fontWeight: '800', letterSpacing: 1.2, marginTop: 8 },
  title: { color: '#13212b', fontSize: 28, fontWeight: '800', marginTop: 5 },
  subtitle: { color: '#667783', fontSize: 14, marginTop: 5, marginBottom: 22 },
  error: { color: '#b42318', backgroundColor: '#feeceb', padding: 12, borderRadius: 10, marginBottom: 16 },
  loader: { marginTop: 48 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12 },
  statCard: { width: '48%', minHeight: 112, backgroundColor: '#fff', borderRadius: 16, padding: 15, elevation: 1 },
  statLabel: { color: '#667783', fontSize: 12, fontWeight: '600' },
  statValue: { color: '#13212b', fontSize: 22, fontWeight: '800', marginTop: 12 },
  statDetail: { color: '#82919a', fontSize: 11, marginTop: 4 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 28, marginBottom: 12 },
  sectionTitle: { color: '#13212b', fontSize: 18, fontWeight: '800' },
  link: { color: '#078ac0', fontSize: 13, fontWeight: '700' },
  bookingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#fff', padding: 14, borderRadius: 14, marginBottom: 9 },
  bookingInfo: { flex: 1, marginRight: 8 },
  bookingCar: { color: '#13212b', fontSize: 14, fontWeight: '700' },
  bookingCustomer: { color: '#71808a', fontSize: 11, marginTop: 5 },
  bookingMeta: { alignItems: 'flex-end' },
  status: { fontSize: 10, fontWeight: '800', textTransform: 'capitalize' },
  statusGood: { color: '#14804a' },
  statusBad: { color: '#b42318' },
  statusPending: { color: '#b7791f' },
  price: { color: '#13212b', fontSize: 11, fontWeight: '700', marginTop: 5 },
  emptyCard: { padding: 18, borderRadius: 14, backgroundColor: '#fff' },
  emptyText: { color: '#71808a', fontSize: 13, lineHeight: 19 },
  primaryButton: { backgroundColor: '#16a8e3', padding: 15, alignItems: 'center', borderRadius: 12, marginTop: 18 },
  primaryButtonText: { color: '#fff', fontSize: 14, fontWeight: '800' },
});
