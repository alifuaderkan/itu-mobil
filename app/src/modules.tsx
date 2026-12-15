// Every module of the app. The side drawer lists all; the user picks up to MAX_TABS for the bottom bar.
import type { ReactNode } from 'react';
import type { LoginSession } from './api/client';
import HomeScreen from './screens/HomeScreen';
import NinovaScreen from './screens/NinovaScreen';
import GradesScreen from './screens/GradesScreen';
import FoodScreen from './screens/FoodScreen';
import NotificationsScreen from './screens/NotificationsScreen';
import ShuttleScreen from './screens/ShuttleScreen';
import MapScreen from './screens/MapScreen';
import PharmacyScreen from './screens/PharmacyScreen';
import DirectoryScreen from './screens/DirectoryScreen';
import EmergencyScreen from './screens/EmergencyScreen';
import RadioScreen from './screens/RadioScreen';
import HelpScreen from './screens/HelpScreen';
import ProfileScreen from './screens/ProfileScreen';
import LinksScreen from './screens/LinksScreen';
import SettingsScreen from './screens/SettingsScreen';
import KampusKartScreen from './screens/KampusKartScreen';
import YurtScreen from './screens/YurtScreen';
import AttendanceScreen from './screens/AttendanceScreen';
import FinalsScreen from './screens/FinalsScreen';
import GraduationScreen from './screens/GraduationScreen';
import GpaScreen from './screens/GpaScreen';
import CalendarScreen from './screens/CalendarScreen';
import RoomsScreen from './screens/RoomsScreen';
import PrereqScreen from './screens/PrereqScreen';
import ExamSeatScreen from './screens/ExamSeatScreen';

export type Ctx = { session: LoginSession; setUnread: (n: number) => void; onSignOut: () => void; go: (k: string) => void; gno: number | null; unread: number };
export type Module = { key: string; title: string; icon: string; iconActive?: string; render: (c: Ctx) => ReactNode };

export const MODULES: Module[] = [
  { key: 'home', title: 'Ana Sayfa', icon: 'home-outline', iconActive: 'home', render: (c) => <HomeScreen session={c.session} go={c.go} gno={c.gno} unread={c.unread} /> },
  { key: 'ninova', title: 'Ninova', icon: 'book-open-outline', iconActive: 'book-open-variant', render: () => <NinovaScreen /> },
  { key: 'kepler', title: 'Kepler', icon: 'school-outline', iconActive: 'school', render: () => <GradesScreen /> },
  { key: 'attendance', title: 'Devamsızlık', icon: 'account-check-outline', iconActive: 'account-check', render: () => <AttendanceScreen /> },
  { key: 'finals', title: 'Final Takvimi', icon: 'calendar-clock-outline', iconActive: 'calendar-clock', render: () => <FinalsScreen /> },
  { key: 'gpa', title: 'GPA Simülatörü', icon: 'calculator-variant-outline', iconActive: 'calculator-variant', render: () => <GpaScreen /> },
  { key: 'graduation', title: 'Mezuniyet', icon: 'certificate-outline', iconActive: 'certificate', render: () => <GraduationScreen /> },
  { key: 'calendar', title: 'Akademik Takvim', icon: 'calendar-month-outline', iconActive: 'calendar-month', render: () => <CalendarScreen /> },
  { key: 'rooms', title: 'Boş Sınıflar', icon: 'door-open', render: () => <RoomsScreen /> },
  { key: 'prereq', title: 'Önşartlar', icon: 'sitemap-outline', iconActive: 'sitemap', render: () => <PrereqScreen /> },
  { key: 'seat', title: 'Sınav Salonu', icon: 'seat-outline', iconActive: 'seat', render: (c) => <ExamSeatScreen studentNo={c.session.ITUNumber} /> },
  { key: 'food', title: 'Yemek', icon: 'silverware', iconActive: 'silverware-fork-knife', render: () => <FoodScreen /> },
  { key: 'notif', title: 'Bildirimler', icon: 'bell-outline', iconActive: 'bell', render: (c) => <NotificationsScreen onUnread={c.setUnread} /> },
  { key: 'kart', title: 'Kampüs Kart', icon: 'credit-card-outline', iconActive: 'credit-card', render: () => <KampusKartScreen /> },
  { key: 'yurt', title: 'Yurt', icon: 'bed-outline', iconActive: 'bed', render: () => <YurtScreen /> },
  { key: 'ring', title: 'Ring', icon: 'bus', iconActive: 'bus-side', render: () => <ShuttleScreen /> },
  { key: 'map', title: 'Harita', icon: 'map-outline', iconActive: 'map', render: () => <MapScreen /> },
  { key: 'directory', title: 'Rehber', icon: 'account-search-outline', iconActive: 'account-search', render: () => <DirectoryScreen /> },
  { key: 'pharmacy', title: 'Eczane', icon: 'medical-bag', render: () => <PharmacyScreen /> },
  { key: 'radio', title: 'Radyo', icon: 'radio', render: () => <RadioScreen /> },
  { key: 'help', title: 'Yardım', icon: 'help-circle-outline', iconActive: 'help-circle', render: () => <HelpScreen /> },
  { key: 'emergency', title: 'Acil Durum', icon: 'alarm-light-outline', iconActive: 'alarm-light', render: () => <EmergencyScreen /> },
  { key: 'links', title: 'Bağlantılar', icon: 'link-variant', render: () => <LinksScreen /> },
  { key: 'profile', title: 'Profil', icon: 'account-circle-outline', iconActive: 'account-circle', render: (c) => <ProfileScreen session={c.session} /> },
  { key: 'settings', title: 'Ayarlar', icon: 'cog-outline', iconActive: 'cog', render: (c) => <SettingsScreen onSignOut={c.onSignOut} /> },
];

export const byKey = Object.fromEntries(MODULES.map((m) => [m.key, m]));
