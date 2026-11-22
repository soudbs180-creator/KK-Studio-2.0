import {
  mobileRootScreens,
  mobileRouteAllowed,
} from "../application/mobileRoutes.ts";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, View } from "react-native";
import {
  SafeAreaProvider,
  initialWindowMetrics,
} from "react-native-safe-area-context";
import { AppProvider, useApplication } from "../application/AppProvider.tsx";
import { ThemeProvider, useTheme, dark } from "../ui/theme.tsx";
function Navigation() {
  const { state } = useApplication();
  const theme = useTheme();
  if (state.auth === "starting")
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: theme.background,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator
          color={theme.text}
          accessibilityLabel="正在读取本机资料"
        />
      </View>
    );
  return (
    <>
      <StatusBar style={theme === dark ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "none",
          contentStyle: { backgroundColor: theme.background },
        }}
      >
        {mobileRootScreens.map(({ screen, guard }) => (
          <Stack.Protected
            key={screen}
            guard={mobileRouteAllowed(guard, state.auth)}
          >
            <Stack.Screen name={screen} />
          </Stack.Protected>
        ))}
      </Stack>
    </>
  );
}
export default function RootLayout() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <AppProvider>
        <ThemeProvider>
          <Navigation />
        </ThemeProvider>
      </AppProvider>
    </SafeAreaProvider>
  );
}
