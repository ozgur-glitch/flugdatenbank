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

// Neuer Speicher-Schlüssel (v2 nach Reset der Datenbankstruktur)
const STORAGE_KEYS = {
  FLIGHTS: '@flugdatenbank_v2_flights',
  THEME: '@flugdatenbank_v2_theme',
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

// Parst Datum & Uhrzeit im Format "DD.MM.YYYY HH:mm" (z.B. "15.05.2025 14:30")
function parseDateTimeDE(str) {
  if (!str || typeof str !== 'string') return null;
  const match = str
    .trim()
    .match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})\s+(\d{1,2}):(\d{2})$/);
  if (!match) return null;

  const day = parseInt(match[1], 10);
  const month = parseInt(match[2], 10) - 1;
  const year = parseInt(match[3], 10);
  const hour = parseInt(match[4], 10);
  const minute = parseInt(match[5], 10);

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

// Berechnet Punkt 8: Differenz in Stunden und Minuten zwischen Punkt 6 (Ankunft) und Punkt 5 (E-Mail-Empfang)
function calculateDiffArrivalMinusEmail(emailReceivedStr, arrivalStr) {
  const emailDate = parseDateTimeDE(emailReceivedStr);
  const arrivalDate = parseDateTimeDE(arrivalStr);

  if (!emailDate || !arrivalDate) {
    return {
      valid: false,
      label: '—',
      totalMinutes: null,
    };
  }

  const diffMs = arrivalDate.getTime() - emailDate.getTime();
  const totalMinutes = Math.round(diffMs / 60000);
  const sign = totalMinutes < 0 ? '-' : '';
  const absMinutes = Math.abs(totalMinutes);
  const hours = Math.floor(absMinutes / 60);
  const minutes = absMinutes % 60;

  return {
    valid: true,
    label: `${sign}${hours} Std. ${minutes} Min.`,
    totalMinutes,
  };
}

export default function App() {
  const [isDarkMode, setIsDarkMode] = useState(false); // Standard: Hellmodus
  const [flights, setFlights] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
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
  // 4) Zusatzinfofelder
  const [routeInfo, setRouteInfo] = useState('');
  const [aircraftInfo, setAircraftInfo] = useState('');
  const [seatInfo, setSeatInfo] = useState('');
  const [extraNotes, setExtraNotes] = useState('');
  // 5) Empfang der E-Mail mit Datum und Uhrzeit
  const [emailReceivedAt, setEmailReceivedAt] = useState('');
  // 6) Ankunftszeit und Datum
  const [arrivalAt, setArrivalAt] = useState('');
  // 7) Abflugszeit und Datum
  const [departureAt, setDepartureAt] = useState('');

  const theme = isDarkMode ? THEMES.dark : THEMES.light;

  // 8) Live-Berechnung der Differenz (Punkt 6 minus Punkt 5)
  const liveDiff = useMemo(
    () => calculateDiffArrivalMinusEmail(emailReceivedAt, arrivalAt),
    [emailReceivedAt, arrivalAt]
  );

  // Laden aus AsyncStorage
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
    setRouteInfo('');
    setAircraftInfo('');
    setSeatInfo('');
    setExtraNotes('');
    setEmailReceivedAt('');
    setArrivalAt('');
    setDepartureAt('');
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
    setRouteInfo(item.routeInfo || '');
    setAircraftInfo(item.aircraftInfo || '');
    setSeatInfo(item.seatInfo || '');
    setExtraNotes(item.extraNotes || '');
    setEmailReceivedAt(item.emailReceivedAt || '');
    setArrivalAt(item.arrivalAt || '');
    setDepartureAt(item.departureAt || '');
    setDetailModalVisible(false);
    setFormModalVisible(true);
  };

  const handleSave = async () => {
    if (!flightNumber.trim() && !airline.trim() && !flightDate.trim()) {
      Alert.alert(
        'Hinweis',
        'Bitte gib mindestens Datum, Airline oder Flugnummer ein.'
      );
      return;
    }

    const diffCalc = calculateDiffArrivalMinusEmail(emailReceivedAt, arrivalAt);

    const record = {
      id: editingId || Date.now().toString(),
      flightDate: flightDate.trim(),
      airline: airline.trim(),
      flightNumber: flightNumber.trim().toUpperCase(),
      routeInfo: routeInfo.trim(),
      aircraftInfo: aircraftInfo.trim(),
      seatInfo: seatInfo.trim(),
      extraNotes: extraNotes.trim(),
      emailReceivedAt: emailReceivedAt.trim(),
      arrivalAt: arrivalAt.trim(),
      departureAt: departureAt.trim(),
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
    return flights.filter((f) =>
      [
        f.flightDate,
        f.airline,
        f.flightNumber,
        f.routeInfo,
        f.aircraftInfo,
        f.seatInfo,
        f.extraNotes,
        f.emailReceivedAt,
        f.arrivalAt,
        f.departureAt,
        f.diffLabel,
      ]
        .filter(Boolean)
        .some((val) => val.toLowerCase().includes(q))
    );
  }, [flights, searchQuery]);

  const renderItem = ({ item }) => {
    const diffInfo = calculateDiffArrivalMinusEmail(
      item.emailReceivedAt,
      item.arrivalAt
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
          <View>
            <Text style={[styles.cardAirline, { color: theme.textSecondary }]}>
              {item.airline || 'Airline —'}
            </Text>
            <Text style={[styles.cardFlightNo, { color: theme.primary }]}>
              {item.flightNumber || 'Flugnr. —'}
            </Text>
          </View>
          <View
            style={[
              styles.datePill,
              { backgroundColor: theme.primarySoft },
            ]}
          >
            <Text style={[styles.datePillText, { color: theme.primary }]}>
              {item.flightDate || 'Datum —'}
            </Text>
          </View>
        </View>

        <View style={[styles.divider, { borderColor: theme.border }]} />

        <View style={styles.metaBlock}>
          <Text style={[styles.metaLine, { color: theme.text }]}>
            <Text style={styles.bold}>5) E-Mail-Empfang: </Text>
            {item.emailReceivedAt || '—'}
          </Text>
          <Text style={[styles.metaLine, { color: theme.text }]}>
            <Text style={styles.bold}>7) Abflug: </Text>
            {item.departureAt || '—'}
          </Text>
          <Text style={[styles.metaLine, { color: theme.text }]}>
            <Text style={styles.bold}>6) Ankunft: </Text>
            {item.arrivalAt || '—'}
          </Text>
        </View>

        <View
          style={[
            styles.diffBanner,
            { backgroundColor: theme.accentSoft },
          ]}
        >
          <Text style={[styles.diffBannerLabel, { color: theme.accent }]}>
            8) Differenz (6 − 5):
          </Text>
          <Text style={[styles.diffBannerValue, { color: theme.accent }]}>
            {diffInfo.label}
          </Text>
        </View>

        {(item.routeInfo || item.aircraftInfo || item.seatInfo || item.extraNotes) ? (
          <Text
            numberOfLines={2}
            style={[styles.extraPreview, { color: theme.textSecondary }]}
          >
            4) Zusatz:{' '}
            {[item.routeInfo, item.aircraftInfo, item.seatInfo, item.extraNotes]
              .filter(Boolean)
              .join(' • ')}
          </Text>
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

        {/* HEADER */}
        <View style={[styles.header, { backgroundColor: theme.headerBg }]}>
          <View>
            <Text style={styles.headerTag}>FLUGDATENBANK v2</Text>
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

        {/* SUCHE & ANZAHL */}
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
            placeholder="Suchen (Datum, Airline, Flugnr., Zeit, Zusatz)..."
            placeholderTextColor={theme.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          <Text style={[styles.countText, { color: theme.textSecondary }]}>
            Einträge gesamt: {filteredFlights.length}
          </Text>
        </View>

        {/* LISTE */}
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
                  Noch keine Einträge vorhanden
                </Text>
                <Text style={[styles.emptySub, { color: theme.textSecondary }]}>
                  Tippe unten rechts auf „+“, um einen neuen Datensatz anzulegen.
                </Text>
              </View>
            }
          />
        )}

        {/* FAB */}
        <TouchableOpacity
          onPress={openNewForm}
          activeOpacity={0.85}
          style={[styles.fab, { backgroundColor: theme.primary }]}
        >
          <Text style={styles.fabPlus}>+</Text>
        </TouchableOpacity>

        {/* ======================================================
            MODAL: EINGABEFELDER (1 BIS 8)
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
                {/* 1) Datum */}
                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  1) Datum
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
                  placeholder="z.B. 15.05.2025"
                  placeholderTextColor={theme.textMuted}
                  value={flightDate}
                  onChangeText={setFlightDate}
                />

                {/* 2) Airline */}
                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  2) Airline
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
                  placeholder="z.B. Lufthansa"
                  placeholderTextColor={theme.textMuted}
                  value={airline}
                  onChangeText={setAirline}
                />

                {/* 3) Flugnummer */}
                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  3) Flugnummer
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
                  placeholder="z.B. LH400"
                  placeholderTextColor={theme.textMuted}
                  autoCapitalize="characters"
                  value={flightNumber}
                  onChangeText={setFlightNumber}
                />

                {/* 4) Zusatzinfofelder */}
                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  4) Zusatzinfofelder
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
                  placeholder="Zusatzinfo A: Route / Flughäfen (z.B. FRA -> JFK)"
                  placeholderTextColor={theme.textMuted}
                  value={routeInfo}
                  onChangeText={setRouteInfo}
                />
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
                    placeholder="Zusatzinfo B: Flugzeug"
                    placeholderTextColor={theme.textMuted}
                    value={aircraftInfo}
                    onChangeText={setAircraftInfo}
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
                    placeholder="Zusatzinfo C: Sitz / Gate"
                    placeholderTextColor={theme.textMuted}
                    value={seatInfo}
                    onChangeText={setSeatInfo}
                  />
                </View>
                <TextInput
                  style={[
                    styles.input,
                    styles.multiline,
                    {
                      backgroundColor: theme.inputBg,
                      color: theme.text,
                      borderColor: theme.border,
                    },
                  ]}
                  placeholder="Zusatzinfo D: Freitext / Notizen..."
                  placeholderTextColor={theme.textMuted}
                  multiline
                  numberOfLines={3}
                  value={extraNotes}
                  onChangeText={setExtraNotes}
                />

                {/* 5) Empfang der E-Mail mit Datum und Uhrzeit */}
                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  5) Empfang der E-Mail mit Datum und Uhrzeit (TT.MM.JJJJ HH:MM)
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
                  placeholder="z.B. 14.05.2025 09:15"
                  placeholderTextColor={theme.textMuted}
                  value={emailReceivedAt}
                  onChangeText={setEmailReceivedAt}
                />

                {/* 6) Ankunftszeit und Datum */}
                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  6) Ankunftszeit und Datum (TT.MM.JJJJ HH:MM)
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
                  placeholder="z.B. 15.05.2025 18:45"
                  placeholderTextColor={theme.textMuted}
                  value={arrivalAt}
                  onChangeText={setArrivalAt}
                />

                {/* 7) Abflugszeit und Datum */}
                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  7) Abflugszeit und Datum (TT.MM.JJJJ HH:MM)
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
                  placeholder="z.B. 15.05.2025 10:10"
                  placeholderTextColor={theme.textMuted}
                  value={departureAt}
                  onChangeText={setDepartureAt}
                />

                {/* 8) Differenz der Stunden und Minuten zwischen Punkt 6 und Punkt 5 */}
                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  8) Differenz Stunden & Minuten zwischen 6) und 5)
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
                  <Text style={[styles.calcHint, { color: theme.textSecondary }]}>
                    {liveDiff.valid
                      ? 'Automatisch berechnet: Punkt 6 (Ankunft) minus Punkt 5 (E-Mail-Empfang)'
                      : 'Format TT.MM.JJJJ HH:MM bei 5) und 6) eingeben, um die Differenz zu berechnen'}
                  </Text>
                </View>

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
                    {selectedFlight.flightNumber || 'Eintrag'}
                  </Text>
                  <TouchableOpacity onPress={() => setDetailModalVisible(false)}>
                    <Text style={[styles.cancelText, { color: theme.textSecondary }]}>
                      ✕
                    </Text>
                  </TouchableOpacity>
                </View>

                <ScrollView showsVerticalScrollIndicator={false}>
                  <Text style={[styles.detailItem, { color: theme.text }]}>
                    <Text style={styles.bold}>1) Datum: </Text>
                    {selectedFlight.flightDate || '—'}
                  </Text>
                  <Text style={[styles.detailItem, { color: theme.text }]}>
                    <Text style={styles.bold}>2) Airline: </Text>
                    {selectedFlight.airline || '—'}
                  </Text>
                  <Text style={[styles.detailItem, { color: theme.text }]}>
                    <Text style={styles.bold}>3) Flugnummer: </Text>
                    {selectedFlight.flightNumber || '—'}
                  </Text>
                  <Text style={[styles.detailItem, { color: theme.text }]}>
                    <Text style={styles.bold}>4) Zusatzinfofelder:</Text>
                  </Text>
                  <View
                    style={[
                      styles.subBox,
                      { backgroundColor: theme.inputBg, borderColor: theme.border },
                    ]}
                  >
                    <Text style={[styles.subText, { color: theme.text }]}>
                      Route: {selectedFlight.routeInfo || '—'}
                    </Text>
                    <Text style={[styles.subText, { color: theme.text }]}>
                      Flugzeug: {selectedFlight.aircraftInfo || '—'}
                    </Text>
                    <Text style={[styles.subText, { color: theme.text }]}>
                      Sitz / Gate: {selectedFlight.seatInfo || '—'}
                    </Text>
                    <Text style={[styles.subText, { color: theme.text }]}>
                      Notizen: {selectedFlight.extraNotes || '—'}
                    </Text>
                  </View>

                  <Text style={[styles.detailItem, { color: theme.text }]}>
                    <Text style={styles.bold}>5) E-Mail-Empfang: </Text>
                    {selectedFlight.emailReceivedAt || '—'}
                  </Text>
                  <Text style={[styles.detailItem, { color: theme.text }]}>
                    <Text style={styles.bold}>6) Ankunft: </Text>
                    {selectedFlight.arrivalAt || '—'}
                  </Text>
                  <Text style={[styles.detailItem, { color: theme.text }]}>
                    <Text style={styles.bold}>7) Abflug: </Text>
                    {selectedFlight.departureAt || '—'}
                  </Text>
                  <Text style={[styles.detailItem, { color: theme.accent }]}>
                    <Text style={styles.bold}>8) Differenz (6 − 5): </Text>
                    {
                      calculateDiffArrivalMinusEmail(
                        selectedFlight.emailReceivedAt,
                        selectedFlight.arrivalAt
                      ).label
                    }
                  </Text>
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
                {/* DARK / LIGHT MODE */}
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
                        Dunkelmodus (Dark Mode)
                      </Text>
                      <Text style={{ fontSize: 12, color: theme.textSecondary }}>
                        {isDarkMode ? 'Dunkelmodus aktiv' : 'Hellmodus aktiv (Standard)'}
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

                {/* BENUTZERHANDBUCH */}
                <View
                  style={[
                    styles.box,
                    { backgroundColor: theme.inputBg, borderColor: theme.border },
                  ]}
                >
                  <Text style={[styles.boxTitle, { color: theme.primary }]}>
                    📖 BENUTZERHANDBUCH
                  </Text>
                  <Text style={[styles.guideText, { color: theme.textSecondary }]}>
                    • <Text style={styles.bold}>Neuer Eintrag:</Text> Tippe auf „+“ und
                    fülle die Felder 1 bis 7 aus.
                  </Text>
                  <Text style={[styles.guideText, { color: theme.textSecondary }]}>
                    • <Text style={styles.bold}>Datums-/Zeitformat:</Text> Nutze für
                    Punkte 5, 6 und 7 das Format TT.MM.JJJJ HH:MM (z. B. 15.05.2025
                    14:30).
                  </Text>
                  <Text style={[styles.guideText, { color: theme.textSecondary }]}>
                    • <Text style={styles.bold}>Feld 8 (Differenz):</Text> Berechnet
                    automatisch Stunden und Minuten zwischen Punkt 6 (Ankunft) und
                    Punkt 5 (E-Mail-Empfang).
                  </Text>
                  <Text style={[styles.guideText, { color: theme.textSecondary }]}>
                    • <Text style={styles.bold}>Speicherung:</Text> Alle Daten und der
                    Hell-/Dunkelmodus bleiben lokal via AsyncStorage erhalten.
                  </Text>
                </View>

                {/* ENTWICKLERINFORMATIONEN */}
                <View
                  style={[
                    styles.box,
                    { backgroundColor: theme.inputBg, borderColor: theme.border },
                  ]}
                >
                  <Text style={[styles.boxTitle, { color: theme.primary }]}>
                    👨‍💻 ENTWICKLERINFORMATIONEN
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
    alignItems: 'flex-start',
  },
  cardAirline: { fontSize: 13, fontWeight: '600' },
  cardFlightNo: { fontSize: 18, fontWeight: '800', marginTop: 2 },
  datePill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  datePillText: { fontSize: 12, fontWeight: '700' },
  divider: { borderBottomWidth: 1, marginVertical: 10 },
  metaBlock: { gap: 4 },
  metaLine: { fontSize: 13 },
  bold: { fontWeight: '700' },
  diffBanner: {
    marginTop: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  diffBannerLabel: { fontSize: 12, fontWeight: '700' },
  diffBannerValue: { fontSize: 14, fontWeight: '800' },
  extraPreview: { fontSize: 12, marginTop: 8 },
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
    fontSize: 12,
    fontWeight: '700',
    marginTop: 12,
    marginBottom: 5,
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
  multiline: { height: 74, paddingTop: 10, textAlignVertical: 'top' },
  calcBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginTop: 2,
  },
  calcValue: { fontSize: 18, fontWeight: '800' },
  calcHint: { fontSize: 12, marginTop: 4 },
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
  detailItem: { fontSize: 14, marginBottom: 8 },
  subBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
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
