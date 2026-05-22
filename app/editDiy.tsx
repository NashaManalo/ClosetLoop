import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  doc,
  getDoc,
  updateDoc,
  serverTimestamp,
} from "firebase/firestore";
import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system/legacy";
import { db } from "../src/firebase/firebaseConfig";

const CLOUD_NAME = "ds63bguzo";
const UPLOAD_PRESET = "diy_unsigned";
const THEME = {
  pink: "#DE638A",
  lightPink: "#FFF7FB",
  border: "#F1D9E7",
  background: "#FFF7F8",
  card: "#FFFFFF",
  textDark: "#2C2C2C",
  textMuted: "#6F6F6F",
  danger: "#E25563",
};

export default function EditDiy() {
  const router = useRouter();
  const { id } = useLocalSearchParams();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState("");
  const [materials, setMaterials] = useState("");
  const [estimatedTime, setEstimatedTime] = useState("");
  const [thumbnail, setThumbnail] = useState("");
  const [steps, setSteps] = useState<any[]>([]);

  useEffect(() => {
    loadExistingData();
  }, []);

  const loadExistingData = async () => {
    try {
      const ref = doc(db, "diyPosts", String(id));
      const snap = await getDoc(ref);

      if (!snap.exists()) {
        Alert.alert("Error", "DIY not found.");
        router.back();
        return;
      }

      const data: any = snap.data();

      setTitle(data.title);
      setThumbnail(data.thumbnail);
      setMaterials((data.materials || []).join("\n"));
      setEstimatedTime(data.estimatedTime || "");
      setSteps(data.steps || []);
    } catch (e) {
      console.log("LOAD ERROR:", e);
    } finally {
      setLoading(false);
    }
  };

  const uploadToCloudinary = async (uri: string, target: "thumbnail" | number) => {
    try {
      setSaving(true);

      const base64 = await FileSystem.readAsStringAsync(uri, { encoding: "base64" });
      const file = `data:image/jpg;base64,${base64}`;

      const res = await fetch(
        `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ file, upload_preset: UPLOAD_PRESET }),
        }
      );

      const json = await res.json();

      if (!json.secure_url) {
        Alert.alert("Upload Failed", "Cloudinary did not return a URL.");
        return;
      }

      if (target === "thumbnail") setThumbnail(json.secure_url);
      else {
        const updated = [...steps];
        updated[target].image = json.secure_url;
        setSteps(updated);
      }
    } finally {
      setSaving(false);
    }
  };

  const pickThumbnail = async () => {
    const p = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!p.granted) return Alert.alert("Permission needed.");

    const r = await ImagePicker.launchImageLibraryAsync({ quality: 0.7 });
    if (r.canceled) return;

    uploadToCloudinary(r.assets[0].uri, "thumbnail");
  };

  const pickStepImage = async (index: number) => {
    const p = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!p.granted) return Alert.alert("Permission needed.");

    const r = await ImagePicker.launchImageLibraryAsync({ quality: 0.7 });
    if (r.canceled) return;

    uploadToCloudinary(r.assets[0].uri, index);
  };

  const addStep = () => {
    setSteps([...steps, { image: "", text: "" }]);
  };

  const removeStep = (index: number) => {
    setSteps((prev) => prev.filter((_, currentIndex) => currentIndex !== index));
  };

  const saveChanges = async () => {
    if (!title.trim()) return Alert.alert("Enter title");
    if (!thumbnail) return Alert.alert("Thumbnail required");
    if (!materials.trim()) return Alert.alert("Enter materials");
    if (!estimatedTime.trim()) return Alert.alert("Enter estimated time");

    if (steps.length === 0)
      return Alert.alert("Add at least one step.");

    for (let step of steps)
      if (!step.image || !step.text.trim())
        return Alert.alert("Complete all steps");

    try {
      setSaving(true);

      await updateDoc(doc(db, "diyPosts", String(id)), {
        title,
        thumbnail,
        materials: materials.split("\n"),
        estimatedTime,
        steps,
        updatedAt: serverTimestamp(),
      });

      Alert.alert("Updated!", "DIY changes saved.");
      router.back();
    } catch (e) {
      Alert.alert("Error", "Update failed.");
      console.log(e);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingScreen}>
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={THEME.pink} />
          <Text style={styles.loadingText}>Loading DIY editor...</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.iconButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={THEME.textDark} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Edit DIY</Text>
        <View style={styles.iconButtonPlaceholder} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.sectionCard}>
          <Text style={styles.sectionLabel}>DIY Title</Text>
          <TextInput
            style={styles.input}
            placeholder="Add a clear DIY title"
            placeholderTextColor={THEME.textMuted}
            value={title}
            onChangeText={setTitle}
          />
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionLabel}>Thumbnail</Text>
          <Text style={styles.sectionHint}>Choose the cover image people will see first.</Text>

          {thumbnail ? (
            <Image source={{ uri: thumbnail }} style={styles.thumbnail} />
          ) : (
            <View style={styles.thumbnailPlaceholder}>
              <Ionicons name="image-outline" size={28} color={THEME.textMuted} />
              <Text style={styles.thumbnailPlaceholderText}>No thumbnail selected</Text>
            </View>
          )}

          <TouchableOpacity style={styles.secondaryButton} onPress={pickThumbnail}>
            <Ionicons name="image-outline" size={18} color={THEME.pink} />
            <Text style={styles.secondaryButtonText}>
              {thumbnail ? "Change Thumbnail" : "Upload Thumbnail"}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionLabel}>Materials Needed</Text>
          <Text style={styles.sectionHint}>Add one material per line.</Text>
          <TextInput
            placeholder="Example: Old jeans"
            placeholderTextColor={THEME.textMuted}
            style={[styles.input, styles.multilineInput]}
            value={materials}
            multiline
            onChangeText={setMaterials}
          />
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionLabel}>Estimated Time</Text>
          <TextInput
            placeholder="Example: 30 minutes"
            placeholderTextColor={THEME.textMuted}
            style={styles.input}
            value={estimatedTime}
            onChangeText={setEstimatedTime}
          />
        </View>

        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionLabel}>Steps</Text>
              <Text style={styles.sectionHint}>Add an image and clear instructions for every step.</Text>
            </View>
            <TouchableOpacity style={styles.addStepButton} onPress={addStep}>
              <Ionicons name="add" size={18} color="#fff" />
              <Text style={styles.addStepButtonText}>Add Step</Text>
            </TouchableOpacity>
          </View>

          {steps.map((step, index) => (
            <View key={index} style={styles.stepBox}>
              <View style={styles.stepHeaderRow}>
                <Text style={styles.stepHeader}>Step {index + 1}</Text>
                <TouchableOpacity
                  style={styles.removeStepButton}
                  onPress={() => removeStep(index)}
                >
                  <Ionicons name="trash-outline" size={16} color={THEME.danger} />
                  <Text style={styles.removeStepText}>Remove</Text>
                </TouchableOpacity>
              </View>

              {step.image ? (
                <Image source={{ uri: step.image }} style={styles.stepImage} />
              ) : (
                <View style={styles.stepImagePlaceholder}>
                  <Ionicons name="image-outline" size={24} color={THEME.textMuted} />
                  <Text style={styles.thumbnailPlaceholderText}>No step image yet</Text>
                </View>
              )}

              <TouchableOpacity
                style={styles.secondaryButton}
                onPress={() => pickStepImage(index)}
              >
                <Ionicons name="image-outline" size={18} color={THEME.pink} />
                <Text style={styles.secondaryButtonText}>
                  {step.image ? "Change Step Image" : "Upload Step Image"}
                </Text>
              </TouchableOpacity>

              <TextInput
                style={[styles.input, styles.stepInput]}
                placeholder="Describe what to do in this step"
                placeholderTextColor={THEME.textMuted}
                value={step.text}
                onChangeText={(t) => {
                  const updated = [...steps];
                  updated[index].text = t;
                  setSteps(updated);
                }}
                multiline
              />
            </View>
          ))}
        </View>

        <TouchableOpacity
          style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
          onPress={saveChanges}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.saveText}>Save Changes</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

/* --- STYLES --- */
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: THEME.background },
  loadingScreen: { flex: 1, backgroundColor: THEME.background },
  loadingBox: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  loadingText: {
    marginTop: 10,
    fontSize: 14,
    color: THEME.textMuted,
    fontWeight: "600",
  },

  topBar: {
    paddingHorizontal: 14,
    paddingTop: 16,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.card,
  },

  iconButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: THEME.lightPink,
  },

  iconButtonPlaceholder: {
    width: 42,
    height: 42,
  },

  topTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 18,
    fontWeight: "800",
    color: THEME.textDark,
  },

  scrollContent: {
    padding: 14,
    paddingBottom: 40,
  },

  sectionCard: {
    backgroundColor: THEME.card,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
  },

  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginBottom: 14,
  },

  input: {
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 14,
    padding: 12,
    fontSize: 14,
    color: THEME.textDark,
    backgroundColor: THEME.lightPink,
  },

  multilineInput: {
    minHeight: 110,
    textAlignVertical: "top",
  },

  sectionLabel: {
    fontSize: 16,
    fontWeight: "800",
    color: THEME.textDark,
  },

  sectionHint: {
    marginTop: 4,
    marginBottom: 12,
    fontSize: 12.5,
    lineHeight: 18,
    color: THEME.textMuted,
  },

  thumbnail: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: 18,
    marginBottom: 12,
  },

  thumbnailPlaceholder: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: 18,
    backgroundColor: THEME.lightPink,
    borderWidth: 1,
    borderColor: THEME.border,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },

  thumbnailPlaceholderText: {
    marginTop: 8,
    fontSize: 12,
    color: THEME.textMuted,
    fontWeight: "600",
  },

  secondaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: THEME.border,
    borderRadius: 14,
    backgroundColor: THEME.card,
    minHeight: 46,
  },

  secondaryButtonText: {
    marginLeft: 8,
    color: THEME.textDark,
    fontWeight: "700",
  },

  stepBox: {
    padding: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 18,
    backgroundColor: THEME.lightPink,
    marginBottom: 12,
  },

  stepHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },

  stepHeader: {
    fontSize: 16,
    fontWeight: "800",
    color: THEME.textDark,
  },

  stepImage: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: 16,
    marginBottom: 10,
  },

  stepImagePlaceholder: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: 16,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: THEME.border,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },

  stepInput: {
    marginTop: 10,
    minHeight: 96,
    textAlignVertical: "top",
  },

  addStepButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
    minHeight: 40,
    borderRadius: 12,
    backgroundColor: THEME.pink,
  },

  addStepButtonText: {
    marginLeft: 6,
    fontWeight: "800",
    color: "#fff",
    fontSize: 13,
  },

  removeStepButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#F4C7D5",
  },

  removeStepText: {
    marginLeft: 4,
    fontSize: 12,
    fontWeight: "700",
    color: THEME.danger,
  },

  saveBtn: {
    backgroundColor: THEME.pink,
    padding: 16,
    borderRadius: 16,
    alignItems: "center",
  },

  saveBtnDisabled: {
    opacity: 0.7,
  },

  saveText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "800",
  },
});
