import { useState } from "react";
import { Modal, View, Text, TextInput, TouchableOpacity, StyleSheet } from "react-native";

export default function SettingsScreen({ visible, currentUrl, onSave, onClose }) {
  const [url, setUrl] = useState(currentUrl);

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Chain server address</Text>
          <Text style={styles.hint}>
            This is the ngrok URL shown when you run "ngrok http 3000" on your computer. It changes
            every time ngrok restarts, so update it here when that happens.
          </Text>
          <TextInput
            style={styles.input}
            value={url}
            onChangeText={setUrl}
            placeholder="https://your-tunnel.ngrok-free.dev"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <View style={styles.row}>
            <TouchableOpacity style={styles.button} onPress={() => onSave(url)}>
              <Text style={styles.buttonText}>Save</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.button, styles.secondary]} onPress={onClose}>
              <Text style={styles.buttonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: 20 },
  card: { backgroundColor: "#fff", borderRadius: 12, padding: 20 },
  title: { fontSize: 18, fontWeight: "bold", marginBottom: 8 },
  hint: { fontSize: 13, color: "#555", marginBottom: 16 },
  input: { borderWidth: 1, borderColor: "#ccc", borderRadius: 8, padding: 10, fontSize: 14, marginBottom: 16 },
  row: { flexDirection: "row", justifyContent: "flex-end", gap: 10 },
  button: { backgroundColor: "#2563eb", paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8 },
  secondary: { backgroundColor: "#9ca3af" },
  buttonText: { color: "#fff", fontWeight: "600" },
});
