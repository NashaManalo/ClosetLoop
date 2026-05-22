// app/addPost.tsx
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { useRouter } from "expo-router";
import {
  addDoc,
  collection,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import { geohashForLocation } from "geofire-common";
import React, { useState } from "react";
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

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

import BottomNavBar from "./components/BottomNavBar";
import { auth, db } from "../src/firebase/firebaseConfig";

const PINK = "#DE638A";
const BG = "#fff0f6";

const THEME = {
  pink: "#de638a",
  lightPink: "#fff0f6",
  pinkLavender: "#f3d9f3",
};

const AUDIENCE_OPTIONS = ["Men's", "Women's", "Unisex", "Kids", "Baby"] as const;

const CLOTHING_TYPES = [
  "T-Shirt",
  "Polo",
  "Shirt/Blouse",
  "Dress",
  "Skirt",
  "Pants/Jeans",
  "Shorts",
  "Jacket/Coat",
  "Hoodie/Sweater",
  "Activewear",
  "Formal Wear",
  "Sleepwear",
  "Swimwear",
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

const FIT_OPTIONS = [
  "Regular fit",
  "Oversized",
  "Slim fit",
  "Loose fit",
  "Boxy",
] as const;

const CATEGORIES = ["Swap", "Give away"] as const;
const MAX_IMAGES = 8;

const supportsFitStyle = (clothingType: string) =>
  clothingType !== "Accessories" && clothingType !== "Footwear";

type ClothingItemForm = {
  images: string[];
  itemDescription: string;
  itemTitle: string;
  clothingType: string;
  otherClothingType: string;
  size: string;
  customSize: string;
  audience: string;
  fit: string;
  sizeDescription: string;
  condition: string;
  customCondition: string;
  defectNotes: string;
  extraDetails: string;
};

type SelectOption = {
  label: string;
  value: string;
};

type LocationMode = "none" | "gps" | "map" | "manual";

type CustomSelectProps = {
  label: string;
  placeholder: string;
  value: string;
  options: SelectOption[];
  onSelect: (value: string) => void | Promise<void>;
};

function CustomSelect({
  label,
  placeholder,
  value,
  options,
  onSelect,
}: CustomSelectProps) {
  const [visible, setVisible] = useState(false);

  const selectedLabel =
    options.find((option) => option.value === value)?.label || "";

  return (
    <>
      <Text style={styles.fieldLabel}>{label}</Text>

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
          color="#db2777"
        />
      </TouchableOpacity>

      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={() => setVisible(false)}
      >
        <View style={styles.dropdownOverlay}>
          <View style={styles.dropdownCard}>
            <View style={styles.dropdownHeader}>
              <Text style={styles.dropdownTitle}>{placeholder}</Text>

              <TouchableOpacity onPress={() => setVisible(false)}>
                <Ionicons name="close" size={24} color="#db2777" />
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
                    onPress={async () => {
                      await onSelect(option.value);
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
                        color="#db2777"
                      />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const createEmptyItem = (): ClothingItemForm => ({
  images: [],
  itemTitle: "",
  itemDescription: "",
  clothingType: "",
  otherClothingType: "",
  size: "",
  customSize: "",
  audience: "",
  fit: "",
  sizeDescription: "",
  condition: "",
  customCondition: "",
  defectNotes: "",
  extraDetails: "",
});

const wait = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms));

export default function AddPostScreen() {
  const router = useRouter();
  const uid = auth.currentUser?.uid || null;

  const [items, setItems] = useState<ClothingItemForm[]>([createEmptyItem()]);
  const [category, setCategory] = useState("");
  const [locationMode, setLocationMode] = useState<LocationMode>("none");

  const [locationLabel, setLocationLabel] = useState("");
  const [manualAddress, setManualAddress] = useState("");
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [geohash, setGeohash] = useState<string | null>(null);

  const [isUploading, setIsUploading] = useState(false);
  const [photoSourceVisible, setPhotoSourceVisible] = useState(false);
  const [activePhotoItemIndex, setActivePhotoItemIndex] = useState<
    number | null
  >(null);

  const [successModalVisible, setSuccessModalVisible] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [successPostIds, setSuccessPostIds] = useState<string[]>([]);

  const updateItem = (
    index: number,
    field: keyof ClothingItemForm,
    value: string | string[]
  ) => {
    const newItems = [...items];
    (newItems[index] as any)[field] = value;
    setItems(newItems);
  };

  const addNewItem = () => setItems([...items, createEmptyItem()]);

  const removeItem = (index: number) =>
    setItems(items.filter((_, i) => i !== index));

  const ensureMediaPermissions = async () => {
    const lib = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (lib.status !== "granted") {
      Alert.alert("Permission needed", "Please allow photo library access.");
      return false;
    }

    return true;
  };

  const chooseImageSource = (index: number) => {
    setActivePhotoItemIndex(index);
    setPhotoSourceVisible(true);
  };

  const closePhotoSourceModal = () => {
    setPhotoSourceVisible(false);
    setActivePhotoItemIndex(null);
  };

  const handlePhotoSourcePick = async (source: "camera" | "gallery") => {
    if (activePhotoItemIndex == null) return;

    const targetIndex = activePhotoItemIndex;
    closePhotoSourceModal();

    if (source === "camera") {
      await takePhoto(targetIndex);
      return;
    }

    await addFromGallery(targetIndex);
  };

  const addFromGallery = async (index: number) => {
    const ok = await ensureMediaPermissions();
    if (!ok) return;

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (!result.canceled) {
      const imgs = [...items[index].images, result.assets[0].uri];
      updateItem(index, "images", imgs.slice(0, MAX_IMAGES));
    }
  };

  const takePhoto = async (index: number) => {
    const cam = await ImagePicker.requestCameraPermissionsAsync();

    if (cam.status !== "granted") {
      Alert.alert("Camera access denied");
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (!result.canceled) {
      const imgs = [...items[index].images, result.assets[0].uri];
      updateItem(index, "images", imgs.slice(0, MAX_IMAGES));
    }
  };

  const resetPickedLocation = () => {
    setLat(null);
    setLng(null);
    setGeohash(null);
    setLocationLabel("");
  };

  const formatLocationLabel = async (latitude: number, longitude: number) => {
    try {
      const places = await Location.reverseGeocodeAsync({
        latitude,
        longitude,
      });

      if (places.length > 0) {
        const p = places[0];

        const formatted = [
          p.name,
          p.district,
          p.subregion,
          p.city,
          p.region,
        ]
          .filter(Boolean)
          .join(", ");

        return formatted || `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
      }

      return `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
    } catch (err) {
      console.error("Reverse geocode failed:", err);
      return `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
    }
  };

  const savePickedLocation = async (latitude: number, longitude: number) => {
    setLat(latitude);
    setLng(longitude);
    setGeohash(geohashForLocation([latitude, longitude]));

    const label = await formatLocationLabel(latitude, longitude);
    setLocationLabel(label);
  };

  const openDeviceSettings = () => {
    Linking.openSettings().catch(() => {
      Alert.alert(
        "Settings unavailable",
        "Please enable location services from your device settings."
      );
    });
  };

  const getCurrentPositionWithRetry = async () => {
    let lastError: unknown = null;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        return await Location.getCurrentPositionAsync({
          accuracy:
            attempt === 0
              ? Location.Accuracy.Balanced
              : Location.Accuracy.High,
        });
      } catch (error) {
        lastError = error;
        await wait(1200);
      }
    }

    const lastKnown = await Location.getLastKnownPositionAsync();
    if (lastKnown) return lastKnown;

    throw lastError || new Error("Current location is unavailable.");
  };

   const getCurrentLocation = async (): Promise<{
    ok: boolean;
    latitude?: number;
    longitude?: number;
    geohash?: string;
    label?: string;
  }> => {
    try {
      const servicesEnabled = await Location.hasServicesEnabledAsync();

      if (!servicesEnabled) {
        Alert.alert(
          "Turn on Location",
          "Please enable location services, then tap Use Current Location again.",
          [
            { text: "Cancel", style: "cancel" },
            { text: "Open Settings", onPress: openDeviceSettings },
          ]
        );
        resetPickedLocation();
        return { ok: false };
      }

      const { status, canAskAgain } =
        await Location.requestForegroundPermissionsAsync();

      if (status !== "granted") {
        Alert.alert(
          "Permission denied",
          canAskAgain
            ? "Allow location access or use Manual Address."
            : "Allow location access in Settings or use Manual Address.",
          canAskAgain
            ? [{ text: "OK" }]
            : [
                { text: "Cancel", style: "cancel" },
                { text: "Open Settings", onPress: openDeviceSettings },
              ]
        );
        resetPickedLocation();
        return { ok: false };
      }

      const position = await getCurrentPositionWithRetry();

      const latitude = position.coords.latitude;
      const longitude = position.coords.longitude;
      const nextGeohash = geohashForLocation([latitude, longitude]);
      const label = await formatLocationLabel(latitude, longitude);

      setLat(latitude);
      setLng(longitude);
      setGeohash(nextGeohash);
      setLocationLabel(label);

      return {
        ok: true,
        latitude,
        longitude,
        geohash: nextGeohash,
        label,
      };
    } catch (error) {
      const message =
        error instanceof Error ? error.message.toLowerCase() : "";
      const locationServicesOff =
        message.includes("location services") ||
        message.includes("current location is unavailable");

      if (locationServicesOff) {
        Alert.alert(
          "Turn on Location",
          "Please enable location services, then tap Use Current Location again.",
          [
            { text: "Cancel", style: "cancel" },
            { text: "Open Settings", onPress: openDeviceSettings },
          ]
        );
      } else {
        Alert.alert(
          "Location unavailable",
          "Please try again in a moment or use Manual Address."
        );
      }

      resetPickedLocation();
      return { ok: false };
    }
  };

  const handleLocationModeSelect = async (value: string) => {
    const mode = value as LocationMode;

    setLocationMode(mode);

    if (mode === "none") {
      resetPickedLocation();
      setManualAddress("");
      return;
    }

    if (mode === "manual") {
      resetPickedLocation();
      return;
    }

    if (mode === "gps") {
      setManualAddress("");
      await getCurrentLocation();
      return;
    }

    if (mode === "map") {
      setManualAddress("");

      // Pick on Map should not request the user's current GPS location.
      // The user must tap a spot on the map, so this will not crash when
      // device location/GPS is turned off.
      resetPickedLocation();
    }
  };

  const uploadPost = async () => {
    const user = auth.currentUser;

    if (!user) return Alert.alert("Not signed in");
    if (!category) return Alert.alert("Select a category");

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
      }

      if (locationMode === "gps") {
        if (postLat == null || postLng == null) {
          const currentLocation = await getCurrentLocation();

          if (
            !currentLocation.ok ||
            currentLocation.latitude == null ||
            currentLocation.longitude == null
          ) {
            return Alert.alert(
              "Location not set",
              "Please tap Use Current Location again or choose Manual Address."
            );
          }

          postLat = currentLocation.latitude;
          postLng = currentLocation.longitude;
          postGeohash =
            currentLocation.geohash || geohashForLocation([postLat, postLng]);
          finalLocation =
            currentLocation.label ||
            `${postLat.toFixed(4)}, ${postLng.toFixed(4)}`;
        }

        if (postLat == null || postLng == null) {
          return Alert.alert(
            "Location not set",
            "Please tap Use Current Location again or choose Manual Address."
          );
        }

        finalLocation =
          finalLocation ||
          locationLabel ||
          `${postLat.toFixed(4)}, ${postLng.toFixed(4)}`;

        postGeohash = postGeohash || geohashForLocation([postLat, postLng]);
      }

      if (locationMode === "map") {
        if (postLat == null || postLng == null) {
          return Alert.alert(
            "Location not set",
            "Please tap a location on the map before posting."
          );
        }

        finalLocation =
          locationLabel || `${postLat.toFixed(4)}, ${postLng.toFixed(4)}`;

        postGeohash = postGeohash || geohashForLocation([postLat, postLng]);
      }

      if (locationMode === "manual") {
        if (!manualAddress.trim()) {
          return Alert.alert("Missing location", "Please enter an address.");
        }

        finalLocation = manualAddress.trim();
        postLat = null;
        postLng = null;
        postGeohash = null;
      }
    } catch (e) {
      console.error("Location error:", e);

      return Alert.alert(
        "Location error",
        "There was a problem resolving the location. Please try again."
      );
    }

    const validItems = items.filter((i) => {
      const resolvedCondition =
        i.condition === "Other" ? i.customCondition.trim() : i.condition;

      const resolvedClothingType =
        i.clothingType === "Other"
          ? i.otherClothingType.trim()
          : i.clothingType;

      const resolvedSize =
        i.clothingType !== "Accessories"
          ? i.size === "Custom"
            ? i.customSize.trim()
            : i.size
          : "ONE_SIZE";

      return (
        i.itemTitle.trim().length > 0 &&
        i.itemDescription.trim().length > 0 &&
        resolvedClothingType.length > 0 &&
        resolvedCondition.length > 0 &&
        i.images.length > 0 &&
        (i.clothingType === "Accessories" ? true : resolvedSize.length > 0)
      );
    });

    if (validItems.length === 0) {
      return Alert.alert(
        "Missing details",
        "Please complete all required fields."
      );
    }

    try {
      setIsUploading(true);

      const newPostIds: string[] = [];

      for (const item of validItems) {
        const uploadedUrls: string[] = [];

        for (const uri of item.images) {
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

          if (data.secure_url) {
            uploadedUrls.push(data.secure_url);
          } else {
            console.warn("Cloudinary upload failed", data);
          }
        }

        const resolvedSize =
          item.clothingType !== "Accessories"
            ? item.size === "Custom"
              ? item.customSize.trim()
              : item.size || ""
            : "";

        const resolvedCondition =
          item.condition === "Other"
            ? item.customCondition.trim()
            : item.condition;

        const resolvedClothingType =
          item.clothingType === "Other"
            ? item.otherClothingType.trim()
            : item.clothingType;

        const ref = await addDoc(collection(db, "posts"), {
          userId: user.uid,
          images: uploadedUrls,
          itemTitle: item.itemTitle.trim(),
          description: item.itemDescription.trim(),
          clothingType: resolvedClothingType,
          audience: item.audience || "",
          genderFit: item.audience || "",
          fit: supportsFitStyle(item.clothingType) ? item.fit || "" : "",
          size: resolvedSize,
          sizeDescription: item.sizeDescription.trim(),
          condition: resolvedCondition,
          defectNotes: item.defectNotes.trim() || "N/A",
          extraDetails: item.extraDetails.trim(),
          category,
          location: finalLocation || "",
          lat: postLat,
          lng: postLng,
          geohash: postGeohash,
          likesCount: 0,
          favoritesCount: 0,
          status: "Available",
          isAvailable: true,
          isLocked: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await updateDoc(ref, { postId: ref.id });
        newPostIds.push(ref.id);
      }

      await addDoc(collection(db, "notifications"), {
        userId: user.uid,
        type: "POST_ADDED",
        title: "Your post has been added",
        message:
          newPostIds.length > 1
            ? `You have successfully added ${newPostIds.length} items.`
            : "You have successfully added your item.",
        postIds: newPostIds,
        postId: newPostIds[0] || null,
        status: "Added",
        isRead: false,
        createdAt: serverTimestamp(),
      });

      setSuccessPostIds(newPostIds);
      setSuccessMessage(
        newPostIds.length > 1
          ? `You have successfully added ${newPostIds.length} items. They are now ready to view on Home.`
          : "You have successfully added your item. It is now ready to view on Home."
      );
      setSuccessModalVisible(true);
    } catch (err: any) {
      console.error("Upload error:", err);
      Alert.alert("Error", err.message || "Upload failed");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 88 : 24}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          <View style={styles.container}>
            <Text style={styles.title}>Add Clothing Items</Text>

            {items.map((item, index) => {
              const sizeOptions =
                item.clothingType === "Footwear"
                  ? ["5", "6", "7", "8", "9", "10", "11"]
                  : item.clothingType === "Accessories"
                  ? ["One Size", "Small", "Medium", "Large"]
                  : ["XS", "S", "M", "L", "XL", "XXL", "Custom"];

              const titleLength = item.itemTitle.length;

              return (
                <View key={index} style={styles.itemBlock}>
                  <View style={styles.itemHeaderRow}>
                    <Text style={styles.subtitle}>Item {index + 1}</Text>

                    {items.length > 1 && (
                      <TouchableOpacity
                        onPress={() => removeItem(index)}
                        style={styles.removeItemBtn}
                      >
                        <Ionicons
                          name="trash-outline"
                          size={16}
                          color="#B91C1C"
                        />
                        <Text style={styles.removeItemText}>Remove</Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  <Text style={styles.fieldLabel}>Add Photos *</Text>

                  <Text style={styles.helperText}>
                    Photos are cropped to 1:1 so all images stay uniform.
                  </Text>

                  <View style={styles.imagesRow}>
                    {item.images.map((uri, idx) => (
                      <View key={idx} style={styles.imageWrap}>
                        <Image source={{ uri }} style={styles.thumb} />

                        <TouchableOpacity
                          style={styles.removeBadge}
                          onPress={() => {
                            const imgs = item.images.filter(
                              (_, i) => i !== idx
                            );
                            updateItem(index, "images", imgs);
                          }}
                        >
                          <Ionicons name="close" size={14} color="#fff" />
                        </TouchableOpacity>
                      </View>
                    ))}

                    {item.images.length < MAX_IMAGES && (
                      <TouchableOpacity
                        onPress={() => chooseImageSource(index)}
                        style={styles.addThumb}
                      >
                        <Ionicons name="camera" size={26} color="#888" />
                        <Text style={styles.addText}>Add Photos</Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  <View style={styles.labelRow}>
                    <Text style={styles.fieldLabel}>Item Title *</Text>
                    <Text style={styles.charCount}>{titleLength}/150</Text>
                  </View>

                  <TextInput
                    placeholder="e.g. Black cropped shirt"
                    value={item.itemTitle}
                    maxLength={150}
                    onChangeText={(t) => updateItem(index, "itemTitle", t)}
                    style={styles.input}
                  />

                  <Text style={styles.fieldLabel}>Description *</Text>

                  <TextInput
                    placeholder="Describe the item..."
                    value={item.itemDescription}
                    onChangeText={(t) =>
                      updateItem(index, "itemDescription", t)
                    }
                    style={[styles.input, { minHeight: 70 }]}
                    multiline
                  />

                  <CustomSelect
                    label="Clothing Type *"
                    placeholder="Select clothing type"
                    value={item.clothingType}
                    options={CLOTHING_TYPES.map((t) => ({
                      label: t,
                      value: t,
                    }))}
                    onSelect={(v) => {
                      updateItem(index, "clothingType", v);

                      if (v === "Accessories") {
                        updateItem(index, "size", "");
                        updateItem(index, "customSize", "");
                        updateItem(index, "sizeDescription", "");
                      }

                      if (!supportsFitStyle(v)) {
                        updateItem(index, "fit", "");
                      }
                    }}
                  />

                  {item.clothingType === "Other" && (
                    <TextInput
                      placeholder="Enter clothing type"
                      value={item.otherClothingType}
                      onChangeText={(t) =>
                        updateItem(index, "otherClothingType", t)
                      }
                      style={styles.input}
                    />
                  )}

                  {item.clothingType !== "Accessories" && (
                    <>
                      <CustomSelect
                        label="Size *"
                        placeholder="Select size"
                        value={item.size}
                        options={sizeOptions.map((s) => ({
                          label: s,
                          value: s,
                        }))}
                        onSelect={(v) => updateItem(index, "size", v)}
                      />

                      {item.size === "Custom" && (
                        <TextInput
                          placeholder="Enter custom size"
                          value={item.customSize}
                          onChangeText={(t) =>
                            updateItem(index, "customSize", t)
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
                          updateItem(index, "sizeDescription", t)
                        }
                        style={[styles.input, { minHeight: 60 }]}
                        multiline
                      />
                    </>
                  )}

                  <CustomSelect
                    label="Condition *"
                    placeholder="Select condition"
                    value={item.condition}
                    options={CONDITIONS.map((c) => ({
                      label: c,
                      value: c,
                    }))}
                    onSelect={(v) => {
                      updateItem(index, "condition", v);
                      if (v !== "Other") {
                        updateItem(index, "customCondition", "");
                      }
                    }}
                  />

                  {item.condition === "Other" && (
                    <TextInput
                      placeholder="Enter condition"
                      value={item.customCondition}
                      onChangeText={(t) =>
                        updateItem(index, "customCondition", t)
                      }
                      style={styles.input}
                    />
                  )}

                  <CustomSelect
                    label="Audience"
                    placeholder="Select audience"
                    value={item.audience}
                    options={AUDIENCE_OPTIONS.map((a) => ({
                      label: a,
                      value: a,
                    }))}
                    onSelect={(v) => updateItem(index, "audience", v)}
                  />

                  {supportsFitStyle(item.clothingType) && (
                    <CustomSelect
                      label="Fit / Style"
                      placeholder="Select fit"
                      value={item.fit}
                      options={FIT_OPTIONS.map((f) => ({
                        label: f,
                        value: f,
                      }))}
                      onSelect={(v) => updateItem(index, "fit", v)}
                    />
                  )}

                  <Text style={styles.fieldLabel}>Defect notes (optional)</Text>

                  <TextInput
                    placeholder="e.g. Small stain on sleeve. Leave empty if none."
                    value={item.defectNotes}
                    onChangeText={(t) => updateItem(index, "defectNotes", t)}
                    style={styles.input}
                    multiline
                  />

                  <Text style={styles.fieldLabel}>Extra details (optional)</Text>

                  <TextInput
                    placeholder="Style, how it feels, how you like to wear it..."
                    value={item.extraDetails}
                    onChangeText={(t) => updateItem(index, "extraDetails", t)}
                    style={[styles.input, { minHeight: 60 }]}
                    multiline
                  />
                </View>
              );
            })}

            <TouchableOpacity
              style={styles.secondaryBtn}
              onPress={addNewItem}
              activeOpacity={0.85}
            >
              <Ionicons name="add-circle-outline" size={18} color={PINK} />
              <Text style={styles.secondaryBtnText}>Add another item</Text>
            </TouchableOpacity>

            <Text style={[styles.sectionTitle, { marginTop: 20 }]}>
              Listing Details
            </Text>

            <CustomSelect
              label="Category *"
              placeholder="Select category"
              value={category}
              options={CATEGORIES.map((c) => ({
                label: c,
                value: c,
              }))}
              onSelect={setCategory}
            />

            <CustomSelect
              label="Location"
              placeholder="Select location mode"
              value={locationMode}
              options={[
                { label: "Location Off", value: "none" },
                { label: "Current Location On", value: "gps" },
                { label: "Pick on Map", value: "map" },
                { label: "Manual Address", value: "manual" },
              ]}
              onSelect={handleLocationModeSelect}
            />

            {locationMode === "gps" && (
              <View style={styles.locationCard}>
                <Text style={styles.locNote}>
                  {lat != null && lng != null
                    ? `✓ ${
                        locationLabel ||
                        `(${lat.toFixed(4)}, ${lng.toFixed(4)})`
                      }`
                    : "No location selected yet."}
                </Text>

                <TouchableOpacity
                  onPress={getCurrentLocation}
                  style={styles.locBtn}
                >
                  <Ionicons name="locate" size={16} color="#fff" />
                  <Text style={styles.locBtnText}>Refresh Current Location</Text>
                </TouchableOpacity>
              </View>
            )}

            {locationMode === "map" && (
              <View style={styles.locationCard}>
                <Text style={styles.locNote}>
                  {lat != null && lng != null
                    ? `Selected: ${
                        locationLabel ||
                        `${lat.toFixed(4)}, ${lng.toFixed(4)}`
                      }`
                    : "Tap anywhere on the map to choose the post location."}
                </Text>

                <View style={styles.mapWrapper}>
                  {Platform.OS !== "web" ? (
                    <MapView
                      style={{ flex: 1 }}
                      moveOnMarkerPress={false}
                      scrollEnabled
                      zoomEnabled
                      zoomTapEnabled
                      rotateEnabled
                      pitchEnabled
                      toolbarEnabled={false}
                      showsUserLocation={false}
                      initialRegion={{
                        latitude: lat ?? 14.5995,
                        longitude: lng ?? 120.9842,
                        latitudeDelta: 0.01,
                        longitudeDelta: 0.01,
                      }}
                      onPress={async (e: any) => {
                        const { latitude, longitude } = e.nativeEvent.coordinate;
                        await savePickedLocation(latitude, longitude);
                      }}
                    >
                      {lat != null && lng != null && (
                        <Marker
                          draggable
                          coordinate={{
                            latitude: lat,
                            longitude: lng,
                          }}
                          onDragEnd={async (e: any) => {
                            const { latitude, longitude } =
                              e.nativeEvent.coordinate;

                            await savePickedLocation(latitude, longitude);
                          }}
                        />
                      )}
                    </MapView>
                  ) : (
                    <View style={styles.mapFallback}>
                      <Text style={{ color: "#888" }}>
                        Map not available on web preview
                      </Text>
                    </View>
                  )}
                </View>
              </View>
            )}

            {locationMode === "manual" && (
              <View style={styles.locationCard}>
                <Text style={styles.fieldLabel}>Enter Address</Text>

                <TextInput
                  placeholder="e.g. Quezon City, Metro Manila"
                  value={manualAddress}
                  onChangeText={setManualAddress}
                  style={styles.input}
                />

                {!!manualAddress.trim() && (
                  <View style={styles.manualPreviewCard}>
                    <Ionicons name="location-outline" size={18} color={PINK} />
                    <Text style={styles.manualPreviewText}>
                      {manualAddress.trim()}
                    </Text>
                  </View>
                )}
              </View>
            )}

            <TouchableOpacity
              style={[styles.primaryBtn, isUploading && { opacity: 0.7 }]}
              onPress={uploadPost}
              disabled={isUploading}
              activeOpacity={0.9}
            >
              <Text style={styles.primaryBtnText}>
                {isUploading ? "Uploading..." : "Post items"}
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal
        visible={photoSourceVisible}
        transparent
        animationType="fade"
        onRequestClose={closePhotoSourceModal}
      >
        <TouchableOpacity
          activeOpacity={1}
          style={styles.dropdownOverlay}
          onPress={closePhotoSourceModal}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={styles.photoSourceCard}
            onPress={() => {}}
          >
            <View style={styles.dropdownHeader}>
              <Text style={styles.dropdownTitle}>Add Photos</Text>

              <TouchableOpacity onPress={closePhotoSourceModal}>
                <Ionicons name="close" size={24} color="#db2777" />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.photoSourceOption}
              onPress={() => handlePhotoSourcePick("camera")}
            >
              <View style={styles.photoSourceIconWrap}>
                <Ionicons name="camera-outline" size={20} color="#db2777" />
              </View>

              <View style={styles.photoSourceTextWrap}>
                <Text style={styles.photoSourceTitle}>Take Photo</Text>
                <Text style={styles.photoSourceSubtitle}>
                  Use your camera to capture a new image.
                </Text>
              </View>

              <Ionicons name="chevron-forward" size={18} color="#db2777" />
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.photoSourceOption}
              onPress={() => handlePhotoSourcePick("gallery")}
            >
              <View style={styles.photoSourceIconWrap}>
                <Ionicons name="images-outline" size={20} color="#db2777" />
              </View>

              <View style={styles.photoSourceTextWrap}>
                <Text style={styles.photoSourceTitle}>Choose from Gallery</Text>
                <Text style={styles.photoSourceSubtitle}>
                  Pick an existing photo from your library.
                </Text>
              </View>

              <Ionicons name="chevron-forward" size={18} color="#db2777" />
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      <Modal
        visible={successModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setSuccessModalVisible(false)}
      >
        <View style={styles.successOverlay}>
          <View style={styles.successCard}>
            <View style={styles.successIconWrap}>
              <Ionicons name="checkmark" size={34} color="#fff" />
            </View>

            <Text style={styles.successTitle}>Your post has been added</Text>

            <Text style={styles.successMessage}>{successMessage}</Text>

            <TouchableOpacity
              style={styles.successButton}
              onPress={() => {
                setSuccessModalVisible(false);
                router.replace({
                  pathname: "/home",
                  params: {
                    showMyNew: JSON.stringify(successPostIds),
                    forceAllNcr: "1",
                  },
                });
              }}
            >
              <Text style={styles.successButtonText}>View on Home</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <BottomNavBar activeTab="add" />
    </View>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 80,
    backgroundColor: BG,
  },

  container: {
    flex: 1,
    padding: 20,
  },

  title: {
    fontSize: 22,
    fontWeight: "800",
    marginBottom: 12,
    marginTop: 20,
    color: PINK,
  },

  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#111827",
    marginBottom: 8,
  },

  subtitle: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 6,
    color: "#111827",
  },

  itemBlock: {
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    padding: 12,
    borderRadius: 12,
    marginBottom: 16,
    backgroundColor: "#FFFFFF",
  },

  itemHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },

  removeItemBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEE2E2",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },

  removeItemText: {
    marginLeft: 4,
    fontSize: 11,
    fontWeight: "600",
    color: "#B91C1C",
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

  thumb: {
    width: "100%",
    height: "100%",
  },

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
    borderColor: THEME.pinkLavender,
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
    borderStyle: "dashed",
  },

  addText: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: 4,
  },

  input: {
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    padding: 10,
    marginBottom: 12,
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    fontSize: 14,
  },

  customSelectButton: {
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    borderRadius: 14,
    marginBottom: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  customSelectTextWrap: {
    flex: 1,
    marginRight: 10,
  },

  customSelectSmallLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#9d174d",
    marginBottom: 3,
  },

  customSelectValue: {
    color: "#374151",
    fontSize: 14,
    fontWeight: "600",
  },

  customSelectPlaceholder: {
    color: "#9ca3af",
    fontWeight: "500",
  },

  dropdownOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.35)",
    justifyContent: "center",
    paddingHorizontal: 18,
  },

  dropdownCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    padding: 16,
    maxHeight: "75%",
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
  },

  dropdownHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: THEME.pinkLavender,
    marginBottom: 8,
  },

  dropdownTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#db2777",
  },

  dropdownScroll: {
    maxHeight: 420,
  },

  dropdownScrollContent: {
    paddingVertical: 6,
  },

  dropdownOption: {
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    backgroundColor: "#FFFFFF",
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 14,
    marginBottom: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  dropdownOptionSelected: {
    borderColor: "#db2777",
    backgroundColor: "#FFF5F8",
  },

  dropdownOptionText: {
    flex: 1,
    color: "#4b5563",
    fontSize: 14,
    fontWeight: "600",
    marginRight: 8,
  },

  dropdownOptionTextSelected: {
    color: "#be185d",
    fontWeight: "900",
  },

  photoSourceCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
  },

  photoSourceOption: {
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    marginTop: 10,
  },

  photoSourceIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFF0F6",
    marginRight: 12,
  },

  photoSourceTextWrap: {
    flex: 1,
    marginRight: 8,
  },

  photoSourceTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#374151",
    marginBottom: 2,
  },

  photoSourceSubtitle: {
    fontSize: 12,
    color: "#6B7280",
    lineHeight: 18,
  },

  fieldLabel: {
    fontWeight: "600",
    marginBottom: 4,
    color: "#374151",
    fontSize: 13,
  },

  helperText: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: -1,
    marginBottom: 8,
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

  locationCard: {
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },

  locNote: {
    fontSize: 12,
    color: "#4B5563",
    marginBottom: 10,
  },

  locBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: PINK,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 999,
    alignSelf: "flex-start",
  },

  locBtnText: {
    color: "#fff",
    marginLeft: 6,
    fontWeight: "600",
  },

  mapWrapper: {
    height: 250,
    borderRadius: 12,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
  },

  mapFallback: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#FFE4E6",
  },

  manualPreviewCard: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    backgroundColor: "#FFF7FA",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: -4,
    marginBottom: 6,
    gap: 8,
  },

  manualPreviewText: {
    flex: 1,
    color: "#374151",
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 18,
  },

  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    marginTop: 4,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    backgroundColor: "#FFFFFF",
    gap: 6,
  },

  secondaryBtnText: {
    color: PINK,
    fontWeight: "600",
    fontSize: 13,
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

  successOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },

  successCard: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    paddingHorizontal: 22,
    paddingVertical: 26,
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    alignItems: "center",
  },

  successIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: PINK,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },

  successTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#BE185D",
    textAlign: "center",
    marginBottom: 8,
  },

  successMessage: {
    fontSize: 14,
    color: "#4B5563",
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 18,
  },

  successButton: {
    backgroundColor: PINK,
    borderRadius: 999,
    paddingHorizontal: 24,
    paddingVertical: 12,
    minWidth: 160,
    alignItems: "center",
  },

  successButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },

  navBar: {
    height: 70,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-evenly",
    borderTopWidth: 1,
    borderColor: "#f3d9f3",
    backgroundColor: "#fff0f6",
    paddingHorizontal: 10,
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
    color: "#333",
  },
});
