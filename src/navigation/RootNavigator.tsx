import { BottomTabBar, createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CalendarCheck, ChartColumn, Gauge, Leaf, Settings as SettingsIcon } from 'lucide-react-native';

import { t } from '../i18n';
import AppsScreen from '../screens/setup/AppsScreen';
import LogInScreen from '../screens/auth/LogInScreen';
import SignUpScreen from '../screens/auth/SignUpScreen';
import BaselineScreen from '../screens/setup/BaselineScreen';
import CaptureScreen from '../screens/CaptureScreen';
import BreakHubScreen from '../screens/breaks/BreakHubScreen';
import BreakScreen from '../screens/breaks/BreakScreen';
import LumiScreen from '../screens/lumi/LumiScreen';
import { LumiFab } from '../screens/lumi/LumiFab';
import EditGoalsScreen from '../screens/EditGoalsScreen';
import EvalsScreen from '../screens/EvalsScreen';
import FaithScreen from '../screens/setup/FaithScreen';
import FeedScreen from '../screens/FeedScreen';
import GoalsScreen from '../screens/setup/GoalsScreen';
import InsightsScreen from '../screens/InsightsScreen';
import ModelScreen from '../screens/setup/ModelScreen';
import PermissionsScreen from '../screens/setup/PermissionsScreen';
import ReadinessScreen from '../screens/setup/ReadinessScreen';
import SettingsScreen from '../screens/SettingsScreen';
import TodayScreen from '../screens/TodayScreen';
import WelcomeScreen from '../screens/setup/WelcomeScreen';
import SupportScreen from '../screens/setup/SupportScreen';
import SupportContactScreen from '../screens/support/SupportContactScreen';
import { useApp } from '../state/AppState';
import { GuideTour } from '../ui/GuideTour';
import { TAB_BAR_BASE } from '../ui/guideLayout';
import { color, font, hitTarget, leading, radius, shadow, space, text } from '../theme';
import type { AuthParamList, RootParamList, SetupParamList, TabParamList } from './types';

const Root = createNativeStackNavigator<RootParamList>();
const AuthStack = createNativeStackNavigator<AuthParamList>();
const SetupStack = createNativeStackNavigator<SetupParamList>();
const Tabs = createBottomTabNavigator<TabParamList>();

/** Before an account exists. Without cloud keys (development), Welcome goes straight to setup. */
function AuthNavigator() {
  return (
    <AuthStack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.paper } }}>
      <AuthStack.Screen name="Welcome" component={WelcomeScreen} />
      <AuthStack.Screen name="SignUp" component={SignUpScreen} />
      <AuthStack.Screen name="LogIn" component={LogInScreen} />
    </AuthStack.Navigator>
  );
}

function SetupNavigator() {
  return (
    <SetupStack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.paper } }}>
      <SetupStack.Screen name="Goals" component={GoalsScreen} />
      <SetupStack.Screen name="Baseline" component={BaselineScreen} />
      <SetupStack.Screen name="Readiness" component={ReadinessScreen} />
      <SetupStack.Screen name="Faith" component={FaithScreen} />
      <SetupStack.Screen name="Support" component={SupportScreen} />
      <SetupStack.Screen name="Permissions" component={PermissionsScreen} />
      <SetupStack.Screen name="Model" component={ModelScreen} />
      <SetupStack.Screen name="Apps" component={AppsScreen} />
    </SetupStack.Navigator>
  );
}

const ICONS = {
  Today: CalendarCheck,
  Insights: ChartColumn,
  Feed: Gauge,
  BreaksTab: Leaf,
  Settings: SettingsIcon,
} as const;

/** The games hub as a tab: always one tap away, not only after a check-in. */
function BreaksTab() {
  return <BreakHubScreen embedded />;
}

function TabNavigator() {
  // Room for the system navigation bar (3-button or gesture), which differs per phone.
  const insets = useSafeAreaInsets();
  // While the first-time guide is up, screen readers only see the guide (Android has no
  // accessibilityViewIsModal, so the tabs behind it are hidden instead).
  const touring = !useApp().settings.guideSeen;
  return (
    <View style={styles.fill}>
      <View style={styles.fill} importantForAccessibility={touring ? 'no-hide-descendants' : 'auto'}>
        <Tabs.Navigator
          // The tab bar plus Lumi's floating button just above it, on the main tabs only.
          tabBar={(props) => (
            <>
              <BottomTabBar {...props} />
              <LumiFab
                tab={props.state.routes[props.state.index]?.name ?? ''}
                bottom={TAB_BAR_BASE + insets.bottom + space.sm}
                hidden={touring}
              />
            </>
          )}
          screenOptions={({ route }) => {
            const Icon = ICONS[route.name];
            return {
              headerShown: false,
              tabBarActiveTintColor: color.primaryInk,
              tabBarInactiveTintColor: color.muted,
              tabBarLabelStyle: { fontFamily: font.bodyMedium, fontSize: text.xs, lineHeight: leading.xs, marginTop: space['3xs'] },
              tabBarItemStyle: { paddingTop: space['3xs'] },
              tabBarStyle: {
                backgroundColor: color.surface,
                borderTopWidth: 0,
                borderTopLeftRadius: radius.card,
                borderTopRightRadius: radius.card,
                height: TAB_BAR_BASE + insets.bottom,
                paddingTop: space.xs,
                paddingBottom: Math.max(insets.bottom, space.xs),
                ...shadow.lift,
              },
              tabBarIcon: ({ focused }) => (
                <View style={[styles.iconPill, focused && styles.iconPillOn]}>
                  <Icon size={20} color={focused ? color.primaryInk : color.muted} strokeWidth={focused ? 2.4 : 2} />
                </View>
              ),
            };
          }}
        >
          <Tabs.Screen
            name="Today"
            component={TodayScreen}
            options={{ title: t.tabs.today, tabBarAccessibilityLabel: t.tabs.today }}
          />
          <Tabs.Screen
            name="Insights"
            component={InsightsScreen}
            options={{ title: t.tabs.insights, tabBarAccessibilityLabel: t.tabs.insights }}
          />
          <Tabs.Screen
            name="Feed"
            component={FeedScreen}
            options={{ title: t.tabs.feed, tabBarAccessibilityLabel: t.tabs.feed }}
          />
          <Tabs.Screen
            name="BreaksTab"
            component={BreaksTab}
            options={{ title: t.tabs.breaks, tabBarAccessibilityLabel: t.tabs.breaks }}
          />
          <Tabs.Screen
            name="Settings"
            component={SettingsScreen}
            options={{ title: t.tabs.settings, tabBarAccessibilityLabel: t.tabs.settings }}
          />
        </Tabs.Navigator>
      </View>
      <GuideTour />
    </View>
  );
}

export function RootNavigator({ initial }: { initial: 'Auth' | 'Setup' | 'Tabs' }) {
  return (
    <Root.Navigator initialRouteName={initial} screenOptions={{ headerShown: false, animation: 'fade' }}>
      <Root.Screen name="Auth" component={AuthNavigator} />
      <Root.Screen name="Setup" component={SetupNavigator} />
      <Root.Screen name="Tabs" component={TabNavigator} />
      <Root.Screen
        name="EditGoals"
        component={EditGoalsScreen}
        options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
      />
      <Root.Screen name="Capture" component={CaptureScreen} options={{ animation: 'slide_from_right' }} />
      <Root.Screen name="Breaks" component={BreakHubScreen} options={{ animation: 'slide_from_bottom' }} />
      <Root.Screen name="Break" component={BreakScreen} options={{ animation: 'fade' }} />
      <Root.Screen
        name="Lumi"
        component={LumiScreen}
        options={{ presentation: 'modal', animation: 'slide_from_bottom', contentStyle: { backgroundColor: color.paper } }}
      />
      <Root.Screen
        name="Evals"
        component={EvalsScreen}
        options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
      />
      <Root.Screen
        name="SupportContact"
        component={SupportContactScreen}
        options={{ presentation: 'modal', animation: 'slide_from_bottom', contentStyle: { backgroundColor: color.paper } }}
      />
    </Root.Navigator>
  );
}

const styles = StyleSheet.create({
  // A small soft-mint pill behind the active icon only, centred in its tab and clear of the label.
  iconPill: {
    width: hitTarget,
    height: space.lg + space['2xs'],
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconPillOn: { backgroundColor: color.primarySoft },
  fill: { flex: 1 },
});
