import { Ionicons } from "@expo/vector-icons";
import * as FileSystem from "expo-file-system/legacy";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { getAuth } from "firebase/auth";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppHeader from "./components/AppHeader";
import BottomNavBar from "./components/BottomNavBar";
import { db } from "../src/firebase/firebaseConfig";

const PINK = "#DE638A";
const PINK_DARK = "#db2777";
const BG = "#fff0f6";
const LIGHT_PINK = "#fff7fb";
const BORDER = "#f3d9f3";
const TEXT = "#333";
const MUTED = "#777";

const CLOUD_NAME = "ds63bguzo";
const UPLOAD_PRESET = "diy_unsigned";

const DIY_CATEGORIES = [
  "Sewing",
  "Recycling",
  "Upcycling",
  "Decoration",
  "Clothing",
  "Repair",
  "Customization",
  "Accessories",
  "Other",
] as const;

const DIFFICULTIES = ["Easy", "Moderate", "Hard"] as const;

type SelectOption = {
  label: string;
  value: string;
};

type CustomSelectProps = {
  label: string;
  placeholder: string;
  value: string;
  options: SelectOption[];
  onSelect: (value: string) => void;
  required?: boolean;
};

type StepItem = {
  image: string;
  text: string;
};

function FieldLabel({ label, required }: { label: string; required?: boolean }) {
  return (
    <Text style={styles.fieldLabel}>
      {label} {required ? <Text style={styles.requiredStar}>*</Text> : null}
    </Text>
  );
}

function OptionalNote() {
  return <Text style={styles.optionalText}>Optional</Text>;
}

function CustomSelect({
  label,
  placeholder,
  value,
  options,
  onSelect,
  required,
}: CustomSelectProps) {
  const [visible, setVisible] = useState(false);
  const selectedLabel =
    options.find((option) => option.value === value)?.label || "";

  return (
    <>
      <View style={styles.labelRowSimple}>
        <FieldLabel label={label} required={required} />
      </View>

      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => setVisible(true)}
        style={styles.customSelectButton}
      >
        <View style={styles.customSelectTextWrap}>
          <Text style={styles.customSelectSmallLabel}>{placeholder}</Text>
          <Text
            style={[
              styles.customSelectValue,
              !selectedLabel && styles.customSelectPlaceholder,
            ]}
            numberOfLines={1}
          >
            {selectedLabel || placeholder}
          </Text>
        </View>

        <Ionicons
          name={visible ? "chevron-up" : "chevron-down"}
          size={20}
          color={PINK_DARK}
        />
      </TouchableOpacity>

      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={() => setVisible(false)}
      >
        <TouchableOpacity
          activeOpacity={1}
          style={styles.dropdownOverlay}
          onPress={() => setVisible(false)}
        >
          <TouchableOpacity activeOpacity={1} style={styles.dropdownCard}>
            <View style={styles.dropdownHeader}>
              <Text style={styles.dropdownTitle}>{placeholder}</Text>
              <TouchableOpacity onPress={() => setVisible(false)}>
                <Ionicons name="close" size={24} color={PINK_DARK} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.dropdownScroll}
              contentContainerStyle={styles.dropdownScrollContent}
              showsVerticalScrollIndicator={false}
            >
              {options.map((option) => {
                const selected = option.value === value;

                return (
                  <TouchableOpacity
                    key={option.value}
                    activeOpacity={0.8}
                    style={[
                      styles.dropdownOption,
                      selected && styles.dropdownOptionSelected,
                    ]}
                    onPress={() => {
                      onSelect(option.value);
                      setVisible(false);
                    }}
                  >
                    <Text
                      style={[
                        styles.dropdownOptionText,
                        selected && styles.dropdownOptionTextSelected,
                      ]}
                    >
                      {option.label}
                    </Text>

                    {selected && (
                      <Ionicons
                        name="checkmark-circle"
                        size={20}
                        color={PINK_DARK}
                      />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </>
  );
}

export default function AddDiy() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const uid = getAuth().currentUser?.uid;

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [thumbnail, setThumbnail] = useState("");

  const [steps, setSteps] = useState<StepItem[]>([]);
  const [materials, setMaterials] = useState("");
  const [tools, setTools] = useState("");

  const [category, setCategory] = useState("");
  const [customCategory, setCustomCategory] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [estimatedTime, setEstimatedTime] = useState("");

  const [safetyNotes, setSafetyNotes] = useState("");
  const [tips, setTips] = useState("");

  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [photoSourceVisible, setPhotoSourceVisible] = useState(false);
  const [activeUploadTarget, setActiveUploadTarget] = useState<
    "thumbnail" | number | null
  >(null);

  const categoryOptions = DIY_CATEGORIES.map((item) => ({
    label: item,
    value: item,
  }));

  const difficultyOptions = DIFFICULTIES.map((item) => ({
    label: item,
    value: item,
  }));

  const goBackToSource = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }

    router.replace("/diy");
  };

  const openPhotoSource = (type: "thumbnail" | number) => {
    setActiveUploadTarget(type);
    setPhotoSourceVisible(true);
  };

  const closePhotoSource = () => {
    setPhotoSourceVisible(false);
    setActiveUploadTarget(null);
  };

  const handlePhotoSourcePick = async (source: "camera" | "gallery") => {
    if (activeUploadTarget === null) return;

    const target = activeUploadTarget;
    closePhotoSource();

    if (source === "camera") {
      await pickCamera(target);
      return;
    }

    await pickGallery(target);
  };

  const pickCamera = async (type: "thumbnail" | number) => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();

    if (!permission.granted) {
      Alert.alert("Permission needed", "Camera permission is required.");
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: type === "thumbnail" ? [3, 4] : [4, 3],
      quality: 0.75,
    });

    if (!result.canceled) {
      uploadToCloudinary(result.assets[0].uri, type);
    }
  };

  const pickGallery = async (type: "thumbnail" | number) => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      Alert.alert("Permission needed", "Gallery permission is required.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: true,
      mediaTypes: ["images"],
      aspect: type === "thumbnail" ? [3, 4] : [4, 3],
      quality: 0.75,
    });

    if (!result.canceled) {
      uploadToCloudinary(result.assets[0].uri, type);
    }
  };

  const uploadToCloudinary = async (uri: string, type: "thumbnail" | number) => {
    try {
      setUploading(true);

      const base64 = await FileSystem.readAsStringAsync(uri, {
        encoding: "base64",
      });

      const file = `data:image/jpg;base64,${base64}`;

      const res = await fetch(
        `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            file,
            upload_preset: UPLOAD_PRESET,
          }),
        }
      );

      const json = await res.json();

      if (!json.secure_url) {
        Alert.alert("Upload failed", "Please try again.");
        return;
      }

      if (type === "thumbnail") {
        setThumbnail(json.secure_url);
      } else {
        const updated = [...steps];
        updated[type].image = json.secure_url;
        setSteps(updated);
      }
    } catch (error) {
      console.log("uploadToCloudinary error:", error);
      Alert.alert("Upload failed", "Something went wrong while uploading.");
    } finally {
      setUploading(false);
    }
  };

  const addStep = () => {
    setSteps([...steps, { image: "", text: "" }]);
  };

  const removeStep = (index: number) => {
    setSteps(steps.filter((_, i) => i !== index));
  };

  const postDIY = async () => {
    if (!uid) {
      Alert.alert("Login required", "Please login first before posting.");
      return;
    }

    if (!title.trim()) {
      Alert.alert("Missing title", "Please enter a DIY title.");
      return;
    }

    if (!description.trim()) {
      Alert.alert("Missing description", "Please describe your DIY.");
      return;
    }

    if (!thumbnail) {
      Alert.alert("Missing thumbnail", "Please upload a thumbnail image.");
      return;
    }

    if (!category) {
      Alert.alert("Missing category", "Please select a category.");
      return;
    }

    if (category === "Other" && !customCategory.trim()) {
      Alert.alert("Missing category", "Please type your custom category.");
      return;
    }

    if (!difficulty) {
      Alert.alert("Missing difficulty", "Please select difficulty.");
      return;
    }

    if (!estimatedTime.trim()) {
      Alert.alert("Missing estimated time", "Please add estimated time.");
      return;
    }

    if (!materials.trim()) {
      Alert.alert("Missing materials", "Please add the materials needed.");
      return;
    }

    if (!tools.trim()) {
      Alert.alert("Missing tools", "Please add the tools needed.");
      return;
    }

    if (steps.length === 0) {
      Alert.alert("Missing steps", "Please add at least 1 step.");
      return;
    }

    for (const step of steps) {
      if (!step.image || !step.text.trim()) {
        Alert.alert(
          "Incomplete steps",
          "Please complete all required step images and descriptions."
        );
        return;
      }
    }

    try {
      setSubmitting(true);

      const materialsArray = materials
        .split("\n")
        .map((m) => m.trim())
        .filter(Boolean);

      const toolsArray = tools
        .split("\n")
        .map((t) => t.trim())
        .filter(Boolean);

      await addDoc(collection(db, "diyPosts"), {
        title: title.trim(),
        description: description.trim(),
        thumbnail,
        steps,
        materials: materialsArray,
        tools: toolsArray,
        category: category === "Other" ? customCategory.trim() : category,
        difficulty,
        estimatedTime: estimatedTime.trim(),
        safetyNotes: safetyNotes.trim(),
        tips: tips.trim(),
        userID: uid,
        userId: uid,
        likes: [],
        savedBy: [],
        reports: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      Alert.alert("Success!", "DIY posted successfully.", [
        {
          text: "View DIY",
          onPress: () => router.replace("/diy"),
        },
      ]);
    } catch (error) {
      console.log("postDIY error:", error);
      Alert.alert("Error", "Failed to post DIY. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.screen}>
      <AppHeader
        title="Add DIY"
        subtitle="Share a guide with the community"
        onBackPress={goBackToSource}
        topInset={insets.top}
        backgroundColor={BG}
        borderColor={BORDER}
        showBottomBorder
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.heroCard}>
            <View style={styles.heroIconWrap}>
              <Ionicons name="construct-outline" size={26} color={PINK_DARK} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroTitle}>Create your DIY guide</Text>
              <Text style={styles.heroText}>
                Fields with <Text style={styles.requiredStar}>*</Text> are required. Optional fields help users follow your guide better.
              </Text>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>DIY Details</Text>

            <View style={styles.labelRowSimple}>
              <FieldLabel label="Title" required />
            </View>
            <TextInput
              placeholder="Example: Turn old jeans into a tote bag"
              placeholderTextColor="#9ca3af"
              style={styles.input}
              value={title}
              onChangeText={setTitle}
            />

            <View style={styles.labelRowSimple}>
              <FieldLabel label="Description" required />
            </View>
            <TextInput
              placeholder="Briefly describe what users will make..."
              placeholderTextColor="#9ca3af"
              style={[styles.input, styles.textArea]}
              value={description}
              multiline
              onChangeText={setDescription}
            />

            <View style={styles.labelRowSimple}>
              <FieldLabel label="Thumbnail" required />
              <Text style={styles.thumbnailRatioText}>3:4 poster format</Text>
            </View>
            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.thumbnailBox}
              onPress={() => openPhotoSource("thumbnail")}
            >
              {thumbnail ? (
                <Image source={{ uri: thumbnail }} style={styles.thumbnailImage} />
              ) : (
                <View style={styles.thumbnailPlaceholder}>
                  <View style={styles.cameraCircle}>
                    <Ionicons name="camera" size={30} color={PINK_DARK} />
                  </View>
                  <Text style={styles.thumbnailText}>Upload Thumbnail</Text>
                  <Text style={styles.thumbnailSubtext}>
                    Best size: 3:4 poster image
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Category & Difficulty</Text>

            <CustomSelect
              label="Category"
              required
              placeholder="Select category"
              value={category}
              options={categoryOptions}
              onSelect={setCategory}
            />

            {category === "Other" && (
              <>
                <View style={styles.labelRowSimple}>
                  <FieldLabel label="Custom Category" required />
                </View>
                <TextInput
                  placeholder="Type category"
                  placeholderTextColor="#9ca3af"
                  style={styles.input}
                  value={customCategory}
                  onChangeText={setCustomCategory}
                />
              </>
            )}

            <CustomSelect
              label="Difficulty"
              required
              placeholder="Select difficulty"
              value={difficulty}
              options={difficultyOptions}
              onSelect={setDifficulty}
            />

            <View style={styles.labelRowSimple}>
              <FieldLabel label="Estimated Time" required />
            </View>
            <TextInput
              placeholder="Example: 30 minutes"
              placeholderTextColor="#9ca3af"
              style={styles.input}
              value={estimatedTime}
              onChangeText={setEstimatedTime}
            />
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Materials & Tools</Text>

            <View style={styles.labelRowSimple}>
              <FieldLabel label="Materials Needed" required />
            </View>
            <TextInput
              placeholder={"One material per line\nExample:\nOld shirt\nScissors\nThread"}
              placeholderTextColor="#9ca3af"
              style={[styles.input, styles.textArea]}
              multiline
              value={materials}
              onChangeText={setMaterials}
            />

            <View style={styles.labelRowSimple}>
              <FieldLabel label="Tools Needed" required />
            </View>
            <TextInput
              placeholder={"One tool per line\nExample:\nNeedle\nGlue gun\nMeasuring tape"}
              placeholderTextColor="#9ca3af"
              style={[styles.input, styles.textArea]}
              multiline
              value={tools}
              onChangeText={setTools}
            />
          </View>

          <View style={styles.card}>
            <View style={styles.sectionHeaderRow}>
              <View>
                <Text style={styles.sectionTitle}>Steps</Text>
                <Text style={styles.sectionSubtitle}>
                  Step image and description are required.
                </Text>
              </View>

              <TouchableOpacity activeOpacity={0.8} onPress={addStep}>
                <Text style={styles.smallPinkButton}>+ Add Step</Text>
              </TouchableOpacity>
            </View>

            {steps.length === 0 && (
              <View style={styles.emptyStepsBox}>
                <Ionicons name="list-outline" size={28} color={PINK_DARK} />
                <Text style={styles.emptyText}>
                  Add step-by-step instructions so other users can follow your DIY.
                </Text>
              </View>
            )}

            {steps.map((step, index) => (
              <View key={index} style={styles.stepBox}>
                <View style={styles.stepHeader}>
                  <Text style={styles.stepTitle}>Step {index + 1}</Text>

                  <TouchableOpacity
                    activeOpacity={0.85}
                    style={styles.removeStepBtn}
                    onPress={() => removeStep(index)}
                  >
                    <Ionicons name="trash-outline" size={18} color="#e11d48" />
                    <Text style={styles.removeStepText}>Remove</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.labelRowSimple}>
                  <FieldLabel label="Step Image" required />
                </View>
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={styles.stepImageBox}
                  onPress={() => openPhotoSource(index)}
                >
                  {step.image ? (
                    <Image source={{ uri: step.image }} style={styles.stepImage} />
                  ) : (
                    <View style={styles.stepPlaceholder}>
                      <Ionicons name="image" size={24} color={PINK_DARK} />
                      <Text style={styles.stepPlaceholderText}>Upload Image</Text>
                    </View>
                  )}
                </TouchableOpacity>

                <View style={styles.labelRowSimple}>
                  <FieldLabel label="Step Description" required />
                </View>
                <TextInput
                  placeholder="Describe this step..."
                  placeholderTextColor="#9ca3af"
                  style={[styles.input, styles.stepInput]}
                  multiline
                  value={step.text}
                  onChangeText={(text) => {
                    const updated = [...steps];
                    updated[index].text = text;
                    setSteps(updated);
                  }}
                />
              </View>
            ))}
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Extra Helpful Notes</Text>

            <View style={styles.labelRowSimple}>
              <Text style={styles.fieldLabel}>Safety Notes</Text>
              <OptionalNote />
            </View>
            <TextInput
              placeholder="Example: Be careful when using scissors or hot glue."
              placeholderTextColor="#9ca3af"
              style={[styles.input, styles.textArea]}
              multiline
              value={safetyNotes}
              onChangeText={setSafetyNotes}
            />

            <View style={styles.labelRowSimple}>
              <Text style={styles.fieldLabel}>Tips / Warnings</Text>
              <OptionalNote />
            </View>
            <TextInput
              placeholder="Example: Use thicker fabric for better shape."
              placeholderTextColor="#9ca3af"
              style={[styles.input, styles.textArea]}
              multiline
              value={tips}
              onChangeText={setTips}
            />
          </View>

          <TouchableOpacity
            activeOpacity={0.85}
            style={[
              styles.submitBtn,
              (uploading || submitting) && styles.submitBtnDisabled,
            ]}
            onPress={postDIY}
            disabled={uploading || submitting}
          >
            {uploading || submitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons name="cloud-upload-outline" size={20} color="#fff" />
                <Text style={styles.submitText}>Post DIY</Text>
              </>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal
        visible={photoSourceVisible}
        transparent
        animationType="fade"
        onRequestClose={closePhotoSource}
      >
        <TouchableOpacity
          activeOpacity={1}
          style={styles.photoSourceOverlay}
          onPress={closePhotoSource}
        >
          <TouchableOpacity activeOpacity={1} style={styles.photoSourceCard}>
            <View style={styles.photoSourceHandle} />

            <Text style={styles.photoSourceHeading}>Add Photo</Text>
            <Text style={styles.photoSourceDescription}>
              Choose how you want to add your image.
            </Text>

            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.photoSourceOption}
              onPress={() => handlePhotoSourcePick("camera")}
            >
              <View style={styles.photoSourceIconWrap}>
                <Ionicons name="camera-outline" size={20} color={PINK_DARK} />
              </View>

              <View style={styles.photoSourceTextWrap}>
                <Text style={styles.photoSourceTitle}>Take Photo</Text>
                <Text style={styles.photoSourceSubtitle}>
                  Use your camera to capture a new image.
                </Text>
              </View>

              <Ionicons name="chevron-forward" size={18} color={PINK_DARK} />
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.photoSourceOption}
              onPress={() => handlePhotoSourcePick("gallery")}
            >
              <View style={styles.photoSourceIconWrap}>
                <Ionicons name="images-outline" size={20} color={PINK_DARK} />
              </View>

              <View style={styles.photoSourceTextWrap}>
                <Text style={styles.photoSourceTitle}>Choose from Gallery</Text>
                <Text style={styles.photoSourceSubtitle}>
                  Pick an existing photo from your library.
                </Text>
              </View>

              <Ionicons name="chevron-forward" size={18} color={PINK_DARK} />
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      <BottomNavBar
        activeTab="add"
        addRoute="/addDiy"
        profileRoute="/profile"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: BG,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: BORDER,
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: LIGHT_PINK,
    borderWidth: 1,
    borderColor: BORDER,
  },
  backButtonPlaceholder: {
    width: 42,
    height: 42,
  },
  topTitleWrap: {
    flex: 1,
    alignItems: "center",
  },
  topTitle: {
    fontSize: 20,
    fontWeight: "900",
    color: TEXT,
  },
  topSubtitle: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: "600",
    color: MUTED,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 105,
  },
  heroCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: BORDER,
    marginBottom: 14,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  heroIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: BG,
  },
  heroTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: TEXT,
  },
  heroText: {
    marginTop: 3,
    fontSize: 12.5,
    color: MUTED,
    lineHeight: 18,
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: BORDER,
    shadowColor: "#000",
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "900",
    color: TEXT,
    marginBottom: 10,
  },
  sectionSubtitle: {
    marginTop: -5,
    marginBottom: 8,
    fontSize: 12,
    color: MUTED,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  labelRowSimple: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 10,
    marginBottom: 6,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: "800",
    color: TEXT,
  },
  requiredStar: {
    color: PINK_DARK,
    fontWeight: "900",
  },
  optionalText: {
    fontSize: 11,
    fontWeight: "800",
    color: PINK,
    backgroundColor: BG,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: "hidden",
  },
  input: {
    minHeight: 48,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: TEXT,
  },
  textArea: {
    minHeight: 96,
    textAlignVertical: "top",
  },
  customSelectButton: {
    minHeight: 54,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: "#fff",
    paddingHorizontal: 14,
    paddingVertical: 9,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 2,
  },
  customSelectTextWrap: {
    flex: 1,
    paddingRight: 10,
  },
  customSelectSmallLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: PINK,
    marginBottom: 2,
  },
  customSelectValue: {
    fontSize: 14,
    fontWeight: "700",
    color: TEXT,
  },
  customSelectPlaceholder: {
    color: "#9ca3af",
    fontWeight: "600",
  },
  dropdownOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  dropdownCard: {
    maxHeight: "70%",
    backgroundColor: "#fff",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: BORDER,
    overflow: "hidden",
  },
  dropdownHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: BORDER,
    backgroundColor: LIGHT_PINK,
  },
  dropdownTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: TEXT,
  },
  dropdownScroll: {
    maxHeight: 380,
  },
  dropdownScrollContent: {
    padding: 10,
  },
  dropdownOption: {
    minHeight: 48,
    borderRadius: 14,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  dropdownOptionSelected: {
    backgroundColor: BG,
  },
  dropdownOptionText: {
    fontSize: 14,
    fontWeight: "700",
    color: TEXT,
  },
  dropdownOptionTextSelected: {
    color: PINK_DARK,
    fontWeight: "900",
  },
  thumbnailRatioText: {
    fontSize: 11,
    fontWeight: "800",
    color: PINK,
  },
  thumbnailBox: {
    width: "100%",
    aspectRatio: 3 / 4,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: LIGHT_PINK,
    overflow: "hidden",
  },
  thumbnailImage: {
    width: "100%",
    height: "100%",
    resizeMode: "contain",
    backgroundColor: LIGHT_PINK,
  },
  thumbnailPlaceholder: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  cameraCircle: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: BORDER,
    marginBottom: 12,
  },
  thumbnailText: {
    fontSize: 16,
    fontWeight: "900",
    color: TEXT,
  },
  thumbnailSubtext: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: "600",
    color: MUTED,
  },
  smallPinkButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: BG,
    color: PINK_DARK,
    fontSize: 12,
    fontWeight: "900",
    overflow: "hidden",
  },
  emptyStepsBox: {
    alignItems: "center",
    justifyContent: "center",
    padding: 18,
    borderRadius: 16,
    backgroundColor: LIGHT_PINK,
    borderWidth: 1,
    borderColor: BORDER,
  },
  emptyText: {
    marginTop: 8,
    fontSize: 13,
    color: MUTED,
    textAlign: "center",
    lineHeight: 19,
  },
  stepBox: {
    marginTop: 12,
    padding: 13,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: "#fffafd",
  },
  stepHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  stepTitle: {
    fontSize: 15,
    fontWeight: "900",
    color: TEXT,
  },
  removeStepBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "#fff1f2",
  },
  removeStepText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#e11d48",
  },
  stepImageBox: {
    width: "100%",
    height: 190,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: LIGHT_PINK,
    overflow: "hidden",
    marginBottom: 8,
  },
  stepImage: {
    width: "100%",
    height: "100%",
    resizeMode: "cover",
  },
  stepPlaceholder: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  stepPlaceholderText: {
    marginTop: 6,
    fontSize: 13,
    fontWeight: "800",
    color: PINK_DARK,
  },
  stepInput: {
    minHeight: 78,
    textAlignVertical: "top",
  },
  submitBtn: {
    minHeight: 54,
    borderRadius: 18,
    backgroundColor: PINK,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginBottom: 12,
    shadowColor: PINK,
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 3,
  },
  submitBtnDisabled: {
    opacity: 0.65,
  },
  submitText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "900",
  },
  photoSourceOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "flex-end",
  },
  photoSourceCard: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 26,
    borderWidth: 1,
    borderColor: BORDER,
  },
  photoSourceHandle: {
    width: 46,
    height: 4,
    borderRadius: 999,
    backgroundColor: BORDER,
    alignSelf: "center",
    marginBottom: 12,
  },
  photoSourceHeading: {
    fontSize: 19,
    fontWeight: "900",
    color: TEXT,
    textAlign: "center",
  },
  photoSourceDescription: {
    marginTop: 4,
    marginBottom: 14,
    fontSize: 13,
    color: MUTED,
    textAlign: "center",
  },
  photoSourceOption: {
    minHeight: 70,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: LIGHT_PINK,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    marginTop: 10,
  },
  photoSourceIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
    marginRight: 12,
  },
  photoSourceTextWrap: {
    flex: 1,
  },
  photoSourceTitle: {
    fontSize: 14,
    fontWeight: "900",
    color: TEXT,
  },
  photoSourceSubtitle: {
    marginTop: 2,
    fontSize: 12,
    color: MUTED,
  },
  navBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-evenly",
    borderTopWidth: 1,
    borderColor: BORDER,
    backgroundColor: BG,
    paddingHorizontal: 10,
    paddingTop: 8,
  },
  navItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  navText: {
    fontSize: 12,
    marginTop: 2,
    fontWeight: "600",
    color: TEXT,
  },
  navTextActive: {
    color: PINK,
  },
});
