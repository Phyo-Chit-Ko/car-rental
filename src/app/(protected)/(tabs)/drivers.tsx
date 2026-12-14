import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/useAuthStore';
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

type Driver = {
  id: string;
  name: string;
  phone: string;
  gender: string;
  status: 'available' | 'busy';
};

type DriverForm = { name: string; phone: string; gender: string };
const EMPTY_FORM: DriverForm = { name: '', phone: '', gender: '' };

export default function DriversScreen() {
  const userId = useAuthStore((state) => state.user?.id);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  const loadDrivers = useCallback(async () => {
    if (!userId) {
      setError('Your account could not be identified. Please sign in again.');
      setLoading(false);
      setRefreshing(false);
      return;
    }

    const { data, error: queryError } = await supabase
      .from('drivers')
      .select('id, name, phone, gender, status')
      .eq('owner_id', userId)
      .order('updated_at', { ascending: false });

    if (queryError) {
      setError(`Could not load drivers: ${queryError.message}`);
    } else {
      setError(null);
      setDrivers((data ?? []) as Driver[]);
    }
    setLoading(false);
    setRefreshing(false);
  }, [userId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadDrivers();
  }, [loadDrivers]);

  const addDriver = async () => {
    if (!userId || !form.name.trim() || !form.phone.trim() || !form.gender.trim()) {
      Alert.alert('Driver details required', 'Enter the driver’s name, phone number, and gender.');
      return;
    }

    setSaving(true);
    const { error: insertError } = await supabase.from('drivers').insert({
      owner_id: userId,
      name: form.name.trim(),
      phone: form.phone.trim(),
      gender: form.gender.trim(),
      status: 'available',
    });
    setSaving(false);

    if (insertError) {
      Alert.alert('Unable to add driver', insertError.message);
      return;
    }
    setModalVisible(false);
    setForm(EMPTY_FORM);
    await loadDrivers();
  };

  const toggleStatus = async (driver: Driver) => {
    if (!userId) return;
    const status = driver.status === 'available' ? 'busy' : 'available';
    const { error: updateError } = await supabase
      .from('drivers')
      .update({ status })
      .eq('id', driver.id)
      .eq('owner_id', userId)
      .select('id')
      .single();

    if (updateError) {
      Alert.alert('Unable to update driver', updateError.message);
      return;
    }
    await loadDrivers();
  };

  const deleteDriver = (driver: Driver) => {
    Alert.alert('Remove driver?', `${driver.name} will be removed from your team.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          if (!userId) return;
          const { error: deleteError } = await supabase
            .from('drivers')
            .delete()
            .eq('id', driver.id)
            .eq('owner_id', userId)
            .select('id')
            .single();
          if (deleteError) {
            Alert.alert('Unable to remove driver', deleteError.message);
            return;
          }
          await loadDrivers();
        },
      },
    ]);
  };

  const refresh = async () => {
    setRefreshing(true);
    await loadDrivers();
  };

  return (
    <View style={styles.page}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#16a8e3" />}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>TEAM</Text>
            <Text style={styles.title}>Drivers</Text>
            <Text style={styles.subtitle}>{drivers.length} {drivers.length === 1 ? 'driver' : 'drivers'}</Text>
          </View>
          <Pressable style={styles.addButton} onPress={() => { setForm(EMPTY_FORM); setModalVisible(true); }}>
            <Text style={styles.addButtonText}>+ Add driver</Text>
          </Pressable>
        </View>

        {error && <Text style={styles.error}>{error}</Text>}
        {loading ? (
          <ActivityIndicator size="large" color="#16a8e3" style={styles.loader} />
        ) : drivers.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No drivers added</Text>
            <Text style={styles.emptyText}>Add drivers to manage availability for your rental business.</Text>
            <Pressable style={styles.primaryButton} onPress={() => setModalVisible(true)}>
              <Text style={styles.primaryButtonText}>Add your first driver</Text>
            </Pressable>
          </View>
        ) : (
          drivers.map((driver) => (
            <View key={driver.id} style={styles.driverCard}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{driver.name.trim().charAt(0).toUpperCase()}</Text>
              </View>
              <View style={styles.driverInfo}>
                <Text style={styles.driverName}>{driver.name}</Text>
                <Text style={styles.driverDetail}>{driver.phone} · {driver.gender}</Text>
                <Text style={[styles.status, driver.status === 'available' ? styles.available : styles.busy]}>
                  {driver.status}
                </Text>
              </View>
              <View style={styles.actions}>
                <Pressable style={styles.actionButton} onPress={() => void toggleStatus(driver)}>
                  <Text style={styles.actionText}>{driver.status === 'available' ? 'Mark busy' : 'Set available'}</Text>
                </Pressable>
                <Pressable style={[styles.actionButton, styles.removeButton]} onPress={() => deleteDriver(driver)}>
                  <Text style={styles.removeText}>Remove</Text>
                </Pressable>
              </View>
            </View>
          ))
        )}
      </ScrollView>

      <Modal visible={modalVisible} animationType="slide" transparent onRequestClose={() => setModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>Add a driver</Text>
            <FormField label="Full name" value={form.name} onChangeText={(name) => setForm({ ...form, name })} placeholder="Driver name" />
            <FormField label="Phone number" value={form.phone} onChangeText={(phone) => setForm({ ...form, phone })} placeholder="09-..." keyboardType="phone-pad" />
            <FormField label="Gender" value={form.gender} onChangeText={(gender) => setForm({ ...form, gender })} placeholder="Male or Female" />
            <View style={styles.modalActions}>
              <Pressable style={styles.cancelButton} onPress={() => setModalVisible(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable style={[styles.primaryButton, saving && styles.disabled]} onPress={() => void addDriver()} disabled={saving}>
                <Text style={styles.primaryButtonText}>{saving ? 'Saving…' : 'Save driver'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function FormField({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType = 'default',
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  keyboardType?: 'default' | 'phone-pad';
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
        style={styles.input}
      />
    </View>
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
  driverCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', padding: 14, borderRadius: 16, marginBottom: 11 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#e5f6fb', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  avatarText: { color: '#078ac0', fontSize: 18, fontWeight: '800' },
  driverInfo: { flex: 1 },
  driverName: { color: '#13212b', fontWeight: '800', fontSize: 14 },
  driverDetail: { color: '#71808a', fontSize: 11, marginTop: 4 },
  status: { alignSelf: 'flex-start', borderRadius: 10, overflow: 'hidden', paddingHorizontal: 8, paddingVertical: 4, marginTop: 7, fontSize: 10, fontWeight: '800', textTransform: 'capitalize' },
  available: { color: '#147a48', backgroundColor: '#e5f6ed' },
  busy: { color: '#9a6511', backgroundColor: '#fff4d6' },
  actions: { alignItems: 'flex-end', gap: 7 },
  actionButton: { borderWidth: 1, borderColor: '#dce5eb', paddingHorizontal: 9, paddingVertical: 7, borderRadius: 8 },
  actionText: { color: '#217ca0', fontSize: 10, fontWeight: '700' },
  removeButton: { borderColor: '#f1d3d1' },
  removeText: { color: '#b42318', fontSize: 10, fontWeight: '700' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.42)', justifyContent: 'flex-end' },
  modal: { backgroundColor: '#fff', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, paddingBottom: 28 },
  modalTitle: { color: '#13212b', fontSize: 20, fontWeight: '800', marginBottom: 14 },
  field: { marginBottom: 12 },
  fieldLabel: { color: '#52636e', fontSize: 12, fontWeight: '700', marginBottom: 5 },
  input: { borderWidth: 1, borderColor: '#dce5eb', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, color: '#13212b', fontSize: 14 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 10, marginTop: 8 },
  cancelButton: { padding: 12 },
  cancelText: { color: '#52636e', fontWeight: '700' },
  disabled: { opacity: 0.6 },
});
