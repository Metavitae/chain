import { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Linking,
  StyleSheet,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { postOrchestrate, getHistory } from "../lib/api";

const PROGRESS_MESSAGES = [
  "Splitting the task...",
  "Routing to workers...",
  "Still going - complex tasks can take a couple minutes...",
  "Almost there...",
];

let nextId = 1;

export default function ChatScreen({ baseUrl, uid, onOpenSettings }) {
  const insets = useSafeAreaInsets();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [statusText, setStatusText] = useState("");
  const listRef = useRef(null);

  // Rehydrates past conversation from the server on launch (and whenever the
  // server address changes) so closing the app doesn't lose history - the
  // server already keeps it in data/store.json, keyed by this device's uid.
  useEffect(() => {
    if (!baseUrl || !uid) return;
    let cancelled = false;
    (async () => {
      try {
        const history = await getHistory(baseUrl, uid);
        if (cancelled) return;
        const restored = [];
        for (const entry of [...history].reverse()) {
          if (entry.rawInput) restored.push({ id: nextId++, role: "user", text: entry.rawInput });
          if (entry.finalAnswer) {
            restored.push({
              id: nextId++,
              role: "chain",
              text: entry.finalAnswer,
              hasDocument: entry.hasDocument,
              historyId: entry.id,
            });
          }
        }
        setMessages(restored);
      } catch (err) {
        console.warn("Couldn't load chat history:", err.message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [baseUrl, uid]);

  useEffect(() => {
    if (!loading) {
      setStatusText("");
      return;
    }
    let i = 0;
    setStatusText(PROGRESS_MESSAGES[0]);
    const interval = setInterval(() => {
      i = (i + 1) % PROGRESS_MESSAGES.length;
      setStatusText(PROGRESS_MESSAGES[i]);
    }, 8000);
    return () => clearInterval(interval);
  }, [loading]);

  function append(message) {
    setMessages((prev) => [...prev, { id: nextId++, ...message }]);
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50);
  }

  async function handleSend() {
    const text = input.trim();
    if (!text) return;
    if (!baseUrl) {
      append({ role: "error", text: "Set the Chain server address in Settings first." });
      return;
    }

    append({ role: "user", text });
    setInput("");
    setLoading(true);
    try {
      const data = await postOrchestrate(baseUrl, uid, text);
      if (data.clarifying) {
        append({ role: "chain", text: data.question });
      } else {
        append({
          role: "chain",
          text: data.finalAnswer,
          hasDocument: data.hasDocument,
          historyId: data.historyId,
        });
      }
    } catch (err) {
      append({ role: "error", text: err.message });
    } finally {
      setLoading(false);
    }
  }

  function openDocument(historyId) {
    Linking.openURL(`${baseUrl.replace(/\/$/, "")}/api/documents/${historyId}.pdf`);
  }

  function renderItem({ item }) {
    const bubbleStyle =
      item.role === "user" ? styles.userBubble : item.role === "error" ? styles.errorBubble : styles.chainBubble;
    const textStyle = item.role === "user" ? styles.userBubbleText : styles.bubbleText;
    return (
      <View style={[styles.bubble, bubbleStyle]}>
        <Text style={textStyle}>{item.text}</Text>
        {item.hasDocument ? (
          <TouchableOpacity style={styles.pdfButton} onPress={() => openDocument(item.historyId)}>
            <Text style={styles.pdfButtonText}>View / Download PDF</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={[styles.container, { paddingTop: insets.top }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={60}
    >
      <View style={styles.header}>
        <Text style={styles.headerText} numberOfLines={1}>
          {baseUrl || "No server set"}
        </Text>
        <TouchableOpacity onPress={onOpenSettings}>
          <Text style={styles.headerButton}>Settings</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        ref={listRef}
        style={styles.list}
        data={messages}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        contentContainerStyle={{ padding: 12 }}
      />

      {loading ? (
        <View style={styles.statusRow}>
          <ActivityIndicator size="small" />
          <Text style={styles.statusText}>{statusText}</Text>
        </View>
      ) : null}

      <View style={[styles.inputRow, { paddingBottom: 10 + insets.bottom }]}>
        <TextInput
          style={styles.input}
          value={input}
          onChangeText={setInput}
          placeholder="Ask Chain something..."
          multiline
        />
        <TouchableOpacity style={styles.sendButton} onPress={handleSend} disabled={loading}>
          <Text style={styles.sendButtonText}>Send</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f5f5f5" },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  headerText: { flex: 1, fontSize: 12, color: "#555" },
  headerButton: { color: "#2563eb", fontWeight: "600" },
  list: { flex: 1 },
  bubble: { borderRadius: 10, padding: 10, marginBottom: 10, maxWidth: "90%" },
  userBubble: { backgroundColor: "#2563eb", alignSelf: "flex-end" },
  chainBubble: { backgroundColor: "#fff", alignSelf: "flex-start", borderWidth: 1, borderColor: "#e5e5e5" },
  errorBubble: { backgroundColor: "#fee2e2", alignSelf: "flex-start" },
  bubbleText: { fontSize: 15, color: "#111" },
  userBubbleText: { fontSize: 15, color: "#fff" },
  pdfButton: { marginTop: 8, backgroundColor: "#16a34a", borderRadius: 6, padding: 8, alignItems: "center" },
  pdfButtonText: { color: "#fff", fontWeight: "600" },
  statusRow: { flexDirection: "row", alignItems: "center", padding: 10, gap: 8 },
  statusText: { color: "#555", fontSize: 13 },
  inputRow: { flexDirection: "row", padding: 10, borderTopWidth: 1, borderTopColor: "#e5e5e5", backgroundColor: "#fff" },
  input: { flex: 1, borderWidth: 1, borderColor: "#ccc", borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, maxHeight: 100 },
  sendButton: { marginLeft: 8, backgroundColor: "#2563eb", borderRadius: 20, paddingHorizontal: 16, justifyContent: "center" },
  sendButtonText: { color: "#fff", fontWeight: "600" },
});
