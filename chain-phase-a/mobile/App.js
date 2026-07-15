import { useEffect, useState } from "react";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import ChatScreen from "./screens/ChatScreen";
import SettingsScreen from "./screens/SettingsScreen";
import { getBaseUrl, setBaseUrl as persistBaseUrl, getUid } from "./lib/storage";

export default function App() {
  const [baseUrl, setBaseUrlState] = useState("");
  const [uid, setUid] = useState("");
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      const [savedUrl, savedUid] = await Promise.all([getBaseUrl(), getUid()]);
      setBaseUrlState(savedUrl);
      setUid(savedUid);
      setReady(true);
      if (!savedUrl) setSettingsVisible(true); // prompt for server address on first launch
    })();
  }, []);

  async function handleSaveUrl(url) {
    await persistBaseUrl(url);
    setBaseUrlState(url.trim());
    setSettingsVisible(false);
  }

  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <ChatScreen baseUrl={baseUrl} uid={uid} onOpenSettings={() => setSettingsVisible(true)} />
      <SettingsScreen
        visible={settingsVisible}
        currentUrl={baseUrl}
        onSave={handleSaveUrl}
        onClose={() => setSettingsVisible(false)}
      />
      <StatusBar style="auto" />
    </SafeAreaProvider>
  );
}
