// app/editUserPosts.tsx
import { Ionicons } from "@expo/vector-icons";
import { Picker } from "@react-native-picker/picker";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  doc,
  getDoc,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import { geohashForLocation } from "geofire-common";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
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

let MapView: any = () => null;
let Marker: any = () => null;
try {
  if (Platform.OS !== "web") {
    const maps = require("react-native-maps");
    MapView = maps.default;
    Marker = maps.Marker;
  }
} catch (err) {
  console.log("MapView not loaded on web:", err);
}

import AppHeader from "./components/AppHeader";
import BottomNavBar from "./components/BottomNavBar";
import { auth, db } from "../src/firebase/firebaseConfig";

/* ─────────────────────────────
   CONSTANTS / THEME
───────────────────────────── */

const PINK = "#DE638A";
const PINK_DARK = "#C94F73";
const BG = "#FFF7F8";
const CARD = "#FFFFFF";
const BORDER = "#F3D9F3";
const TEXT = "#2C2C2C";
const MUTED = "#6B7280";

const CLOTHING_TYPES = [
  "T-Shirt",
  "Shirt/Blouse",
  "Pants/Jeans",
  "Shorts",
  "Dress",
  "Skirt",
  "Jacket/Coat",
  "Hoodie/Sweater",
  "Footwear",
  "Accessories",
  "Other",
] as const;

const CONDITIONS = [
  "New with tags",
  "Like new",
  "Gently used",
  "Used",
  "Well-worn",
  "Other",
] as const;

const GENDER_FITS = [
  "Unisex",
  "Men's",
  "Women's",
  "Oversized",
  "Regular fit",
] as const;

const CATEGORIES = ["Swap", "Give away"] as const;
const MAX_IMAGES = 8;

// ⚠️ Replace if you actually use Places for manual address
const GOOGLE_PLACES_API_KEY = "YOUR_GOOGLE_PLACES_API_KEY_HERE";

type ClothingItemForm = {
  images: string[];
  itemTitle: string;
  clothingType: string;
  otherClothingType: string;
  size: string;
  customSize: string;
  genderFit: string;
  sizeDescription: string;
  condition: string;
  customCondition: string;
  defectNotes: string;
  extraDetails: string;
};

type PlaceSuggestion = {
  description: string;
  place_id: string;
};

export default function EditUserPostsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id, postId } = useLocalSearchParams<{ id?: string; postId?: string }>();
  const effectivePostId = Array.isArray(id)
    ? id[0]
    : id || (Array.isArray(postId) ? postId[0] : postId);

  const [item, setItem] = useState<ClothingItemForm | null>(null);
  const [category, setCategory] = useState("");
  const [locationMode, setLocationMode] = useState<"none" | "gps" | "manual" | "map">(
    "none"
  );
  const [manualAddress, setManualAddress] = useState("");
  const [locationLabel, setLocationLabel] = useState("");
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [geohash, setGeohash] = useState<string | null>(null);

  const [manualSuggestions, setManualSuggestions] = useState<PlaceSuggestion[]>(
    []
  );
  const [isSearchingAddress, setIsSearchingAddress] = useState(false);
  const [addressSearchError, setAddressSearchError] = useState<string | null>(
    null
  );

  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [photoSourceVisible, setPhotoSourceVisible] = useState(false);

  const [noticeConfig, setNoticeConfig] = useState<{
    visible: boolean;
    type: "success" | "error" | "info";
    title: string;
    message: string;
    onClose?: (() => void) | null;
  }>({
    visible: false,
    type: "info",
    title: "",
    message: "",
    onClose: null,
  });

  const showNotice = (config: {
    type?: "success" | "error" | "info";
    title: string;
    message: string;
    onClose?: (() => void) | null;
  }) => {
    setNoticeConfig({
      visible: true,
      type: config.type || "info",
      title: config.title,
      message: config.message,
      onClose: config.onClose || null,
    });
  };

  const closeNotice = () => {
    const action = noticeConfig.onClose;
    setNoticeConfig((prev) => ({
      ...prev,
      visible: false,
      onClose: null,
    }));
    if (action) action();
  };

  const goBackToSource = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/profile");
  };

  /* ─────────────────────────────
     LOAD EXISTING POST
  ────────────────────────────── */
  useEffect(() => {
    const loadPost = async () => {
      if (!effectivePostId) {
        setLoading(false);
        showNotice({
          type: "error",
          title: "No post selected",
          message: "Please open this screen from one of your posts.",
          onClose: () => router.back(),
        });
        return;
      }
      try {
        setLoading(true);
        const snap = await getDoc(doc(db, "posts", effectivePostId));
        if (!snap.exists()) {
          showNotice({
            type: "error",
            title: "Post not found",
            message: "This post does not exist anymore.",
            onClose: () => router.back(),
          });
          return;
        }
        const data = snap.data() as any;

        // Map Firestore doc -> ClothingItemForm
        const existingClothingType: string = data.clothingType || "";
        let clothingType = existingClothingType;
        let otherClothingType = "";

        if (
          existingClothingType &&
          !CLOTHING_TYPES.includes(existingClothingType as any)
        ) {
          clothingType = "Other";
          otherClothingType = existingClothingType;
        }

        // Handle size/custom
        const standardSizes = [
          "XS",
          "S",
          "M",
          "L",
          "XL",
          "XXL",
          "5",
          "6",
          "7",
          "8",
          "9",
          "10",
          "11",
          "One Size",
          "Small",
          "Medium",
          "Large",
        ];
        let size = data.size || "";
        let customSize = "";
        if (size && !standardSizes.includes(size)) {
          customSize = size;
          size = "Custom";
        }

        const existingCondition: string = data.condition || "";
        let condition = existingCondition;
        let customCondition = "";
        if (
          existingCondition &&
          !CONDITIONS.includes(existingCondition as any)
        ) {
          condition = "Other";
          customCondition = existingCondition;
        }

        const initialItem: ClothingItemForm = {
          images: Array.isArray(data.images) ? data.images : [],
          itemTitle: data.itemTitle || data.description || "",
          clothingType,
          otherClothingType,
          size: size || "",
          customSize,
          genderFit: data.genderFit || "",
          sizeDescription: data.sizeDescription || "",
          condition: condition || "",
          customCondition,
          defectNotes:
            data.defectNotes && data.defectNotes !== "N/A"
              ? data.defectNotes
              : "",
          extraDetails: data.extraDetails || "",
        };

        setItem(initialItem);
        setCategory(data.category || "");
        setLocationLabel(data.location || "");
        setLat(typeof data.lat === "number" ? data.lat : null);
        setLng(typeof data.lng === "number" ? data.lng : null);
        setGeohash(data.geohash || null);
        setManualAddress(data.location || "");

        if (!data.location) {
          setLocationMode("none");
        } else if (typeof data.lat === "number" && typeof data.lng === "number") {
          setLocationMode("gps");
        } else {
          setLocationMode("manual");
        }
      } catch (e) {
        console.error("Edit load error:", e);
        showNotice({
          type: "error",
          title: "Failed to load post",
          message: "Please try opening the post again.",
          onClose: () => router.back(),
        });
      } finally {
        setLoading(false);
      }
    };

    loadPost();
  }, [effectivePostId, router]);

  /* ─────────────────────────────
     HELPERS
  ────────────────────────────── */

  const updateItem = (field: keyof ClothingItemForm, value: string | string[]) => {
    setItem((prev) => (prev ? { ...prev, [field]: value } : prev));
  };

  /* ───── Media Upload ───── */

  const ensureMediaPermissions = async () => {
    const lib = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (lib.status !== "granted") {
      showNotice({ type: "error", title: "Permission needed", message: "Please allow photo library access." });
      return false;
    }
    return true;
  };

  const chooseImageSource = async () => {
    if (!item) return;
    setPhotoSourceVisible(true);
  };

  const addFromGallery = async () => {
    if (!item) return;
    const ok = await ensureMediaPermissions();
    if (!ok) return;

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.8,
      allowsMultipleSelection: true,
      selectionLimit: MAX_IMAGES,
    });

    if (!result.canceled) {
      const imgs = [...item.images, ...result.assets.map((a) => a.uri)];
      updateItem("images", imgs.slice(0, MAX_IMAGES));
    }
  };

  const takePhoto = async () => {
    if (!item) return;
    const cam = await ImagePicker.requestCameraPermissionsAsync();
    if (cam.status !== "granted") {
      showNotice({ type: "error", title: "Camera access needed", message: "Please allow camera access to take a photo." });
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.8 });
    if (!result.canceled) {
      const imgs = [...item.images, result.assets[0].uri];
      updateItem("images", imgs.slice(0, MAX_IMAGES));
    }
  };

  /* ───── Location Handling ───── */

  const useCurrentLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        showNotice({ type: "error", title: "Location access needed", message: "Please allow location access to use your current location." });
        return;
      }

      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      const la = pos.coords.latitude;
      const ln = pos.coords.longitude;
      setLat(la);
      setLng(ln);
      setGeohash(geohashForLocation([la, ln]));

      const places = await Location.reverseGeocodeAsync({
        latitude: la,
        longitude: ln,
      });

      if (places.length > 0) {
        const p = places[0];
        const formatted = [
          p.subregion || p.district || p.name,
          p.city,
          p.region,
        ]
          .filter(Boolean)
          .join(", ");
        setLocationLabel(formatted);
      } else {
        setLocationLabel(`${la.toFixed(3)}, ${ln.toFixed(3)}`);
      }
    } catch (e) {
      console.error(e);
      showNotice({ type: "error", title: "Location error", message: "Could not get your location. Please try again." });
    }
  };

  /* ───── Manual Address Suggestions ───── */

  const fetchAddressSuggestions = async (input: string) => {
    if (!GOOGLE_PLACES_API_KEY || GOOGLE_PLACES_API_KEY === "YOUR_GOOGLE_PLACES_API_KEY_HERE") {
      console.log("Google Places API key missing; skipping suggestions.");
      return;
    }

    try {
      setIsSearchingAddress(true);
      setAddressSearchError(null);

      const encoded = encodeURIComponent(input);
      const url = `https://maps.googleapis.com/maps/api/place/autocomplete/json?input=${encoded}&types=geocode&components=country:ph&key=${GOOGLE_PLACES_API_KEY}`;

      const resp = await fetch(url);
      const json = await resp.json();

      if (json.status !== "OK") {
        console.log("Places autocomplete status:", json.status);
        setManualSuggestions([]);
        return;
      }

      const suggestions: PlaceSuggestion[] = json.predictions.map(
        (p: any) => ({
          description: p.description,
          place_id: p.place_id,
        })
      );
      setManualSuggestions(suggestions);
    } catch (e) {
      console.error("Places autocomplete error:", e);
      setAddressSearchError("Can't load suggestions right now.");
      setManualSuggestions([]);
    } finally {
      setIsSearchingAddress(false);
    }
  };

  useEffect(() => {
    if (locationMode !== "manual") {
      setManualSuggestions([]);
      return;
    }

    const trimmed = manualAddress.trim();
    if (trimmed.length < 3) {
      setManualSuggestions([]);
      return;
    }

    const timeoutId = setTimeout(() => {
      fetchAddressSuggestions(trimmed);
    }, 400);

    return () => clearTimeout(timeoutId);
  }, [manualAddress, locationMode]);

  const handleSelectSuggestion = (s: PlaceSuggestion) => {
    setManualAddress(s.description);
    setManualSuggestions([]);
    setAddressSearchError(null);
  };

  /* ─────────────────────────────
     SAVE CHANGES
  ────────────────────────────── */

  const saveChanges = async () => {
    if (!effectivePostId) return;
    const user = auth.currentUser;
    if (!user) {
      return showNotice({ type: "error", title: "Not signed in", message: "Please log in before editing this post." });
    }
    if (!item) return;

    if (!category) return showNotice({ type: "error", title: "Select a category", message: "Please choose whether this item is for swap or giveaway." });

    let finalLocation = "";

    let postLat: number | null = lat;
    let postLng: number | null = lng;
    let postGeohash: string | null = geohash;

    try {
      if (locationMode === "none") {
        finalLocation = "";
        postLat = null;
        postLng = null;
        postGeohash = null;
      } else if (locationMode === "gps") {
        if (postLat == null || postLng == null) {
          return showNotice({ type: "error", title: "Location required", message: "Please tap Use current to set your GPS location." });
        }
        if (!locationLabel.trim()) {
          finalLocation = `${postLat.toFixed(3)}, ${postLng.toFixed(3)}`;
        } else {
          finalLocation = locationLabel.trim();
        }
        if (!postGeohash) {
          postGeohash = geohashForLocation([postLat, postLng]);
        }
      } else if (locationMode === "manual") {
        if (!manualAddress.trim()) {
          return showNotice({ type: "error", title: "Location required", message: "Please enter your address." });
        }
        finalLocation = manualAddress.trim();
        postLat = null;
        postLng = null;
        postGeohash = null;
      } else if (locationMode === "map") {
        if (postLat == null || postLng == null) {
          return showNotice({ type: "error", title: "Location required", message: "Please move the marker on the map to set the location." });
        }
        if (!locationLabel.trim()) {
          finalLocation = `${postLat.toFixed(3)}, ${postLng.toFixed(3)}`;
        } else {
          finalLocation = locationLabel.trim();
        }
        if (!postGeohash) {
          postGeohash = geohashForLocation([postLat, postLng]);
        }
      }
    } catch (e: any) {
      console.error("Geocode error:", e);
      return showNotice({ type: "error", title: "Location error", message: "There was a problem resolving the location. Please try again." });
    }

    const resolvedClothingType =
      item.clothingType === "Other"
        ? item.otherClothingType.trim()
        : item.clothingType;
    const resolvedCondition =
      item.condition === "Other"
        ? item.customCondition.trim()
        : item.condition;

    const resolvedSize =
      item.clothingType !== "Accessories"
        ? item.size === "Custom"
          ? item.customSize.trim()
          : item.size || ""
        : "";

    if (
      !item.itemTitle.trim() ||
      !resolvedClothingType ||
      !resolvedCondition ||
      item.images.length === 0 ||
      (item.clothingType !== "Accessories" && !resolvedSize)
    ) {
      return showNotice({ type: "error", title: "Missing details", message: "Please complete all required fields before saving." });
    }

    try {
      setIsSaving(true);

      // Upload only local images (file:// etc). Keep existing URLs.
      const finalImages: string[] = [];
      for (const uri of item.images) {
        if (uri.startsWith("http")) {
          finalImages.push(uri);
        } else {
          const formData = new FormData();
          formData.append(
            "file",
            {
              uri,
              type: "image/jpeg",
              name: `photo_${Date.now()}.jpg`,
            } as any
          );
          formData.append("upload_preset", "unsigned_present");
          formData.append("cloud_name", "ds63bguzo");

          const res = await fetch(
            "https://api.cloudinary.com/v1_1/ds63bguzo/image/upload",
            {
              method: "POST",
              body: formData,
            }
          );

          const data = await res.json();
          if (data.secure_url) finalImages.push(data.secure_url);
          else {
            console.warn("Cloudinary upload failed", data);
          }
        }
      }

      const updateData: any = {
        images: finalImages,
        itemTitle: item.itemTitle.trim(),
        description: item.itemTitle.trim(),
        clothingType: resolvedClothingType,
        genderFit: item.genderFit || "",
        size: resolvedSize,
        sizeDescription: item.sizeDescription.trim(),
        condition: resolvedCondition,
        defectNotes: item.defectNotes.trim() || "N/A",
        extraDetails: item.extraDetails.trim(),
        category,
        location: finalLocation,
        lat: postLat,
        lng: postLng,
        geohash: postGeohash,
        updatedAt: serverTimestamp(),
      };

      await updateDoc(doc(db, "posts", effectivePostId), updateData);

      showNotice({
        type: "success",
        title: "Post updated",
        message: "Your changes were saved successfully.",
        onClose: () => router.back(),
      });
    } catch (err: any) {
      console.error("Update error:", err);
      showNotice({
        type: "error",
        title: "Update failed",
        message: err.message || "Failed to update post.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  /* ─────────────────────────────
     UI
  ────────────────────────────── */

  const NoticeModal = () => (
    <Modal
      visible={noticeConfig.visible}
      transparent
      animationType="fade"
      onRequestClose={closeNotice}
    >
      <View style={styles.noticeOverlay}>
        <View style={styles.noticeCard}>
          <View
            style={[
              styles.noticeIconWrap,
              noticeConfig.type === "success"
                ? styles.noticeSuccessIcon
                : noticeConfig.type === "error"
                ? styles.noticeErrorIcon
                : styles.noticeInfoIcon,
            ]}
          >
            <Ionicons
              name={
                noticeConfig.type === "success"
                  ? "checkmark-circle-outline"
                  : noticeConfig.type === "error"
                  ? "alert-circle-outline"
                  : "information-circle-outline"
              }
              size={28}
              color="#fff"
            />
          </View>

          <Text style={styles.noticeTitle}>{noticeConfig.title}</Text>
          <Text style={styles.noticeMessage}>{noticeConfig.message}</Text>

          <TouchableOpacity style={styles.noticeButton} onPress={closeNotice}>
            <Text style={styles.noticeButtonText}>OK</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );

  if (loading || !item) {
    return (
      <View style={styles.centerLoading}>
        {loading ? <ActivityIndicator size="large" color={PINK} /> : null}
        <NoticeModal />
      </View>
    );
  }

  const sizeOptions =
    item.clothingType === "Footwear"
      ? ["5", "6", "7", "8", "9", "10", "11"]
      : item.clothingType === "Accessories"
      ? ["One Size", "Small", "Medium", "Large"]
      : ["XS", "S", "M", "L", "XL", "XXL", "Custom"];

  const titleLength = item.itemTitle.length;

  return (
    <View style={styles.screen}>
      <AppHeader
        title="Edit Post"
        subtitle="Update your listing details"
        onBackPress={goBackToSource}
        topInset={insets.top}
        backgroundColor={CARD}
        borderColor={BORDER}
        showBottomBorder
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <View style={styles.container}>
            <View style={styles.heroCard}>
              <View style={styles.heroIconWrap}>
                <Ionicons name="create-outline" size={26} color={PINK_DARK} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.heroTitle}>Edit your listing</Text>
                <Text style={styles.heroText}>
                  Fields marked with <Text style={styles.requiredStar}>*</Text> are required. Keep your item details accurate so other users know what to expect.
                </Text>
              </View>
            </View>

            {/* ITEM BLOCK (single item) */}
            <View style={styles.itemBlock}>
              {/* IMAGES */}
              <View style={styles.imagesRow}>
                {item.images.map((uri, idx) => (
                  <View key={idx} style={styles.imageWrap}>
                    <Image source={{ uri }} style={styles.thumb} />
                    <TouchableOpacity
                      style={styles.removeBadge}
                      onPress={() => {
                        const imgs = item.images.filter((_, i) => i !== idx);
                        updateItem("images", imgs);
                      }}
                    >
                      <Ionicons name="close" size={14} color="#fff" />
                    </TouchableOpacity>
                  </View>
                ))}
                {item.images.length < MAX_IMAGES && (
                  <TouchableOpacity
                    onPress={chooseImageSource}
                    style={styles.addThumb}
                  >
                    <Ionicons name="camera" size={26} color="#888" />
                    <Text style={styles.addText}>Add photos</Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* ITEM TITLE */}
              <View style={styles.labelRow}>
                <Text style={styles.fieldLabel}>Item Title *</Text>
                <Text style={styles.charCount}>{titleLength}/150</Text>
              </View>
              <TextInput
                placeholder="e.g. Black cropped shirt"
                value={item.itemTitle}
                maxLength={150}
                onChangeText={(t) => updateItem("itemTitle", t)}
                style={styles.input}
              />

              {/* CLOTHING TYPE */}
              <Text style={styles.fieldLabel}>Clothing Type *</Text>
              <View style={styles.pickerWrap}>
                <Picker
                  selectedValue={item.clothingType}
                  onValueChange={(v) =>
                    updateItem("clothingType", v as string)
                  }
                >
                  <Picker.Item label="Select clothing type" value="" />
                  {CLOTHING_TYPES.map((t) => (
                    <Picker.Item key={t} label={t} value={t} />
                  ))}
                </Picker>
              </View>

              {item.clothingType === "Other" && (
                <TextInput
                  placeholder="Enter clothing type"
                  value={item.otherClothingType}
                  onChangeText={(t) =>
                    updateItem("otherClothingType", t)
                  }
                  style={styles.input}
                />
              )}

              {/* SIZE */}
              {item.clothingType !== "Accessories" && (
                <>
                  <Text style={styles.fieldLabel}>Size *</Text>
                  <View style={styles.pickerWrap}>
                    <Picker
                      selectedValue={item.size}
                      onValueChange={(v) => updateItem("size", v as string)}
                    >
                      <Picker.Item label="Select size" value="" />
                      {sizeOptions.map((s) => (
                        <Picker.Item key={s} label={s} value={s} />
                      ))}
                    </Picker>
                  </View>

                  {item.size === "Custom" && (
                    <TextInput
                      placeholder="Enter custom size"
                      value={item.customSize}
                      onChangeText={(t) =>
                        updateItem("customSize", t)
                      }
                      style={styles.input}
                    />
                  )}

                  <Text style={styles.fieldLabel}>
                    Size & measurements (optional)
                  </Text>
                  <TextInput
                    placeholder="e.g. Waist 28, Bust 34, Length 20"
                    value={item.sizeDescription}
                    onChangeText={(t) =>
                      updateItem("sizeDescription", t)
                    }
                    style={[styles.input, { minHeight: 60 }]}
                    multiline
                  />
                </>
              )}

              {/* CONDITION */}
        <Text style={styles.fieldLabel}>Condition *</Text>
        <View style={styles.pickerWrap}>
          <Picker
            selectedValue={item.condition}
                  onValueChange={(v) =>
                    updateItem("condition", v as string)
                  }
                >
                  <Picker.Item label="Select condition" value="" />
                  {CONDITIONS.map((c) => (
                    <Picker.Item key={c} label={c} value={c} />
            ))}
          </Picker>
        </View>

        {item.condition === "Other" && (
          <TextInput
            placeholder="Enter custom condition"
            value={item.customCondition}
            onChangeText={(t) => updateItem("customCondition", t)}
            style={styles.input}
          />
        )}

              {/* DEFECT NOTES */}
              <Text style={styles.fieldLabel}>Defect notes (optional)</Text>
              <TextInput
                placeholder="e.g. Small stain on sleeve. Leave empty if none."
                value={item.defectNotes}
                onChangeText={(t) => updateItem("defectNotes", t)}
                style={styles.input}
                multiline
              />

              {/* GENDER / FIT */}
              <Text style={styles.fieldLabel}>Gender / Fit (optional)</Text>
              <View style={styles.pickerWrap}>
                <Picker
                  selectedValue={item.genderFit}
                  onValueChange={(v) =>
                    updateItem("genderFit", v as string)
                  }
                >
                  <Picker.Item label="Select gender/fit" value="" />
                  {GENDER_FITS.map((g) => (
                    <Picker.Item key={g} label={g} value={g} />
                  ))}
                </Picker>
              </View>

              {/* EXTRA DETAILS */}
              <Text style={styles.fieldLabel}>Extra details (optional)</Text>
              <TextInput
                placeholder="Style, how it feels, how you like to wear it..."
                value={item.extraDetails}
                onChangeText={(t) =>
                  updateItem("extraDetails", t)
                }
                style={[styles.input, { minHeight: 60 }]}
                multiline
              />
            </View>

            {/* CATEGORY & LOCATION */}
            <Text style={[styles.sectionTitle, { marginTop: 20 }]}>
              Listing Details
            </Text>

            <Text style={styles.fieldLabel}>Category *</Text>
            <View style={styles.pickerWrap}>
              <Picker
                selectedValue={category}
                onValueChange={(v) => setCategory(v)}
              >
                <Picker.Item label="Select category" value="" />
                {CATEGORIES.map((c) => (
                  <Picker.Item key={c} label={c} value={c} />
                ))}
              </Picker>
            </View>

            <Text style={styles.fieldLabel}>Location Method</Text>
            <View style={styles.pickerWrap}>
              <Picker
                selectedValue={locationMode}
                onValueChange={(v) => setLocationMode(v)}
              >
                <Picker.Item label="Location Off" value="none" />
                <Picker.Item label="Use Current Location" value="gps" />
                <Picker.Item label="Manual Address" value="manual" />
                <Picker.Item label="Pick on Map" value="map" />
              </Picker>
            </View>

            {locationMode === "gps" && (
              <View style={styles.locRow}>
                <Text style={styles.locNote}>
                  {lat && lng
                    ? `✓ ${
                        locationLabel ||
                        `(${lat.toFixed(4)}, ${lng.toFixed(4)})`
                      }`
                    : "Not added"}
                </Text>
                <TouchableOpacity
                  onPress={useCurrentLocation}
                  style={styles.locBtn}
                >
                  <Ionicons name="locate" size={16} color="#fff" />
                  <Text style={styles.locBtnText}>Use current</Text>
                </TouchableOpacity>
              </View>
            )}

            {locationMode === "manual" && (
              <View>
                <TextInput
                  placeholder="Enter full address"
                  value={manualAddress}
                  onChangeText={setManualAddress}
                  style={styles.input}
                />
                {isSearchingAddress && (
                  <View style={styles.suggestionStatusRow}>
                    <ActivityIndicator size="small" color={PINK} />
                    <Text style={styles.suggestionStatusText}>
                      Searching suggestions…
                    </Text>
                  </View>
                )}
                {addressSearchError && (
                  <Text style={styles.suggestionError}>
                    {addressSearchError}
                  </Text>
                )}
                {manualSuggestions.length > 0 && (
                  <View style={styles.suggestionBox}>
                    {manualSuggestions.map((s) => (
                      <TouchableOpacity
                        key={s.place_id}
                        style={styles.suggestionItem}
                        onPress={() => handleSelectSuggestion(s)}
                      >
                        <Ionicons
                          name="location-outline"
                          size={16}
                          color="#6B7280"
                          style={{ marginRight: 6 }}
                        />
                        <Text
                          style={styles.suggestionText}
                          numberOfLines={2}
                        >
                          {s.description}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>
            )}

            {locationMode === "map" && (
              <View style={styles.mapWrapper}>
                {Platform.OS !== "web" ? (
                  <MapView
                    style={{ flex: 1 }}
                    initialRegion={{
                      latitude: lat || 14.5995,
                      longitude: lng || 120.9842,
                      latitudeDelta: 0.01,
                      longitudeDelta: 0.01,
                    }}
                  >
                    <Marker
                      draggable
                      coordinate={{
                        latitude: lat || 14.5995,
                        longitude: lng || 120.9842,
                      }}
                      onDragEnd={async (e: any) => {
                        const { latitude, longitude } =
                          e.nativeEvent.coordinate;
                        setLat(latitude);
                        setLng(longitude);
                        setGeohash(
                          geohashForLocation([latitude, longitude])
                        );

                        try {
                          const places =
                            await Location.reverseGeocodeAsync({
                              latitude,
                              longitude,
                            });
                          if (places.length > 0) {
                            const p = places[0];
                            const formatted = [
                              p.subregion || p.district || p.name,
                              p.city,
                              p.region,
                            ]
                              .filter(Boolean)
                              .join(", ");
                            setLocationLabel(formatted);
                          } else {
                            setLocationLabel(
                              `${latitude.toFixed(
                                3
                              )}, ${longitude.toFixed(3)}`
                            );
                          }
                        } catch (err) {
                          console.error("Reverse geocode failed:", err);
                          setLocationLabel(
                            `${latitude.toFixed(
                              3
                            )}, ${longitude.toFixed(3)}`
                          );
                        }
                      }}
                    />
                  </MapView>
                ) : (
                  <View style={styles.mapFallback}>
                    <Text style={{ color: "#888" }}>
                      Map not available on web preview
                    </Text>
                  </View>
                )}
              </View>
            )}

            {/* SAVE BUTTON */}
            <TouchableOpacity
              style={[
                styles.primaryBtn,
                isSaving && { opacity: 0.7 },
              ]}
              onPress={saveChanges}
              disabled={isSaving}
              activeOpacity={0.9}
            >
              <Text style={styles.primaryBtnText}>
                {isSaving ? "Saving…" : "Save changes"}
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>


      <NoticeModal />


      <Modal visible={photoSourceVisible} transparent animationType="fade" onRequestClose={() => setPhotoSourceVisible(false)}>
        <View style={styles.photoOverlay}>
          <View style={styles.photoCard}>
            <View style={styles.photoHeader}>
              <Text style={styles.photoTitle}>Add Photos</Text>
              <TouchableOpacity onPress={() => setPhotoSourceVisible(false)} style={styles.photoClose}>
                <Ionicons name="close" size={22} color={TEXT} />
              </TouchableOpacity>
            </View>
            <TouchableOpacity activeOpacity={0.85} style={styles.photoOption} onPress={() => { setPhotoSourceVisible(false); takePhoto(); }}>
              <View style={styles.photoOptionIcon}><Ionicons name="camera-outline" size={22} color={PINK_DARK} /></View>
              <View style={{ flex: 1 }}><Text style={styles.photoOptionTitle}>Camera</Text><Text style={styles.photoOptionText}>Take a new photo of the item.</Text></View>
              <Ionicons name="chevron-forward" size={18} color="#9ca3af" />
            </TouchableOpacity>
            <TouchableOpacity activeOpacity={0.85} style={styles.photoOption} onPress={() => { setPhotoSourceVisible(false); addFromGallery(); }}>
              <View style={styles.photoOptionIcon}><Ionicons name="images-outline" size={22} color={PINK_DARK} /></View>
              <View style={{ flex: 1 }}><Text style={styles.photoOptionTitle}>Gallery</Text><Text style={styles.photoOptionText}>Choose images from your device.</Text></View>
              <Ionicons name="chevron-forward" size={18} color="#9ca3af" />
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <BottomNavBar activeTab="profile" />
    </View>
  );
}

/* ─────────────────────────────
   STYLES
───────────────────────────── */
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },
  topBar: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingBottom: 12, backgroundColor: CARD, borderBottomWidth: 1, borderBottomColor: BORDER },
  backButton: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: "#fff", borderWidth: 1, borderColor: BORDER },
  backButtonPlaceholder: { width: 42, height: 42 },
  topTitleWrap: { flex: 1, alignItems: "center", paddingHorizontal: 8 },
  topTitle: { fontSize: 20, fontWeight: "900", color: TEXT },
  topSubtitle: { marginTop: 2, fontSize: 12, color: MUTED, fontWeight: "600" },
  centerLoading: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: BG,
  },
  noticeOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 26,
  },
  noticeCard: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: "#fff",
    borderRadius: 24,
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 18,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#F3D9F3",
    shadowColor: "#000",
    shadowOpacity: 0.14,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  noticeIconWrap: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  noticeSuccessIcon: {
    backgroundColor: "#4caf50",
  },
  noticeErrorIcon: {
    backgroundColor: "#E25563",
  },
  noticeInfoIcon: {
    backgroundColor: PINK,
  },
  noticeTitle: {
    fontSize: 19,
    fontWeight: "900",
    color: "#2C2C2C",
    textAlign: "center",
    marginBottom: 8,
  },
  noticeMessage: {
    fontSize: 14,
    color: "#666",
    lineHeight: 21,
    textAlign: "center",
    marginBottom: 18,
  },
  noticeButton: {
    width: "100%",
    minHeight: 46,
    borderRadius: 14,
    backgroundColor: PINK,
    alignItems: "center",
    justifyContent: "center",
  },
  noticeButtonText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "900",
  },

  scrollContent: {
    flexGrow: 1,
    paddingBottom: 80,
    backgroundColor: BG,
  },
  container: { flex: 1, paddingHorizontal: 16, paddingTop: 16 },
  heroCard: { flexDirection: "row", alignItems: "flex-start", marginBottom: 14, padding: 14, borderRadius: 18, backgroundColor: "#FFF0F6", borderWidth: 1, borderColor: BORDER },
  heroIconWrap: { width: 48, height: 48, borderRadius: 24, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", marginRight: 12, borderWidth: 1, borderColor: BORDER },
  heroTitle: { fontSize: 18, fontWeight: "900", color: TEXT },
  heroText: { marginTop: 4, fontSize: 12.5, color: MUTED, lineHeight: 18 },
  requiredStar: { color: PINK_DARK, fontWeight: "900" },
  title: { fontSize: 22, fontWeight: "800", color: PINK },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#111827",
    marginBottom: 8,
  },
  itemBlock: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    padding: 12,
    borderRadius: 12,
    marginBottom: 16,
    backgroundColor: "#FFFFFF",
  },

  imagesRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 10,
    marginTop: 6,
  },
  imageWrap: {
    width: 90,
    height: 90,
    borderRadius: 10,
    overflow: "hidden",
    position: "relative",
  },
  thumb: { width: "100%", height: "100%" },
  removeBadge: {
    position: "absolute",
    top: 4,
    right: 4,
    backgroundColor: "rgba(0,0,0,0.6)",
    borderRadius: 10,
    padding: 4,
  },
  addThumb: {
    width: 90,
    height: 90,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#F3F4F6",
    justifyContent: "center",
    alignItems: "center",
  },
  addText: { fontSize: 12, color: "#6B7280", marginTop: 4 },

  input: {
    borderWidth: 1,
    borderColor: "#D1D5DB",
    padding: 10,
    marginBottom: 12,
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    fontSize: 14,
  },
  pickerWrap: {
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 8,
    marginBottom: 12,
    overflow: "hidden",
    backgroundColor: "#FFFFFF",
  },
  fieldLabel: {
    fontWeight: "600",
    marginBottom: 4,
    color: "#374151",
    fontSize: 13,
  },
  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginTop: 4,
    marginBottom: 4,
  },
  charCount: {
    fontSize: 11,
    color: "#6B7280",
  },

  locRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
    gap: 12,
  },
  locNote: { flex: 1, fontSize: 12, color: "#4B5563" },
  locBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: PINK,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  locBtnText: { color: "#fff", marginLeft: 6, fontWeight: "600" },

  mapWrapper: {
    height: 250,
    borderRadius: 12,
    overflow: "hidden",
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  mapFallback: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#FFE4E6",
  },

  primaryBtn: {
    marginTop: 12,
    backgroundColor: PINK,
    borderRadius: 999,
    paddingVertical: 12,
    alignItems: "center",
  },
  primaryBtnText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 16,
  },


  photoOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "center", alignItems: "center", paddingHorizontal: 24 },
  photoCard: { width: "100%", maxWidth: 380, backgroundColor: CARD, borderRadius: 22, padding: 18, borderWidth: 1, borderColor: BORDER, elevation: 8 },
  photoHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  photoTitle: { fontSize: 18, fontWeight: "900", color: TEXT },
  photoClose: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: "#FFF0F6" },
  photoOption: { flexDirection: "row", alignItems: "center", padding: 14, borderRadius: 16, borderWidth: 1, borderColor: BORDER, backgroundColor: "#FFF8FB", marginTop: 10 },
  photoOptionIcon: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: "#fff", marginRight: 12 },
  photoOptionTitle: { fontSize: 15, fontWeight: "900", color: TEXT },
  photoOptionText: { marginTop: 2, fontSize: 12, color: MUTED, lineHeight: 17 },

  // Suggestions
  suggestionBox: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    marginTop: -6,
    marginBottom: 10,
    overflow: "hidden",
  },
  suggestionItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
  },
  suggestionText: {
    flex: 1,
    fontSize: 13,
    color: "#111827",
  },
  suggestionStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: -6,
    marginBottom: 4,
    gap: 6,
  },
  suggestionStatusText: {
    fontSize: 11,
    color: "#6B7280",
  },
  suggestionError: {
    fontSize: 11,
    color: "#B91C1C",
    marginTop: -4,
    marginBottom: 4,
  },

  // Bottom nav
  navBar: { height: 78, flexDirection: "row", borderTopWidth: 1, borderColor: BORDER, backgroundColor: "#FFF0F6", paddingHorizontal: 10, paddingBottom: 8, paddingTop: 8 },
  navItem: { flex: 1, justifyContent: "center", alignItems: "center" },
  navText: { fontSize: 12, marginTop: 2, color: "#444", fontWeight: "600" },
});
