import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, RefreshControl, ScrollView, TextInput } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { notifyBookingPartner } from '@/lib/push';
import { useAuthStore } from '@/store/useAuthStore';
import { DateRangeCalendar } from '@/components/DateRangeCalendar';

import { Box } from '@/components/ui/box';
import { VStack } from '@/components/ui/vstack';
import { HStack } from '@/components/ui/hstack';
import { Text } from '@/components/ui/text';
import { Heading } from '@/components/ui/heading';
import { Image } from '@/components/ui/image';
import { Button, ButtonText } from '@/components/ui/button';
import { Pressable } from '@/components/ui/pressable';

import { ChevronLeftIcon, BookmarkIcon, MapPinIcon, StarIcon, UsersIcon, CarIcon, SnowflakeIcon, MessageCircleIcon } from 'lucide-react-native';

interface CarDetail {
  id: string;
  brand: string;
  model: string;
  price_per_day: number;
  location: string;
  description: string | null;
  seats: number | null;
  car_type: string | null;
  status: string;
  owner_id: string;
  profiles: { id: string; full_name: string; avatar_url: string | null } | null;
  car_images: { id: string; image_url: string; is_primary: boolean }[];
}
type Review = { id: string; rating: number; comment: string | null; created_at: string; full_name: string };
type BookedRange = { start_date: string; end_date: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function formatLocalDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function getCalendarMaximumDate() {
  const today = new Date();
  return formatLocalDate(new Date(today.getFullYear(), today.getMonth() + 19, 0));
}

export default function CarDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuthStore();
  const profile = useAuthStore((state) => state.profile);
  const [car, setCar] = useState<CarDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);
  const [booking, setBooking] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [bookedRanges, setBookedRanges] = useState<BookedRange[]>([]);
  const [availabilityError, setAvailabilityError] = useState('');
  const [pickup, setPickup] = useState('');
  const [dropoff, setDropoff] = useState('');
  const [rating, setRating] = useState<number | null>(null);
  const [reviewCount, setReviewCount] = useState(0);
  const [reviews, setReviews] = useState<Review[]>([]);

  const fetchCarDetail = useCallback(async () => {
    if (typeof id !== 'string' || !UUID_PATTERN.test(id)) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const { data, error } = await supabase
      .from('cars')
      .select(`
        *,
        car_images ( id, image_url, is_primary )
      `)
      .eq('id', id)
      .single();

    if (error) {
      console.error('Failed to fetch car:', error.message);
      Alert.alert('Error', 'Could not load car details.');
    } else {
      const { data: ownerProfile } = await supabase.from('public_profiles')
        .select('id, full_name, avatar_url').eq('id', data.owner_id).maybeSingle();
      setCar({ ...data, profiles: ownerProfile } as CarDetail);
      const today = formatLocalDate(new Date());
      const [saved, reviews, dateRanges] = await Promise.all([
        user?.id ? supabase.from('wishlist').select('id').eq('customer_id', user.id).eq('car_id', id).maybeSingle() : Promise.resolve({ data: null }),
        supabase.from('reviews').select('id, rating, comment, created_at, user_id').eq('car_id', id).order('created_at', { ascending: false }).limit(10),
        supabase.rpc('get_car_approved_booking_dates', {
          p_car_ids: [id], p_start_date: today, p_end_date: getCalendarMaximumDate(),
        }),
      ]);
      if (dateRanges.error) {
        setAvailabilityError(dateRanges.error.message);
        setBookedRanges([]);
      } else {
        setAvailabilityError('');
        setBookedRanges((dateRanges.data ?? []) as BookedRange[]);
      }
      setBookmarked(Boolean(saved.data));
      const reviewRows = reviews.data ?? [];
      setReviewCount(reviewRows.length);
      setRating(reviewRows.length ? reviewRows.reduce((total, row) => total + Number(row.rating), 0) / reviewRows.length : null);
      if (reviewRows.length) {
        const { data: authors } = await supabase.from('public_profiles').select('id, full_name')
          .in('id', [...new Set(reviewRows.map((row) => row.user_id))]);
        const names = new Map((authors ?? []).map((author) => [author.id, author.full_name]));
        setReviews(reviewRows.map((row) => ({
          id: row.id, rating: Number(row.rating), comment: row.comment, created_at: row.created_at,
          full_name: names.get(row.user_id) || 'Renter',
        })));
      } else {
        setReviews([]);
      }
    }
    setLoading(false);
    setRefreshing(false);
  }, [id, user]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchCarDetail();
  }, [fetchCarDetail]);

  const handleContactOwner = () => {
    if (!car) return;
    if (car.owner_id === user?.id) {
      Alert.alert('Info', 'This is your own car listing.');
      return;
    }
    router.push(`/messages/${car.owner_id}`);
  };

  const toggleBookmark = async () => {
    if (!user?.id || !car) return;
    if (bookmarked) {
      const { error } = await supabase.from('wishlist').delete().eq('customer_id', user.id).eq('car_id', car.id);
      if (error) Alert.alert('Could not remove saved car', error.message);
      else setBookmarked(false);
    } else {
      const { error } = await supabase.from('wishlist').insert({ customer_id: user.id, car_id: car.id });
      if (error) Alert.alert('Could not save car', error.message);
      else setBookmarked(true);
    }
  };

  const createBooking = async () => {
    if (!car || !user?.id) return;
    if (car.owner_id === user.id) {
      Alert.alert('Your listing', 'You cannot book your own car.');
      return;
    }
    if (profile?.is_blacklist) {
      Alert.alert('Booking unavailable', 'Your account is currently unable to create bookings. Contact support for help.');
      return;
    }
    if (car.status !== 'Available') {
      Alert.alert('Unavailable', 'This car is not currently accepting bookings.');
      return;
    }
    const isoDate = /^\d{4}-\d{2}-\d{2}$/;
    if (!isoDate.test(startDate) || !isoDate.test(endDate) || startDate < new Date().toISOString().slice(0, 10) || endDate < startDate) {
      Alert.alert('Check your dates', 'Enter valid dates in YYYY-MM-DD format; the return date must be on or after pick-up.');
      return;
    }
    setBooking(true);
    const { data: isAvailable, error: overlapError } = await supabase.rpc('is_car_available', {
      p_car_id: car.id, p_start_date: startDate, p_end_date: endDate,
    });
    if (overlapError) {
      setBooking(false);
      Alert.alert('Could not check availability', overlapError.message);
      return;
    }
    if (!isAvailable) {
      setBooking(false);
      Alert.alert('Dates unavailable', 'This car already has an approved booking for some of these dates.');
      return;
    }
    const days = Math.round((new Date(`${endDate}T00:00:00`).getTime() - new Date(`${startDate}T00:00:00`).getTime()) / 86400000) + 1;
    const { data: created, error } = await supabase.from('bookings').insert({
      customer_id: user.id, car_id: car.id, start_date: startDate, end_date: endDate,
      total_price: Number(car.price_per_day) * days,
      pickup_location: pickup.trim() || null, dropoff_location: dropoff.trim() || null, status: 'pending',
    }).select('id').single();
    setBooking(false);
    if (error) Alert.alert('Booking failed', error.message);
    else {
      await notifyBookingPartner(created.id, car.owner_id);
      Alert.alert('Request sent', 'The owner will review your booking request.', [
        { text: 'View booking', onPress: () => router.push(`/(protected)/booking/${created.id}`) },
        { text: 'Done', onPress: () => router.push('/(protected)/(tabs)/bookings') },
      ]);
    }
  };

  if (loading) {
    return (
      <Box className="flex-1 justify-center items-center bg-white">
        <ActivityIndicator size="large" color="#16a8e3" />
      </Box>
    );
  }

  if (!car) {
    return (
      <Box className="flex-1 justify-center items-center bg-white">
        <Text className="text-typography-400">Car not found</Text>
      </Box>
    );
  }

  const sortedImages = [...(car.car_images || [])].sort(
    (a, b) => (b.is_primary ? 1 : 0) - (a.is_primary ? 1 : 0)
  );

  const heroImage = sortedImages[0]?.image_url || 'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?q=80&w=600';

  return (
    <Box className="flex-1 bg-[#f0f4f8] relative">
      <Stack.Screen options={{ headerShown: false }} />

      <ScrollView className="flex-1" showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void fetchCarDetail(); }} tintColor="#16a8e3" />}>
        <Box className="relative w-full h-72">
          <Image
            source={{ uri: heroImage }}
            className="w-full h-full"
            alt="Car Hero"
            resizeMode="cover"
          />

          <HStack className="absolute top-12 w-full justify-between px-4 z-10">
            <Pressable
              onPress={() => router.back()}
              className="w-10 h-10 rounded-full bg-[#16a8e3] items-center justify-center shadow-lg"
            >
              <ChevronLeftIcon size={22} color="white" />
            </Pressable>
            <Pressable onPress={() => void toggleBookmark()} className="w-10 h-10 rounded-full bg-[#f5a623] items-center justify-center shadow-lg">
              <BookmarkIcon size={18} color="white" fill={bookmarked ? 'white' : 'transparent'} />
            </Pressable>
          </HStack>
        </Box>

        <VStack className="bg-white rounded-t-[28px] -mt-6 px-5 pt-6 pb-4 space-y-5">
          <HStack className="justify-between items-start">
            <VStack className="flex-1 pr-2">
              <Heading className="text-typography-900 text-[20px] font-bold">{car.brand} {car.model}</Heading>
              <HStack className="items-center mt-1">
                <MapPinIcon size={13} color="#16a8e3" />
                <Text className="text-[12px] text-typography-500 font-semibold ml-1">{car.location}</Text>
              </HStack>
            </VStack>
            <VStack className="items-end">
              <Text className="text-[#16a8e3] text-[20px] font-extrabold">{car.price_per_day?.toLocaleString()}</Text>
              <Text className="text-[10px] text-typography-500 font-bold">MMK / DAY</Text>
            </VStack>
          </HStack>

          <HStack className="items-center space-x-1">
            <StarIcon size={12} color="#f5a623" fill="#f5a623" strokeWidth={0} />
            <Text className="text-[12px] font-bold text-typography-800 ml-1">{rating?.toFixed(1) ?? 'New'}</Text>
            <Text className="text-[11px] text-typography-400 font-medium">({reviewCount} reviews)</Text>
          </HStack>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mt-2">
            {sortedImages.map((image) => (
              <Image key={image.id} source={{ uri: image.image_url }} className="mr-2 h-20 w-28 rounded-xl bg-slate-100" alt="Car photo" resizeMode="cover" />
            ))}
          </ScrollView>

          <HStack className="justify-between mt-2">
            <VStack className="items-center bg-[#eef8fb] rounded-2xl px-5 py-3 flex-1 mr-2">
              <UsersIcon size={22} color="#16a8e3" />
              <Text className="text-[9px] text-typography-400 font-bold mt-1 uppercase">Capacity</Text>
              <Text className="text-[12px] text-typography-800 font-bold">{car.seats || 5} Seats</Text>
            </VStack>
            <VStack className="items-center bg-[#eef8fb] rounded-2xl px-5 py-3 flex-1 mx-1">
              <CarIcon size={22} color="#16a8e3" />
              <Text className="text-[9px] text-typography-400 font-bold mt-1 uppercase">Type</Text>
              <Text className="text-[12px] text-typography-800 font-bold">{car.car_type || 'Sedan'}</Text>
            </VStack>
            <VStack className="items-center bg-[#eef8fb] rounded-2xl px-5 py-3 flex-1 ml-2">
              <SnowflakeIcon size={22} color="#16a8e3" />
              <Text className="text-[9px] text-typography-400 font-bold mt-1 uppercase">Air Cond.</Text>
              <Text className="text-[12px] text-typography-800 font-bold">A/C</Text>
            </VStack>
          </HStack>

          {car.description && (
            <VStack className="mt-2">
              <Heading className="text-typography-900 text-[15px] font-bold mb-1">Description</Heading>
              <Text className="text-[13px] text-typography-500 leading-5">{car.description}</Text>
            </VStack>
          )}

          <VStack className="mt-2">
            <Heading className="mb-2 text-[15px] font-bold text-typography-900">Renter reviews</Heading>
            {reviews.length ? reviews.slice(0, 4).map((review) => (
              <Box key={review.id} className="mb-2 rounded-xl bg-slate-50 p-3">
                <HStack className="items-center justify-between">
                  <Text className="text-xs font-bold text-slate-800">{review.full_name}</Text>
                  <Text className="text-xs font-bold text-amber-600">{'★'.repeat(review.rating)}</Text>
                </HStack>
                {!!review.comment && <Text className="mt-2 text-xs leading-5 text-slate-600">{review.comment}</Text>}
              </Box>
            )) : <Text className="text-xs text-slate-500">No reviews yet.</Text>}
          </VStack>

          <VStack className="space-y-3 mt-2">
            <Heading className="text-typography-900 text-[15px] font-bold">Reserve Dates</Heading>
            <DateRangeCalendar
              startDate={startDate}
              endDate={endDate}
              onChange={(start, end) => { setStartDate(start); setEndDate(end); }}
              disabledRanges={bookedRanges}
              maximumDate={getCalendarMaximumDate()}
            />
            {!!availabilityError && <Text className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Could not load booked dates. Availability will still be checked before requesting a booking.</Text>}
            <VStack className="rounded-2xl border border-outline-200 bg-background-50 p-4">
              <Text className="mb-3 text-sm font-bold text-slate-700">Pick-up: {startDate || 'Not selected'}</Text>
              <Text className="mb-3 text-sm font-bold text-slate-700">Return: {endDate || 'Not selected'}</Text>
              <TextInput className="mb-3 rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-900" placeholder="Pick-up location (optional)" value={pickup} onChangeText={setPickup} />
              <TextInput className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-900" placeholder="Drop-off location (optional)" value={dropoff} onChangeText={setDropoff} />
              {!!startDate && !!endDate && endDate >= startDate && (
                <Text className="mt-3 text-sm font-bold text-sky-700">
                  Estimated total: {(Number(car.price_per_day) * (Math.round((new Date(`${endDate}T00:00:00`).getTime() - new Date(`${startDate}T00:00:00`).getTime()) / 86400000) + 1)).toLocaleString()} MMK
                </Text>
              )}
            </VStack>
            <Text className="text-[11px] text-typography-400 font-medium">Greyed dates are already approved for another renter.</Text>
          </VStack>

          <HStack className="items-center mt-3 p-3 bg-background-50 rounded-xl border border-outline-100">
            {car.profiles?.avatar_url ? (
  <Image
    source={{ uri: car.profiles.avatar_url }}
    className="w-10 h-10 rounded-full bg-background-200"
    alt="Owner"
  />
) : (
  <Box className="w-10 h-10 rounded-full bg-brand-100 items-center justify-center">
    <Text className="text-brand-800 font-bold">
      {(car.profiles?.full_name ?? '?').charAt(0).toUpperCase()}
    </Text>
  </Box>
)}
            <VStack className="ml-3 flex-1">
              <Text className="text-[11px] text-typography-400">Listed by</Text>
              <Text className="text-[14px] font-bold text-typography-900">{car.profiles?.full_name}</Text>
            </VStack>
          </HStack>

          <Box className="h-24" />
        </VStack>
      </ScrollView>

      <HStack className="absolute bottom-0 w-full px-5 pt-3 pb-8 bg-white/95 border-t border-outline-100 items-center space-x-3">
        <Button onPress={() => void createBooking()} disabled={booking} className="flex-1 rounded-2xl bg-[#16a8e3] h-14 shadow-md border-none">
          <ButtonText className="font-bold text-[16px]">{booking ? 'Checking…' : 'Request booking'}</ButtonText>
        </Button>
        <Pressable
          onPress={handleContactOwner}
          className="w-14 h-14 rounded-2xl bg-[#16a8e3] items-center justify-center shadow-md"
        >
          <MessageCircleIcon size={24} color="white" />
        </Pressable>
      </HStack>
    </Box>
  );
}
