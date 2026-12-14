import { supabase } from '@/lib/supabase';
import { notifyBookingPartner } from '@/lib/push';
import { useAuthStore } from '@/store/useAuthStore';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';

type Booking = {
  id: string;
  customer_id: string;
  car_id: string;
  driver_id: string | null;
  start_date: string;
  end_date: string;
  total_price: number;
  pickup_location: string | null;
  dropoff_location: string | null;
  status: string;
  cars: { brand: string; model: string; owner_id: string } | null;
  profiles: { full_name: string | null; phone: string | null } | null;
  ownerProfile: { full_name: string | null; phone: string | null } | null;
  driver: { name: string; phone: string } | null;
};

export default function BookingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuthStore();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [review, setReview] = useState('');
  const [rating, setRating] = useState(5);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (typeof id !== 'string') return;
    const { data, error: result } = await supabase.from('bookings')
      .select('*, cars(brand, model, owner_id)')
      .eq('id', id).single();
    setError(result?.message ?? '');
    if (data) {
      const { data: contacts } = await supabase.from('booking_profiles')
        .select('id, full_name, phone').in('id', [data.customer_id, data.cars?.owner_id].filter(Boolean));
      const { data: driver } = await supabase.from('booking_drivers')
        .select('name, phone').eq('booking_id', data.id).maybeSingle();
      const contactMap = new Map((contacts ?? []).map((contact) => [contact.id, contact]));
      const customer = contactMap.get(data.customer_id);
      const owner = data.cars?.owner_id ? contactMap.get(data.cars.owner_id) : null;
      setBooking({
        ...data,
        profiles: customer ? { full_name: customer.full_name, phone: customer.phone } : null,
        ownerProfile: owner ? { full_name: owner.full_name, phone: owner.phone } : null,
        driver: driver ? { name: driver.name, phone: driver.phone } : null,
      } as unknown as Booking);
    } else {
      setBooking(null);
    }
    setLoading(false);
    setRefreshing(false);
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const cancel = () => {
    if (!booking || !user?.id) return;
    Alert.alert('Cancel booking?', 'Only pending booking requests can be cancelled.', [
      { text: 'Keep booking', style: 'cancel' },
      { text: 'Cancel request', style: 'destructive', onPress: async () => {
        setSaving(true);
        const { error: result } = await supabase.from('bookings').update({ status: 'rejected' })
          .eq('id', booking.id).eq('customer_id', user.id).eq('status', 'pending');
        setSaving(false);
        if (result) Alert.alert('Unable to cancel', result.message);
        else {
          await notifyBookingPartner(booking.id, booking.cars?.owner_id);
          await load();
        }
      } },
    ]);
  };

  const submitReview = async () => {
    if (!booking || !user?.id) return;
    setSaving(true);
    const { error: result } = await supabase.from('reviews').upsert({
      car_id: booking.car_id, user_id: user.id, rating, comment: review.trim() || null,
    }, { onConflict: 'car_id,user_id' });
    setSaving(false);
    if (result) Alert.alert('Unable to submit review', result.message);
    else Alert.alert('Thanks for your review', 'Your feedback has been saved.');
  };

  if (loading) return <View className="flex-1 items-center justify-center bg-slate-50"><ActivityIndicator color="#16a8e3" /></View>;
  if (!booking) return <View className="flex-1 justify-center bg-slate-50 px-6">
    <Text className="text-xl font-bold text-slate-900">Booking unavailable</Text>
    <Text className="mt-2 text-sm text-slate-500">{error || 'This booking could not be found.'}</Text>
    <Pressable onPress={() => router.back()} className="mt-5 rounded-xl bg-sky-500 p-3"><Text className="text-center font-bold text-white">Go back</Text></Pressable>
  </View>;

  const isOwner = booking.cars?.owner_id === user?.id;
  const dateSpan = Math.max(1, Math.round((new Date(`${booking.end_date}T00:00:00`).getTime() - new Date(`${booking.start_date}T00:00:00`).getTime()) / 86400000) + 1);
  return (
    <ScrollView className="flex-1 bg-slate-50" contentContainerClassName="px-5 pt-5 pb-12"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor="#16a8e3" />}>
      <Text className="text-xs font-extrabold tracking-widest text-sky-600">BOOKING DETAILS</Text>
      <Text className="mt-1 text-2xl font-extrabold text-slate-900">{booking.cars ? `${booking.cars.brand} ${booking.cars.model}` : 'Car rental'}</Text>
      <View className="mt-5 rounded-2xl bg-white p-5">
        <View className="flex-row items-center justify-between">
          <Text className="text-base font-bold capitalize text-slate-900">Status: {booking.status}</Text>
          <View className={`rounded-full px-3 py-1 ${booking.status === 'approved' || booking.status === 'completed' ? 'bg-green-50' : booking.status === 'rejected' ? 'bg-red-50' : 'bg-amber-50'}`}>
            <Text className="text-xs font-bold capitalize text-slate-700">{booking.status}</Text>
          </View>
        </View>
        <View className="my-4 h-px bg-slate-100" />
        <Detail label="Dates" value={`${booking.start_date} — ${booking.end_date}`} />
        <Detail label="Rental days (inclusive)" value={String(dateSpan)} />
        <Detail label="Total" value={`${Number(booking.total_price).toLocaleString()} MMK`} />
        <Detail label="Pickup" value={booking.pickup_location || 'Not specified'} />
        <Detail label="Drop-off" value={booking.dropoff_location || 'Not specified'} />
        {isOwner && <Detail label="Renter" value={`${booking.profiles?.full_name || 'Customer'}${booking.profiles?.phone ? ` · ${booking.profiles.phone}` : ''}`} />}
        {!isOwner && <Detail label="Car owner" value={`${booking.ownerProfile?.full_name || 'Owner'}${booking.ownerProfile?.phone ? ` · ${booking.ownerProfile.phone}` : ''}`} />}
        {!!booking.driver && <Detail label="Assigned driver" value={`${booking.driver.name} · ${booking.driver.phone}`} />}
      </View>
      {(isOwner ? booking.customer_id : booking.cars?.owner_id) && (
        <Pressable onPress={() => router.push(`/messages/${isOwner ? booking.customer_id : booking.cars?.owner_id}`)} className="mt-4 items-center rounded-xl bg-sky-500 py-3">
          <Text className="font-bold text-white">{isOwner ? 'Contact renter' : 'Contact car owner'}</Text>
        </Pressable>
      )}
      {!isOwner && booking.status === 'pending' && (
        <Pressable disabled={saving} onPress={cancel} className="mt-4 items-center rounded-xl border border-red-200 bg-white py-3">
          <Text className="font-bold text-red-600">{saving ? 'Updating…' : 'Cancel pending request'}</Text>
        </Pressable>
      )}
      {!isOwner && booking.status === 'completed' && (
        <View className="mt-4 rounded-2xl bg-white p-5">
          <Text className="text-lg font-extrabold text-slate-900">Review this car</Text>
          <View className="mt-3 flex-row">
            {[1, 2, 3, 4, 5].map((value) => <Pressable key={value} onPress={() => setRating(value)} className="mr-3">
              <Text className={`text-2xl ${value <= rating ? 'text-amber-400' : 'text-slate-300'}`}>★</Text>
            </Pressable>)}
          </View>
          <TextInput className="mt-3 min-h-20 rounded-xl border border-slate-200 px-3 py-3 text-sm text-slate-900" placeholder="Share your experience (optional)" multiline value={review} onChangeText={setReview} />
          <Pressable disabled={saving} onPress={() => void submitReview()} className="mt-3 items-center rounded-xl bg-sky-500 py-3">
            <Text className="font-bold text-white">{saving ? 'Submitting…' : 'Submit review'}</Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return <View className="mb-3 flex-row justify-between gap-4">
    <Text className="text-sm text-slate-500">{label}</Text>
    <Text className="flex-1 text-right text-sm font-semibold text-slate-800">{value}</Text>
  </View>;
}
