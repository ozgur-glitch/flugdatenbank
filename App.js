import React, { useState, useEffect, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  FlatList,
  Modal,
  ScrollView,
  Switch,
  Alert,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

const STORAGE_KEYS = {
  FLIGHTS: '@flugdatenbank_v6_flights',
  THEME: '@flugdatenbank_v6_theme',
};

const THEMES = {
  light: {
    mode: 'light',
    bg: '#F1F5F9',
    card: '#FFFFFF',
    headerBg: '#0B1F3A',
    headerText: '#FFFFFF',
    text: '#0F172A',
    textSecondary: '#475569',
    textMuted: '#94A3B8',
    primary: '#0284C7',
    primarySoft: '#E0F2FE',
    accent: '#0F766E',
    accentSoft: '#CCFBF1',
    border: '#CBD5E1',
    danger: '#DC2626',
    inputBg: '#F8FAFC',
  },
  dark: {
    mode: 'dark',
    bg: '#080D16',
    card: '#111A2E',
    headerBg: '#05080F',
    headerText: '#F8FAFC',
    text: '#F8FAFC',
    textSecondary: '#CBD5E1',
    textMuted: '#64748B',
    primary: '#38BDF8',
    primarySoft: '#0C4A6E',
    accent: '#2DD4BF',
    accentSoft: '#134E4A',
    border: '#1E293B',
    danger: '#F87171',
    inputBg: '#0B1220',
  },
};

function sanitizeDateDigits(raw) {
  return (raw || '').replace(/\D/g, '').slice(0, 8);
}

function sanitizeTimeDigits(raw) {
  return (raw || '').replace(/\D/g, '').slice(0, 4);
}

function formatDateField(digits) {
  const clean = sanitizeDateDigits(digits);
  if (!clean) return '';
  if (clean.length <= 2) return clean;
  if (clean.length <= 4) return `${clean.slice(0, 2)}.${clean.slice(2, 4)}`;
  return `${clean.slice(0, 2)}.${clean.slice(2, 4)}.${clean.slice(4, 8)}`;
}

function formatTimeField(digits) {
  const clean = sanitizeTimeDigits(digits);
  if (!clean) return '';
  if (clean.length <= 2) return clean;
  return `${clean.slice(0, 2)}:${clean.slice(2, 4)}`;
}

function displayDate(digits) {
  const formatted = formatDateField(digits);
  return formatted || '—';
}

function displayTime(digits) {
  const formatted = formatTimeField(digits);
  return formatted || '—';
}

function formatDateTimeRow(dateDigits, timeDigits) {
  const d = displayDate(dateDigits);
  const t = displayTime(timeDigits);
  if (d === '—' && t === '—') return '—';
  return `${d} ${t}`.trim();
}

function formatAirlineAndFlight(airline, flightNumber) {
  const parts = [airline, flightNumber].map((s) => (s || '').trim()).filter(Boolean);
  return parts.length > 0 ? parts.join(' ') : '—';
}

function buildDateTime(dateDigits, timeDigits) {
  const d = sanitizeDateDigits(dateDigits);
  const t = sanitizeTimeDigits(timeDigits);
  if (d.length !== 8 || t.length !== 4) return null;

  const day = parseInt(d.slice(0, 2), 10);
  const month = parseInt(d.slice(2, 4), 10) - 1;
  const year = parseInt(d.slice(4, 8), 10);
  const hour = parseInt(t.slice(0, 2), 10);
  const minute = parseInt(t.slice(2, 4), 10);

  if (
    month < 0 ||
    month > 11 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }

  const dt = new Date(year, month, day, hour, minute, 0, 0);
  if (
    dt.getFullYear() !== year ||
    dt.getMonth() !== month ||
    dt.getDate() !== day
  ) {
    return null;
  }
  return dt;
}

function calculateDiffArrivalMinusEmail(
  emailDateDigits,
  emailTimeDigits,
  arrivalDateDigits,
  arrivalTimeDigits
) {
  const emailDt = buildDateTime(emailDateDigits, emailTimeDigits);
  const arrivalDt = buildDateTime(arrivalDateDigits, arrivalTimeDigits);

  if (!emailDt || !arrivalDt) {
    return { valid: false, label: '—', totalMinutes: null };
  }

  const totalMinutes = Math.round(
    (arrivalDt.getTime() - emailDt.getTime()) / 60000
  );
  const sign = totalMinutes < 0 ? '-' : '';
  const absMin = Math.abs(totalMinutes);
  const hours = Math.floor(absMin / 60);
  const minutes = absMin % 60;

  return {
    valid: true,
    label: `${sign}${hours} Std. ${minutes} Min.`,
    totalMinutes,
  };
}

export default function App() {
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [flights, setFlights] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const [formModalVisible, setFormModalVisible] = useState(false);
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [settingsModalVisible, setSettingsModalVisible] = useState(false);

  const [selectedFlight, setSelectedFlight] = useState(null);
  const [editingId, setEditingId] = useState(null);

  // 1) Datum
  const [flightDate, setFlightDate] = useState('');
  // 2) Airline
  const [airline, setAirline] = useState('');
  // 3) Flugnummer
  const [flightNumber, setFlightNumber] = useState('');
  // 5) Empfang der E-Mail mit Datum und Uhrzeit
  const [emailDate, setEmailDate] = useState('');
  const [emailTime, setEmailTime] = useState('');
  // 6) Ankunftszeit und Datum
  const [arrivalDate, setArrivalDate] = useState('');
  const [arrivalTime, setArrivalTime] = useState('');
  // 7) Abflugszeit und Datum
  const [departureDate, setDepartureDate] = useState('');
  const [departureTime, setDepartureTime] = useState('');
  // 4) Optionale Zusatzinfofelder
  const [extraFields, setExtraFields] = useState([]);

  const theme = isDarkMode ? THEMES.dark : THEMES.light;

  const liveDiff = useMemo(
    () =>
      calculateDiffArrivalMinusEmail(
        emailDate,
        emailTime,
        arrivalDate,
        arrivalTime
      ),
    [emailDate, emailTime, arrivalDate, arrivalTime]
  );

  useEffect(() => {
    const loadData = async () => {
      try {
        const savedTheme = await AsyncStorage.getItem(STORAGE_KEYS.THEME);
        if (savedTheme !== null) {
          setIsDarkMode(savedTheme === 'dark');
        }
        const savedFlights = await AsyncStorage.getItem(STORAGE_KEYS.FLIGHTS);
        if (savedFlights !== null) {
          setFlights(JSON.parse(savedFlights));
        } else {
          setFlights([]);
        }
      } catch (e) {
        Alert.alert('Fehler', 'Daten konnten nicht geladen werden.');
      } finally {
        setIsLoading(false);
      }
    };
    loadData();
  }, []);

  const handleToggleTheme = async (value) => {
    setIsDarkMode(value);
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.THEME, value ? 'dark' : 'light');
    } catch (e) {
      console.error(e);
    }
  };

  const persistFlights = async (nextList) => {
    setFlights(nextList);
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.FLIGHTS, JSON.stringify(nextList));
    } catch (e) {
      Alert.alert('Speicherfehler', 'Daten konnten nicht gespeichert werden.');
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setFlightDate('');
    setAirline('');
    setFlightNumber('');
    setEmailDate('');
    setEmailTime('');
    setArrivalDate('');
    setArrivalTime('');
    setDepartureDate('');
    setDepartureTime('');
    setExtraFields([]);
  };

  const openNewForm = () => {
    resetForm();
    setFormModalVisible(true);
  };

  const openEditForm = (item) => {
    setEditingId(item.id);
    setFlightDate(item.flightDate || '');
    setAirline(item.airline || '');
    setFlightNumber(item.flightNumber || '');
    setEmailDate(item.emailDate || '');
    setEmailTime(item.emailTime || '');
    setArrivalDate(item.arrivalDate || '');
    setArrivalTime(item.arrivalTime || '');
    setDepartureDate(item.departureDate || '');
    setDepartureTime(item.departureTime || '');
    setExtraFields(Array.isArray(item.extraFields) ? item.extraFields : []);
    setDetailModalVisible(false);
    setFormModalVisible(true);
  };

  const addExtraField = () => {
    setExtraFields((prev) => [
      ...prev,
      { id: `${Date.now()}_${prev.length}`, label: '', value: '' },
    ]);
  };

  const updateExtraField = (id, key, text) => {
    setExtraFields((prev) =>
      prev.map((f) => (f.id === id ? { ...f, [key]: text } : f))
    );
  };

  const removeExtraField = (id) => {
    setExtraFields((prev) => prev.filter((f) => f.id !== id));
  };

  const handleSave = async () => {
    if (!flightNumber.trim() && !airline.trim() && !flightDate.trim()) {
      Alert.alert(
        'Hinweis',
        'Bitte gib mindestens Datum, Airline oder Flugnummer ein.'
      );
      return;
    }

    const cleanedExtras = extraFields
      .map((f) => ({
        id: f.id,
        label: f.label.trim(),
        value: f.value.trim(),
      }))
      .filter((f) => f.label || f.value);

    const diffCalc = calculateDiffArrivalMinusEmail(
      emailDate,
      emailTime,
      arrivalDate,
      arrivalTime
    );

    const record = {
      id: editingId || Date.now().toString(),
      flightDate: sanitizeDateDigits(flightDate),
      airline: airline.trim(),
      flightNumber: flightNumber.trim().toUpperCase(),
      emailDate: sanitizeDateDigits(emailDate),
      emailTime: sanitizeTimeDigits(emailTime),
      arrivalDate: sanitizeDateDigits(arrivalDate),
      arrivalTime: sanitizeTimeDigits(arrivalTime),
      departureDate: sanitizeDateDigits(departureDate),
      departureTime: sanitizeTimeDigits(departureTime),
      extraFields: cleanedExtras,
      diffLabel: diffCalc.label,
      diffMinutes: diffCalc.totalMinutes,
    };

    const updated = editingId
      ? flights.map((f) => (f.id === editingId ? record : f))
      : [record, ...flights];

    await persistFlights(updated);
    setFormModalVisible(false);
    resetForm();
  };

  const handleDelete = (id) => {
    Alert.alert('Eintrag löschen', 'Diesen Eintrag wirklich löschen?', [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Löschen',
        style: 'destructive',
        onPress: async () => {
          const updated = flights.filter((f) => f.id !== id);
          await persistFlights(updated);
          setDetailModalVisible(false);
        },
      },
    ]);
  };

  const handleResetDatabase = () => {
    Alert.alert(
      'Datenbank zurücksetzen',
      'Alle gespeicherten Einträge unwiderruflich löschen?',
      [
        { text: 'Abbrechen', style: 'cancel' },
        {
          text: 'Alles löschen',
          style: 'destructive',
          onPress: async () => {
            await persistFlights([]);
            setSettingsModalVisible(false);
          },
        },
      ]
    );
  };

  const filteredFlights = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return flights;
    return flights.filter((f) => {
      const extrasText = (f.extraFields || [])
        .map((x) => `${x.label} ${x.value}`)
        .join(' ');
      return [
        displayDate(f.flightDate),
        formatAirlineAndFlight(f.airline, f.flightNumber),
        f.airline,
        f.flightNumber,
        formatDateTimeRow(f.emailDate, f.emailTime),
        formatDateTimeRow(f.arrivalDate, f.arrivalTime),
        formatDateTimeRow(f.departureDate, f.departureTime),
        f.diffLabel,
        extrasText,
      ]
        .filter(Boolean)
        .some((val) => val.toLowerCase().includes(q));
    });
  }, [flights, searchQuery]);

  const renderItem = ({ item }) => {
    const diffInfo = calculateDiffArrivalMinusEmail(
      item.emailDate,
      item.emailTime,
      item.arrivalDate,
      item.arrivalTime
    );

    return (
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => {
          setSelectedFlight(item);
          setDetailModalVisible(true);
        }}
        style={[
          styles.card,
          { backgroundColor: theme.card, borderColor: theme.border },
        ]}
      >
        <View style={styles.cardTop}>
          <Text style={[styles.cardAirlineFlight, { color: theme.primary }]}>
            {formatAirlineAndFlight(item.airline, item.flightNumber)}
          </Text>
          <View style={[styles.datePill, { backgroundColor: theme.primarySoft }]}>
            <Text style={[styles.datePillText, { color: theme.primary }]}>
              {displayDate(item.flightDate)}
            </Text>
          </View>
        </View>

        <View style={[styles.divider, { borderColor: theme.border }]} />

        <View style={styles.metaBlock}>
          <View style={styles.alignedRow}>
            <Text style={[styles.rowLabel, { color: theme.textSecondary }]}>
              Empfang der E-Mail:
            </Text>
            <Text style={[styles.rowValue, { color: theme.text }]}>
              {formatDateTimeRow(item.emailDate, item.emailTime)}
            </Text>
          </View>

          <View style={styles.alignedRow}>
            <Text style={[styles.rowLabel, { color: theme.textSecondary }]}>
              Ankunftszeit und Datum:
            </Text>
            <Text style={[styles.rowValue, { color: theme.text }]}>
              {formatDateTimeRow(item.arrivalDate, item.arrivalTime)}
            </Text>
          </View>

          <View style={styles.alignedRow}>
            <Text style={[styles.rowLabel, { color: theme.textSecondary }]}>
              Abflugszeit und Datum:
            </Text>
            <Text style={[styles.rowValue, { color: theme.text }]}>
              {formatDateTimeRow(item.departureDate, item.departureTime)}
            </Text>
          </View>
        </View>

        <View style={[styles.diffBanner, { backgroundColor: theme.accentSoft }]}>
          <Text style={[styles.diffBannerLabel, { color: theme.accent }]}>
            Differenz:
          </Text>
          <Text style={[styles.diffBannerValue, { color: theme.accent }]}>
            {diffInfo.label}
          </Text>
        </View>

        {Array.isArray(item.extraFields) && item.extraFields.length > 0 ? (
          <View style={styles.extraListPreview}>
            {item.extraFields.map((ex) => (
              <Text
                key={ex.id}
                numberOfLines={1}
                style={[styles.extraPreview, { color: theme.textSecondary }]}
              >
                {ex.label ? `${ex.label}: ` : ''}
                {ex.value}
              </Text>
            ))}
          </View>
        ) : null}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView
        style={[styles.container, { backgroundColor: theme.bg }]}
        edges={['top', 'left', 'right']}
      >
        <StatusBar barStyle="light-content" backgroundColor={theme.headerBg} />

        <View style={[styles.header, { backgroundColor: theme.headerBg }]}>
          <View>
            <Text style={styles.headerTag}>FLUGDATENBANK</Text>
            <Text style={[styles.headerTitle, { color: theme.headerText }]}>
              Flugdatenbank
            </Text>
          </View>

          <TouchableOpacity
            onPress={() => setSettingsModalVisible(true)}
            style={styles.gearBtn}
            accessibilityLabel="Einstellungen"
          >
            <Text style={styles.gearIcon}>⚙️</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.topBar}>
          <TextInput
            style={[
              styles.searchInput,
              {
                backgroundColor: theme.card,
                color: theme.text,
                borderColor: theme.border,
              },
            ]}
            placeholder="Suchen..."
            placeholderTextColor={theme.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          <Text style={[styles.countText, { color: theme.textSecondary }]}>
            Einträge: {filteredFlights.length}
          </Text>
        </View>

        {isLoading ? (
          <View style={styles.centerBox}>
            <Text style={{ color: theme.textSecondary }}>Lade Daten...</Text>
          </View>
        ) : (
          <FlatList
            data={filteredFlights}
            keyExtractor={(item) => item.id}
            renderItem={renderItem}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <View style={styles.centerBox}>
                <Text style={[styles.emptyTitle, { color: theme.text }]}>
                  Keine Einträge vorhanden
                </Text>
                <Text style={[styles.emptySub, { color: theme.textSecondary }]}>
                  Tippe unten rechts auf „+“, um einen Eintrag anzulegen.
                </Text>
              </View>
            }
          />
        )}

        <TouchableOpacity
          onPress={openNewForm}
          activeOpacity={0.85}
          style={[styles.fab, { backgroundColor: theme.primary }]}
        >
          <Text style={styles.fabPlus}>+</Text>
        </TouchableOpacity>

        {/* ======================================================
            MODAL: EINGABEFELDER
        ====================================================== */}
        <Modal
          visible={formModalVisible}
          animationType="slide"
          transparent={true}
          onRequestClose={() => setFormModalVisible(false)}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.modalBackdrop}
          >
            <View
              style={[
                styles.modalSheet,
                { backgroundColor: theme.card, borderColor: theme.border },
              ]}
            >
              <View style={styles.modalHead}>
                <Text style={[styles.modalTitle, { color: theme.text }]}>
                  {editingId ? 'Eintrag bearbeiten' : 'Neuer Eintrag'}
                </Text>
                <TouchableOpacity onPress={() => setFormModalVisible(false)}>
                  <Text style={[styles.cancelText, { color: theme.primary }]}>
                    Schließen
                  </Text>
                </TouchableOpacity>
              </View>

              <ScrollView showsVerticalScrollIndicator={false}>
                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  Datum
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.inputBg,
                      color: theme.text,
                      borderColor: theme.border,
                    },
                  ]}
                  placeholder="DD.MM.JJJJ"
                  placeholderTextColor={theme.textMuted}
                  keyboardType="numeric"
                  maxLength={10}
                  value={formatDateField(flightDate)}
                  onChangeText={(t) => setFlightDate(sanitizeDateDigits(t))}
                />

                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  Airline
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.inputBg,
                      color: theme.text,
                      borderColor: theme.border,
                    },
                  ]}
                  placeholder="Airline"
                  placeholderTextColor={theme.textMuted}
                  value={airline}
                  onChangeText={setAirline}
                />

                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  Flugnummer
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.inputBg,
                      color: theme.text,
                      borderColor: theme.border,
                    },
                  ]}
                  placeholder="Flugnummer"
                  placeholderTextColor={theme.textMuted}
                  autoCapitalize="characters"
                  value={flightNumber}
                  onChangeText={setFlightNumber}
                />

                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  Empfang der E-Mail mit Datum und Uhrzeit
                </Text>
                <View style={styles.twoCol}>
                  <TextInput
                    style={[
                      styles.input,
                      styles.halfInput,
                      {
                        backgroundColor: theme.inputBg,
                        color: theme.text,
                        borderColor: theme.border,
                      },
                    ]}
                    placeholder="DD.MM.JJJJ"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="numeric"
                    maxLength={10}
                    value={formatDateField(emailDate)}
                    onChangeText={(t) => setEmailDate(sanitizeDateDigits(t))}
                  />
                  <TextInput
                    style={[
                      styles.input,
                      styles.halfInput,
                      {
                        backgroundColor: theme.inputBg,
                        color: theme.text,
                        borderColor: theme.border,
                      },
                    ]}
                    placeholder="HH:MM"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="numeric"
                    maxLength={5}
                    value={formatTimeField(emailTime)}
                    onChangeText={(t) => setEmailTime(sanitizeTimeDigits(t))}
                  />
                </View>

                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  Ankunftszeit und Datum
                </Text>
                <View style={styles.twoCol}>
                  <TextInput
                    style={[
                      styles.input,
                      styles.halfInput,
                      {
                        backgroundColor: theme.inputBg,
                        color: theme.text,
                        borderColor: theme.border,
                      },
                    ]}
                    placeholder="DD.MM.JJJJ"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="numeric"
                    maxLength={10}
                    value={formatDateField(arrivalDate)}
                    onChangeText={(t) => setArrivalDate(sanitizeDateDigits(t))}
                  />
                  <TextInput
                    style={[
                      styles.input,
                      styles.halfInput,
                      {
                        backgroundColor: theme.inputBg,
                        color: theme.text,
                        borderColor: theme.border,
                      },
                    ]}
                    placeholder="HH:MM"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="numeric"
                    maxLength={5}
                    value={formatTimeField(arrivalTime)}
                    onChangeText={(t) => setArrivalTime(sanitizeTimeDigits(t))}
                  />
                </View>

                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  Abflugszeit und Datum
                </Text>
                <View style={styles.twoCol}>
                  <TextInput
                    style={[
                      styles.input,
                      styles.halfInput,
                      {
                        backgroundColor: theme.inputBg,
                        color: theme.text,
                        borderColor: theme.border,
                      },
                    ]}
                    placeholder="DD.MM.JJJJ"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="numeric"
                    maxLength={10}
                    value={formatDateField(departureDate)}
                    onChangeText={(t) => setDepartureDate(sanitizeDateDigits(t))}
                  />
                  <TextInput
                    style={[
                      styles.input,
                      styles.halfInput,
                      {
                        backgroundColor: theme.inputBg,
                        color: theme.text,
                        borderColor: theme.border,
                      },
                    ]}
                    placeholder="HH:MM"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="numeric"
                    maxLength={5}
                    value={formatTimeField(departureTime)}
                    onChangeText={(t) => setDepartureTime(sanitizeTimeDigits(t))}
                  />
                </View>

                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  Differenz Stunden und Minuten zwischen Ankunft und E-Mail-Empfang
                </Text>
                <View
                  style={[
                    styles.calcBox,
                    {
                      backgroundColor: theme.accentSoft,
                      borderColor: theme.accent,
                    },
                  ]}
                >
                  <Text style={[styles.calcValue, { color: theme.accent }]}>
                    {liveDiff.label}
                  </Text>
                </View>

                <View style={styles.extraHeaderRow}>
                  <Text
                    style={[
                      styles.label,
                      { color: theme.textSecondary, marginTop: 0, marginBottom: 0 },
                    ]}
                  >
                    Zusatzinfofelder
                  </Text>
                  <TouchableOpacity
                    onPress={addExtraField}
                    style={[styles.addExtraBtn, { backgroundColor: theme.primarySoft }]}
                  >
                    <Text style={[styles.addExtraBtnText, { color: theme.primary }]}>
                      + Feld hinzufügen
                    </Text>
                  </TouchableOpacity>
                </View>

                {extraFields.map((field) => (
                  <View
                    key={field.id}
                    style={[
                      styles.extraRowCard,
                      { backgroundColor: theme.inputBg, borderColor: theme.border },
                    ]}
                  >
                    <View style={styles.extraTopRow}>
                      <TextInput
                        style={[
                          styles.input,
                          styles.extraLabelInput,
                          {
                            backgroundColor: theme.card,
                            color: theme.text,
                            borderColor: theme.border,
                          },
                        ]}
                        placeholder="Bezeichnung"
                        placeholderTextColor={theme.textMuted}
                        value={field.label}
                        onChangeText={(t) => updateExtraField(field.id, 'label', t)}
                      />
                      <TouchableOpacity
                        onPress={() => removeExtraField(field.id)}
                        style={[styles.removeBtn, { backgroundColor: theme.danger }]}
                      >
                        <Text style={styles.removeBtnText}>✕</Text>
                      </TouchableOpacity>
                    </View>
                    <TextInput
                      style={[
                        styles.input,
                        {
                          backgroundColor: theme.card,
                          color: theme.text,
                          borderColor: theme.border,
                          marginBottom: 0,
                        },
                      ]}
                      placeholder="Inhalt"
                      placeholderTextColor={theme.textMuted}
                      value={field.value}
                      onChangeText={(t) => updateExtraField(field.id, 'value', t)}
                    />
                  </View>
                ))}

                <TouchableOpacity
                  onPress={handleSave}
                  style={[styles.saveBtn, { backgroundColor: theme.primary }]}
                >
                  <Text style={styles.saveBtnText}>
                    {editingId ? 'Änderungen speichern' : 'Eintrag speichern'}
                  </Text>
                </TouchableOpacity>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {/* ======================================================
            MODAL: DETAILANSICHT
        ====================================================== */}
        <Modal
          visible={detailModalVisible}
          animationType="fade"
          transparent={true}
          onRequestClose={() => setDetailModalVisible(false)}
        >
          <View style={styles.detailBackdrop}>
            {selectedFlight && (
              <View
                style={[
                  styles.detailCard,
                  { backgroundColor: theme.card, borderColor: theme.border },
                ]}
              >
                <View style={styles.modalHead}>
                  <Text style={[styles.modalTitle, { color: theme.primary }]}>
                    {formatAirlineAndFlight(
                      selectedFlight.airline,
                      selectedFlight.flightNumber
                    )}
                  </Text>
                  <TouchableOpacity onPress={() => setDetailModalVisible(false)}>
                    <Text style={[styles.cancelText, { color: theme.textSecondary }]}>
                      ✕
                    </Text>
                  </TouchableOpacity>
                </View>

                <ScrollView showsVerticalScrollIndicator={false}>
                  <View style={styles.detailRowAligned}>
                    <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>
                      Datum:
                    </Text>
                    <Text style={[styles.detailVal, { color: theme.text }]}>
                      {displayDate(selectedFlight.flightDate)}
                    </Text>
                  </View>

                  <View style={styles.detailRowAligned}>
                    <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>
                      Airline und Flugnummer:
                    </Text>
                    <Text style={[styles.detailVal, { color: theme.text }]}>
                      {formatAirlineAndFlight(
                        selectedFlight.airline,
                        selectedFlight.flightNumber
                      )}
                    </Text>
                  </View>

                  <View style={styles.detailRowAligned}>
                    <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>
                      Empfang der E-Mail:
                    </Text>
                    <Text style={[styles.detailVal, { color: theme.text }]}>
                      {formatDateTimeRow(
                        selectedFlight.emailDate,
                        selectedFlight.emailTime
                      )}
                    </Text>
                  </View>

                  <View style={styles.detailRowAligned}>
                    <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>
                      Ankunftszeit und Datum:
                    </Text>
                    <Text style={[styles.detailVal, { color: theme.text }]}>
                      {formatDateTimeRow(
                        selectedFlight.arrivalDate,
                        selectedFlight.arrivalTime
                      )}
                    </Text>
                  </View>

                  <View style={styles.detailRowAligned}>
                    <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>
                      Abflugszeit und Datum:
                    </Text>
                    <Text style={[styles.detailVal, { color: theme.text }]}>
                      {formatDateTimeRow(
                        selectedFlight.departureDate,
                        selectedFlight.departureTime
                      )}
                    </Text>
                  </View>

                  <View style={styles.detailRowAligned}>
                    <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>
                      Differenz:
                    </Text>
                    <Text style={[styles.detailValBold, { color: theme.accent }]}>
                      {
                        calculateDiffArrivalMinusEmail(
                          selectedFlight.emailDate,
                          selectedFlight.emailTime,
                          selectedFlight.arrivalDate,
                          selectedFlight.arrivalTime
                        ).label
                      }
                    </Text>
                  </View>

                  {Array.isArray(selectedFlight.extraFields) &&
                  selectedFlight.extraFields.length > 0 ? (
                    <View
                      style={[
                        styles.subBox,
                        { backgroundColor: theme.inputBg, borderColor: theme.border },
                      ]}
                    >
                      <Text
                        style={[styles.subText, styles.bold, { color: theme.text }]}
                      >
                        Zusatzinfofelder
                      </Text>
                      {selectedFlight.extraFields.map((ex) => (
                        <Text
                          key={ex.id}
                          style={[styles.subText, { color: theme.text }]}
                        >
                          {ex.label ? `${ex.label}: ` : ''}
                          {ex.value}
                        </Text>
                      ))}
                    </View>
                  ) : null}
                </ScrollView>

                <View style={styles.detailBtns}>
                  <TouchableOpacity
                    onPress={() => openEditForm(selectedFlight)}
                    style={[styles.actionBtn, { backgroundColor: theme.primary }]}
                  >
                    <Text style={styles.actionBtnText}>Bearbeiten</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleDelete(selectedFlight.id)}
                    style={[styles.actionBtn, { backgroundColor: theme.danger }]}
                  >
                    <Text style={styles.actionBtnText}>Löschen</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        </Modal>

        {/* ======================================================
            MODAL: EINSTELLUNGEN, HANDBUCH & ENTWICKLER
        ====================================================== */}
        <Modal
          visible={settingsModalVisible}
          animationType="slide"
          transparent={true}
          onRequestClose={() => setSettingsModalVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View
              style={[
                styles.modalSheet,
                { backgroundColor: theme.card, borderColor: theme.border },
              ]}
            >
              <View style={styles.modalHead}>
                <Text style={[styles.modalTitle, { color: theme.text }]}>
                  ⚙️ Einstellungen
                </Text>
                <TouchableOpacity onPress={() => setSettingsModalVisible(false)}>
                  <Text style={[styles.cancelText, { color: theme.primary }]}>
                    Fertig
                  </Text>
                </TouchableOpacity>
              </View>

              <ScrollView showsVerticalScrollIndicator={false}>
                <View
                  style={[
                    styles.box,
                    { backgroundColor: theme.inputBg, borderColor: theme.border },
                  ]}
                >
                  <Text style={[styles.boxTitle, { color: theme.primary }]}>
                    ERSCHEINUNGSBILD
                  </Text>
                  <View style={styles.switchRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.switchLabel, { color: theme.text }]}>
                        Dunkelmodus
                      </Text>
                      <Text style={{ fontSize: 12, color: theme.textSecondary }}>
                        {isDarkMode ? 'Aktiviert' : 'Deaktiviert'}
                      </Text>
                    </View>
                    <Switch
                      value={isDarkMode}
                      onValueChange={handleToggleTheme}
                      trackColor={{ false: '#CBD5E1', true: theme.primary }}
                      thumbColor="#FFFFFF"
                    />
                  </View>
                </View>

                <View
                  style={[
                    styles.box,
                    { backgroundColor: theme.inputBg, borderColor: theme.border },
                  ]}
                >
                  <Text style={[styles.boxTitle, { color: theme.primary }]}>
                    BENUTZERHANDBUCH
                  </Text>
                  <Text style={[styles.guideText, { color: theme.textSecondary }]}>
                    • Datum einfach als Ziffernfolge eingeben – es erscheint direkt im Feld als DD.MM.JJJJ.
                  </Text>
                  <Text style={[styles.guideText, { color: theme.textSecondary }]}>
                    • Uhrzeit einfach als Ziffernfolge eingeben – sie erscheint direkt im Feld als HH:MM.
                  </Text>
                  <Text style={[styles.guideText, { color: theme.textSecondary }]}>
                    • Datum und Uhrzeiten werden auf gespeicherten Flügen bündig auf einer Reihe dargestellt.
                  </Text>
                  <Text style={[styles.guideText, { color: theme.textSecondary }]}>
                    • Zusatzinfofelder können am Ende des Formulars optional über „+ Feld hinzufügen“ ergänzt werden.
                  </Text>
                  <Text style={[styles.guideText, { color: theme.textSecondary }]}>
                    • Alle Daten bleiben lokal über AsyncStorage gespeichert.
                  </Text>
                </View>

                <View
                  style={[
                    styles.box,
                    { backgroundColor: theme.inputBg, borderColor: theme.border },
                  ]}
                >
                  <Text style={[styles.boxTitle, { color: theme.primary }]}>
                    ENTWICKLERINFORMATIONEN
                  </Text>
                  <Text style={[styles.devText, { color: theme.text }]}>
                    Entwickler: Özgür Cetin
                  </Text>
                  <Text style={[styles.devText, { color: theme.text }]}>
                    E-Mail: ozgur.cetin@web.de
                  </Text>
                </View>

                <TouchableOpacity
                  onPress={handleResetDatabase}
                  style={[styles.resetBtn, { borderColor: theme.danger }]}
                >
                  <Text style={{ color: theme.danger, fontWeight: '700' }}>
                    Datenbank komplett leeren
                  </Text>
                </TouchableOpacity>
              </ScrollView>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTag: {
    color: '#38BDF8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  headerTitle: { fontSize: 24, fontWeight: '800', marginTop: 2 },
  gearBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.12)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  gearIcon: { fontSize: 20 },
  topBar: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  searchInput: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 14,
  },
  countText: { fontSize: 12, fontWeight: '600', marginTop: 8 },
  listContent: { padding: 16, paddingBottom: 100 },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    marginBottom: 12,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  cardAirlineFlight: { fontSize: 18, fontWeight: '800', flex: 1 },
  datePill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  datePillText: { fontSize: 12, fontWeight: '700' },
  divider: { borderBottomWidth: 1, marginVertical: 10 },
  metaBlock: { gap: 6 },
  alignedRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  rowLabel: {
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
  rowValue: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  bold: { fontWeight: '700' },
  diffBanner: {
    marginTop: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  diffBannerLabel: { fontSize: 12, fontWeight: '700' },
  diffBannerValue: { fontSize: 14, fontWeight: '800' },
  extraListPreview: { marginTop: 8, gap: 2 },
  extraPreview: { fontSize: 12 },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 58,
    height: 58,
    borderRadius: 29,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 5,
  },
  fabPlus: { color: '#FFFFFF', fontSize: 30, lineHeight: 32 },
  centerBox: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
  },
  emptyTitle: { fontSize: 17, fontWeight: '700', marginBottom: 6 },
  emptySub: { fontSize: 13, textAlign: 'center' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    height: '90%',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    padding: 20,
  },
  modalHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: { fontSize: 20, fontWeight: '800' },
  cancelText: { fontSize: 15, fontWeight: '700' },
  label: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 14,
    marginBottom: 6,
  },
  input: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
    marginBottom: 6,
  },
  twoCol: { flexDirection: 'row', gap: 8 },
  halfInput: { flex: 1 },
  calcBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginTop: 2,
  },
  calcValue: { fontSize: 18, fontWeight: '800' },
  extraHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 18,
    marginBottom: 8,
  },
  addExtraBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  addExtraBtnText: { fontSize: 12, fontWeight: '700' },
  extraRowCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
  },
  extraTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  extraLabelInput: { flex: 1, marginBottom: 0 },
  removeBtn: {
    width: 36,
    height: 44,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  removeBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  saveBtn: {
    height: 48,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 32,
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  detailBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    padding: 20,
  },
  detailCard: {
    maxHeight: '85%',
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
  },
  detailRowAligned: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  detailLabel: {
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
  detailVal: {
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  detailValBold: {
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  subBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginTop: 4,
    marginBottom: 10,
    gap: 4,
  },
  subText: { fontSize: 13 },
  detailBtns: { flexDirection: 'row', gap: 10, marginTop: 14 },
  actionBtn: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionBtnText: { color: '#FFFFFF', fontWeight: '700' },
  box: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: 14,
  },
  boxTitle: { fontSize: 12, fontWeight: '800', marginBottom: 8 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  switchLabel: { fontSize: 15, fontWeight: '700' },
  guideText: { fontSize: 13, lineHeight: 19, marginBottom: 6 },
  devText: { fontSize: 14, marginBottom: 4 },
  resetBtn: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 28,
  },
});
