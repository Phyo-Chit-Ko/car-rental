import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/useAuthStore';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

type Car = {
  id: string;
  brand: string;
  model: string;
  price_per_day: number;
  status: 'Available' | 'Unavailable';
  location: string;
  postal_code: string | null;
  description: string | null;
  seats: number | null;
  car_type: string | null;
};

type CarForm = {
  brand: string;
  model: string;
  price_per_day: string;
  location: string;
  postal_code: string;
  description: string;
  seats: string;
  car_type: string;
};

const EMPTY_FORM: CarForm = {
  brand: '',
  model: '',
  price_per_day: '',
  location: '',
  postal_code: '',
  description: '',
  seats: '',
  car_type: '',
};

export default function OwnerCarsScreen() {
  const userId = useAuthStore((state) => state.user?.id);
  const [cars, setCars] = useState<Car[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingCar, setEditingCar] = useState<Car | null>(null);
  const [form, setForm] = useState<CarForm>(EMPTY_FORM);

  const loadCars = useCallback(async () => {
    if (!userId) {
      setError('Your account could not be identified. Please sign in again.');
      setLoading(false);
      setRefreshing(false);
      return;
    }

    const { data, error: queryError } = await supabase
      .from('cars')
      .select('id, brand, model, price_per_day, status, location, postal_code, description, seats, car_type')
      .eq('owner_id', userId)
      .order('created_at', { ascending: false });

    if (queryError) {
      setError(`Could not load your cars: ${queryError.message}`);
    } else {
      setError(null);
      setCars((data ?? []) as Car[]);
    }
    setLoading(false);
    setRefreshing(false);
  }, [userId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadCars();
  }, [loadCars]);

  const openNewCar = () => {
    setEditingCar(null);
    setForm(EMPTY_FORM);
    setModalVisible(true);
  };

  const openEditCar = (car: Car) => {
    setEditingCar(car);
    setForm({
      brand: car.brand,
      model: car.model,
      price_per_day: String(car.price_per_day),
      location: car.location,
      postal_code: car.postal_code ?? '',
      description: car.description ?? '',
      seats: car.seats ? String(car.seats) : '',
      car_type: car.car_type ?? '',
    });
    setModalVisible(true);
  };

  const saveCar = async () => {
    const price = Number(form.price_per_day);
    const seats = form.seats.trim() ? Number(form.seats) : null;
    if (!userId || !form.brand.trim() || !form.model.trim() || !form.location.trim() || !Number.isFinite(price) || price <= 0) {
      Alert.alert('Check car details', 'Brand, model, location, and a valid daily price are required.');
      return;
    }
    if (seats !== null && (!Number.isInteger(seats) || seats <= 0)) {
      Alert.alert('Check car details', 'Seat count must be a positive whole number.');
      return;
    }

    setSaving(true);
    const payload = {
      brand: form.brand.trim(),
      model: form.model.trim(),
      price_per_day: price,
      location: form.location.trim(),
      postal_code: form.postal_code.trim() || null,
      description: form.description.trim() || null,
      seats,
      car_type: form.car_type.trim() || null,
    };

    const result = editingCar
      ? await supabase.from('cars').update(payload).eq('id', editingCar.id).eq('owner_id', userId).select('id').single()
      : await supabase.from('cars').insert({ ...payload, owner_id: userId, status: 'Available' }).select('id').single();

    setSaving(false);
    if (result.error) {
      Alert.alert('Unable to save car', result.error.message);
      return;
    }

    setModalVisible(false);
    await loadCars();
  };

  const toggleCarStatus = async (car: Car) => {
    if (!userId) return;
    const status = car.status === 'Available' ? 'Unavailable' : 'Available';
    const { error: updateError } = await supabase
      .from('cars')
      .update({ status })
      .eq('id', car.id)
      .eq('owner_id', userId)
      .select('id')
      .single();

    if (updateError) {
      Alert.alert('Unable to update car', updateError.message);
      return;
    }
    await loadCars();
  };

  const deleteCar = (car: Car) => {
    Alert.alert('Delete car listing?', `${car.brand} ${car.model} will be removed.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          if (!userId) return;
          const { error: deleteError } = await supabase
            .from('cars')
            .delete()
            .eq('id', car.id)
            .eq('owner_id', userId)
            .select('id')
            .single();
          if (deleteError) {
            Alert.alert('Unable to delete car', deleteError.message);
            return;
          }
          await loadCars();
        },
      },
    ]);
  };

  const refresh = async () => {
    setRefreshing(true);
    await loadCars();
  };

  return (
    <View style={styles.page}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#16a8e3" />}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>YOUR FLEET</Text>
            <Text style={styles.title}>My cars</Text>
            <Text style={styles.subtitle}>{cars.length} {cars.length === 1 ? 'listing' : 'listings'}</Text>
          </View>
          <Pressable style={styles.addButton} onPress={openNewCar}>
            <Text style={styles.addButtonText}>+ Add car</Text>
          </Pressable>
        </View>

        {error && <Text style={styles.error}>{error}</Text>}
        {loading ? (
          <ActivityIndicator size="large" color="#16a8e3" style={styles.loader} />
        ) : cars.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No cars listed yet</Text>
            <Text style={styles.emptyText}>
              Add a listing to start receiving rental requests. Cars only appear here when their owner ID matches your signed-in account.
            </Text>
            <Pressable style={styles.primaryButton} onPress={openNewCar}>
              <Text style={styles.primaryButtonText}>Create first listing</Text>
            </Pressable>
          </View>
        ) : (
          cars.map((car) => (
            <View key={car.id} style={styles.carCard}>
              <Pressable onPress={() => router.push(`/(protected)/car/${car.id}`)}>
                <View style={styles.carTop}>
                  <View style={styles.carText}>
                    <Text style={styles.carName}>{car.brand} {car.model}</Text>
                    <Text style={styles.location}>{car.location}</Text>
                  </View>
                  <Text style={[styles.status, car.status === 'Available' ? styles.available : styles.unavailable]}>
                    {car.status}
                  </Text>
                </View>
                <Text style={styles.price}>{Number(car.price_per_day).toLocaleString()} MMK <Text style={styles.perDay}>/ day</Text></Text>
                {!!car.description && <Text numberOfLines={2} style={styles.description}>{car.description}</Text>}
              </Pressable>
              <View style={styles.actions}>
                <ActionButton label="Edit" onPress={() => openEditCar(car)} />
                <ActionButton
                  label={car.status === 'Available' ? 'Pause listing' : 'Make available'}
                  onPress={() => void toggleCarStatus(car)}
                />
                <ActionButton label="Delete" destructive onPress={() => deleteCar(car)} />
              </View>
            </View>
          ))
        )}
      </ScrollView>

      <Modal visible={modalVisible} animationType="slide" transparent onRequestClose={() => setModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modal}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.modalTitle}>{editingCar ? 'Edit listing' : 'Add a car'}</Text>
              <Field label="Brand" value={form.brand} onChangeText={(brand) => setForm({ ...form, brand })} placeholder="Toyota" />
              <Field label="Model" value={form.model} onChangeText={(model) => setForm({ ...form, model })} placeholder="Vios 2022" />
              <Field label="Daily price (MMK)" value={form.price_per_day} onChangeText={(price_per_day) => setForm({ ...form, price_per_day })} placeholder="45000" keyboardType="numeric" />
              <Field label="Location" value={form.location} onChangeText={(location) => setForm({ ...form, location })} placeholder="Yangon, Hlaing Township" />
              <Field label="Postal code" value={form.postal_code} onChangeText={(postal_code) => setForm({ ...form, postal_code })} placeholder="11051" />
              <Field label="Seats" value={form.seats} onChangeText={(seats) => setForm({ ...form, seats })} placeholder="5" keyboardType="numeric" />
              <Field label="Vehicle type" value={form.car_type} onChangeText={(car_type) => setForm({ ...form, car_type })} placeholder="Sedan, SUV, Van..." />
              <Field label="Description" value={form.description} onChangeText={(description) => setForm({ ...form, description })} placeholder="Describe the car" multiline />
              <View style={styles.modalActions}>
                <Pressable style={styles.cancelButton} onPress={() => setModalVisible(false)}>
                  <Text style={styles.cancelText}>Cancel</Text>
                </Pressable>
                <Pressable style={[styles.primaryButton, saving && styles.disabled]} onPress={() => void saveCar()} disabled={saving}>
                  <Text style={styles.primaryButtonText}>{saving ? 'Saving…' : 'Save listing'}</Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType = 'default',
  multiline = false,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  keyboardType?: 'default' | 'numeric';
  multiline?: boolean;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#9aa7af"
        keyboardType={keyboardType}
        multiline={multiline}
        style={[styles.input, multiline && styles.multiline]}
      />
    </View>
  );
}

function ActionButton({
  label,
  onPress,
  destructive = false,
}: {
  label: string;
  onPress: () => void;
  destructive?: boolean;
}) {
  return (
    <Pressable style={styles.actionButton} onPress={onPress}>
      <Text style={[styles.actionText, destructive && styles.destructiveText]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f5f8fb' },
  content: { padding: 18, paddingBottom: 36 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 },
  eyebrow: { color: '#16a8e3', fontSize: 10, fontWeight: '800', letterSpacing: 1.1 },
  title: { color: '#13212b', fontSize: 26, fontWeight: '800', marginTop: 4 },
  subtitle: { color: '#71808a', fontSize: 12, marginTop: 4 },
  addButton: { backgroundColor: '#16a8e3', borderRadius: 11, paddingVertical: 11, paddingHorizontal: 14 },
  addButtonText: { color: '#fff', fontSize: 13, fontWeight: '800' },
  error: { color: '#b42318', backgroundColor: '#feeceb', padding: 12, borderRadius: 10, marginBottom: 12 },
  loader: { marginTop: 48 },
  empty: { backgroundColor: '#fff', borderRadius: 16, padding: 20, marginTop: 12 },
  emptyTitle: { fontSize: 17, color: '#13212b', fontWeight: '800' },
  emptyText: { color: '#71808a', fontSize: 13, lineHeight: 19, marginTop: 8 },
  primaryButton: { backgroundColor: '#16a8e3', borderRadius: 11, paddingVertical: 13, paddingHorizontal: 16, alignItems: 'center', marginTop: 14 },
  primaryButtonText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  carCard: { backgroundColor: '#fff', padding: 15, borderRadius: 16, marginBottom: 12, elevation: 1 },
  carTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  carText: { flex: 1, marginRight: 8 },
  carName: { color: '#13212b', fontWeight: '800', fontSize: 16 },
  location: { color: '#71808a', fontSize: 12, marginTop: 5 },
  status: { fontSize: 10, fontWeight: '800', borderRadius: 12, overflow: 'hidden', paddingHorizontal: 9, paddingVertical: 5 },
  available: { color: '#147a48', backgroundColor: '#e5f6ed' },
  unavailable: { color: '#7c5a17', backgroundColor: '#fff4d6' },
  price: { color: '#13212b', fontSize: 15, fontWeight: '800', marginTop: 12 },
  perDay: { color: '#82919a', fontSize: 11, fontWeight: '500' },
  description: { color: '#71808a', fontSize: 12, lineHeight: 18, marginTop: 7 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  actionButton: { borderWidth: 1, borderColor: '#dce5eb', borderRadius: 9, paddingVertical: 8, paddingHorizontal: 11 },
  actionText: { color: '#217ca0', fontSize: 11, fontWeight: '700' },
  destructiveText: { color: '#b42318' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.42)', justifyContent: 'flex-end' },
  modal: { maxHeight: '92%', backgroundColor: '#fff', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20 },
  modalTitle: { color: '#13212b', fontSize: 20, fontWeight: '800', marginBottom: 12 },
  field: { marginBottom: 11 },
  fieldLabel: { color: '#52636e', fontSize: 12, fontWeight: '700', marginBottom: 5 },
  input: { borderWidth: 1, borderColor: '#dce5eb', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, color: '#13212b', fontSize: 14 },
  multiline: { minHeight: 76, textAlignVertical: 'top' },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 10, marginTop: 8, marginBottom: 10 },
  cancelButton: { padding: 12 },
  cancelText: { color: '#52636e', fontWeight: '700' },
  disabled: { opacity: 0.6 },
});
